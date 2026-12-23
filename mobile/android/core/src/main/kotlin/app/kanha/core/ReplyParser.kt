package app.kanha.core

/**
 * A reply as it's shown: Kanha's words, and sometimes the verse behind them as a small leaf. Kotlin port of lib/scripture-page.ts (splitReply), so the app and the website read
 * replies the same way, including while they are still streaming in.
 */
sealed interface ReplySegment {
    data class Text(val text: String) : ReplySegment
    data class Page(
        val ref: String,
        val title: String,
        val moment: String,
        val teaching: String,
        val life: String,
        val practice: String,
        /** False while the closing </page> hasn't arrived yet. */
        val complete: Boolean,
    ) : ReplySegment
}

object ReplyParser {
    private val OPEN = Regex("<page\\b([^>]*)>", RegexOption.IGNORE_CASE)
    private val CLOSE = Regex("</page>", RegexOption.IGNORE_CASE)
    private val PARTIAL_TAG = Regex("</?[a-z]*[^>]*$", RegexOption.IGNORE_CASE)

    private val NEXT = Regex("<next>[\\s\\S]*?(?:</next>|$)", RegexOption.IGNORE_CASE)
    private val NEXT_DONE = Regex("<next>([^\\n]*?)(?:</next>|\\n|$)", RegexOption.IGNORE_CASE)
    private const val MAX_NEXT_CHARS = 80

    /** The two things the person might say back. Call it once the reply is done: models sometimes forget the closing tag. */
    fun nextReplies(content: String): List<String> =
        NEXT_DONE.find(content)?.groupValues?.get(1).orEmpty().split('|')
            .map { it.replace(Regex("<[^>]*>?"), "").replace(Regex("\\s+"), " ").trim() }
            .filter { it.isNotEmpty() && it.length <= MAX_NEXT_CHARS }
            .distinct().take(2)

    fun split(content: String): List<ReplySegment> {
        val out = mutableListOf<ReplySegment>()
        var rest = content.replaceFirst(NEXT, "")
        while (rest.isNotEmpty()) {
            val open = OPEN.find(rest)
            if (open == null) {
                rest.replace(PARTIAL_TAG, "").trim().takeIf { it.isNotEmpty() }?.let { out += ReplySegment.Text(it) }
                break
            }
            rest.substring(0, open.range.first).trim().takeIf { it.isNotEmpty() }?.let { out += ReplySegment.Text(it) }
            val afterOpen = rest.substring(open.range.last + 1)
            val close = CLOSE.find(afterOpen)
            val body = if (close != null) afterOpen.substring(0, close.range.first) else afterOpen
            val attrs = open.groupValues[1]
            out += ReplySegment.Page(
                ref = attr(attrs, "ref"),
                title = attr(attrs, "title"),
                moment = section(body, "moment"),
                teaching = section(body, "teaching"),
                life = section(body, "life"),
                practice = section(body, "practice"),
                complete = close != null,
            )
            rest = if (close != null) afterOpen.substring(close.range.last + 1) else ""
        }
        return out
    }

    private val OTHER_BOOKS = mapOf(
        "yoga_sutras" to "Yoga Sutras", "katha_upanishad" to "Katha Upanishad", "isha_upanishad" to "Isha Upanishad",
        "kena_upanishad" to "Kena Upanishad", "mundaka_upanishad" to "Mundaka Upanishad",
        "prashna_upanishad" to "Prashna Upanishad", "mandukya_upanishad" to "Mandukya Upanishad",
        "taittiriya_upanishad" to "Taittiriya Upanishad", "aitareya_upanishad" to "Aitareya Upanishad",
    )

    /** "bhagavad_gita chapter 2 verse 47" → "Bhagavad Gita 2.47"; Bhagavatam → "Srimad Bhagavatam 11.17.57". */
    fun refLabel(ref: String): String {
        val r = ref.lowercase()
        val nums = Regex("\\d+").findAll(r).map { it.value }.toList()
        return when {
            "bhagavatam" in r && nums.isNotEmpty() -> "Srimad Bhagavatam ${nums.joinToString(".")}"
            "gita" in r && nums.isNotEmpty() -> "Bhagavad Gita ${nums.joinToString(".")}"
            else -> OTHER_BOOKS.entries.firstOrNull { it.key in r && nums.isNotEmpty() }
                ?.let { "${it.value} ${nums.joinToString(".")}" } ?: "From the teachings"
        }
    }

    private fun attr(attrs: String, name: String): String =
        (Regex("$name\\s*=\\s*\"([^\"]*)\"", RegexOption.IGNORE_CASE).find(attrs)
            ?: Regex("$name\\s*=\\s*'([^']*)'", RegexOption.IGNORE_CASE).find(attrs))
            ?.groupValues?.get(1)?.trim().orEmpty()

    private fun section(body: String, tag: String): String =
        Regex("<$tag>([\\s\\S]*?)(?:</$tag>|$)", RegexOption.IGNORE_CASE).find(body)
            ?.groupValues?.get(1)?.replace(Regex("<[^>]*$"), "")?.trim().orEmpty()
}

/**
 * What Kanha says aloud: its words, a sentence or a few at a time as the reply streams in. The
 * verse leaf is there to be read, not read out. Kotlin port of the website's toSpeech and its
 * sentence queue (app/chat/page.tsx), so both speak the same words.
 */
class SpokenSentences {
    private var spokenUpTo = 0

    /** New complete sentences in [assembled] since the last call; with [final], the rest too. */
    fun next(assembled: String, final: Boolean = false): List<String> {
        val speech = toSpeech(assembled)
        if (spokenUpTo > speech.length) spokenUpTo = speech.length
        val pending = speech.substring(spokenUpTo)
        if (final) {
            spokenUpTo = speech.length
            return listOfNotNull(pending.trim().takeIf { it.isNotEmpty() })
        }
        val lastEnd = ENDS.maxOf { pending.lastIndexOf(it) }
        if (lastEnd < 0) return emptyList()
        spokenUpTo += lastEnd + 2
        return listOfNotNull(pending.substring(0, lastEnd + 1).trim().takeIf { it.isNotEmpty() })
    }

    fun reset() { spokenUpTo = 0 }

    companion object {
        private val ENDS = listOf(". ", "! ", "? ", "। ", "॥ ")

        fun toSpeech(content: String): String {
            val segments = ReplyParser.split(content)
            val words = segments.filterIsInstance<ReplySegment.Text>().map { it.text }
            // An old reply that is nothing but a page still says something.
            val said = words.ifEmpty { segments.filterIsInstance<ReplySegment.Page>().map { it.teaching } }
            return said.joinToString(" ").replace(Regex("\\s+"), " ").trim()
        }
    }
}
