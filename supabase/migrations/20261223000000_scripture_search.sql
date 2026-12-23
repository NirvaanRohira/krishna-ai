-- Scripture search: parents (a scene or teaching) and children (a verse or a short run of verses),
-- in our own plain words, searched by meaning and by keyword.
--
-- krishna_corpus keeps the Sanskrit. It holds no meanings, so searching it with a question found
-- nothing useful. These tables hold the meanings and point back at it.
-- Data: data/scripture/*.txt, loaded with scripts/build-scripture.ts (docs/RUNBOOK.md).

create table if not exists public.scripture_sections (
  id text primary key,                       -- 'bhagavad_gita/2.39-53'
  text_source text not null,
  book text not null,
  ref text not null,
  title text not null,
  context text not null                      -- who is speaking, what is happening, the gist
);

create table if not exists public.scripture_passages (
  id text primary key,                       -- 'bhagavad_gita/2.47'
  section_id text not null references public.scripture_sections(id) on delete cascade,
  ref text not null,                         -- as people write it: '2.47', '3.1.6'
  meaning text not null,
  helps text not null default '',            -- when it may help; for finding, never shown
  book_chapter integer,                      -- where the Sanskrit is in krishna_corpus, if it is there
  verse_from integer,
  verse_to integer,
  contextual text not null,                  -- the child with its parent's context, also embedded
  embedding vector(384),                     -- gte-small, built into Supabase: 0.6 of the meaning on
                                             -- its own + 0.4 of `contextual`. Not normalised (that
                                             -- lifted odd passages), so compare by inner product.
  fts tsvector generated always as (
    setweight(to_tsvector('english', meaning || ' ' || helps), 'A') ||
    setweight(to_tsvector('english', contextual), 'C')
  ) stored
);
create index if not exists scripture_passages_section_idx on public.scripture_passages (section_id);
create index if not exists scripture_passages_fts_idx on public.scripture_passages using gin (fts);
-- No vector index on purpose: about a thousand rows, and an exact scan is both fast and never misses.

-- Our own writing and nothing personal: anyone may read it, nobody may change it through the API.
alter table public.scripture_sections enable row level security;
alter table public.scripture_passages enable row level security;
create policy "Anyone can read scripture sections" on public.scripture_sections for select using (true);
create policy "Anyone can read scripture passages" on public.scripture_passages for select using (true);
revoke insert, update, delete, truncate on public.scripture_sections, public.scripture_passages from anon, authenticated;

-- Hybrid search: closeness in meaning, plus a small bonus for how much of the question the
-- passage's own words cover. The weight was measured (evals/search.json): more than this, or rank
-- fusion, did worse, because in "my father never says" the filler outvotes the meaning.
-- Then at most two children per parent, so one scene can't fill the answer.
-- Works without an embedding, on words alone, when the embedding service is down.
create or replace function public.match_scripture(
  query_text text,
  query_embedding vector(384) default null,
  match_count integer default 5
)
returns table (
  id text, text_source text, book text, ref text, meaning text,
  section_ref text, section_title text, section_context text,
  book_chapter integer, verse_from integer, verse_to integer,
  similarity double precision, score double precision
)
language sql stable
set search_path = public
as $$
  with words as (
    -- Any word may match, and a rare word says more than a common one ("caste" against "Krishna").
    select to_tsquery('simple', quote_literal(w)) as anywhere,
           to_tsquery('simple', quote_literal(w) || ':A') as in_meaning
    from unnest(tsvector_to_array(to_tsvector('english', left(coalesce(query_text, ''), 600)))) as w
    limit 40
  ),
  weighed as (
    select w.*, ln((select count(*) from scripture_passages)::float / n.found) as rarity
    from words w, lateral (select count(*) as found from scripture_passages p where p.fts @@ w.anywhere) n
    where n.found > 0
  ),
  by_words as (
    -- How much of the question this passage's words cover, from 0 to 1.
    select p.id, sum(w.rarity * case when p.fts @@ w.in_meaning then 1.0 else 0.4 end)
                 / (select greatest(sum(rarity), 1) from weighed) as covered
    from weighed w join scripture_passages p on p.fts @@ w.anywhere
    group by p.id
  ),
  scored as (
    select p.id, coalesce(-(p.embedding <#> query_embedding), 0) + 0.03 * coalesce(b.covered, 0) as score
    from scripture_passages p left join by_words b on b.id = p.id
    where (query_embedding is not null and p.embedding is not null) or b.covered > 0
  ),
  spread as (
    select p.*, f.score, row_number() over (partition by p.section_id order by f.score desc, p.id) as nth
    from scored f join scripture_passages p on p.id = f.id
  )
  select s.id, c.text_source, c.book, s.ref, s.meaning, c.ref, c.title, c.context,
         s.book_chapter, s.verse_from, s.verse_to,
         (-(s.embedding <#> query_embedding))::double precision, s.score::double precision
  from spread s join scripture_sections c on c.id = s.section_id
  where s.nth <= 2
  order by s.score desc, s.id
  limit least(greatest(coalesce(match_count, 5), 1), 20);
$$;
grant execute on function public.match_scripture(text, vector, integer) to anon, authenticated;
