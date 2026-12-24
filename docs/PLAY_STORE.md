# Putting Kanha on Google Play

Written 24 December 2026 from Google's help pages (links at the end). Check anything marked *check* in
Play Console itself: the forms change.

## The order

1. **Decide who owns the account: you or a company.** A *personal* account made after 13 November 2023 must
   run a closed test with **at least 12 testers opted in for 14 days in a row** before it may publish.
   An organisation account doesn't have to, but needs a registered company and a D-U-N-S number (*check*).
2. **Create the account** ($25 once) and pass identity verification.
3. **Close the open points** below.
4. **Make the upload key** and add it to GitHub (next section). The Android workflow then produces a signed
   `kanha-play-bundle`.
5. **Create the app** in Play Console with Play App Signing on, fill in the forms, upload the bundle to
   *Closed testing*, and invite testers by email.
6. **After 14 days** apply for production access. Google asks what testers said and what you changed, so keep notes.
7. **Release to a small share first** (say 10%), watch for a few days, then widen.

**Use the first 30 testers for this.** The content plan needs 30 testers in January and Google needs 12 on
Android. Ask Android users among them to install through the closed test, so the 14 days run alongside.
Invite 20 or more: if people leave and fewer than 12 have stayed 14 days, you wait longer.

## Open points before an upload

| What | Why | Who |
|---|---|---|
| Rights to the Krishna character art | He is in the app, and the listing would show him | you |
| Grievance officer's name and email | The privacy notice and the deletion page still show a placeholder | you |
| Lawyer's review of privacy notice and terms | Both say "draft"; Google requires a real privacy policy | you |
| **The reviewers' account** | The sign-in is built; the account itself and its code are yours to make (*Reviewers' sign-in*, below) | you |
| Google sign-in for the Play build | Play signs the app with its own key. Add an Android OAuth client in Google Cloud with the SHA-1 from Play Console → App integrity | you |
| Email code sign-in | `{{ .Token }}` in Supabase's Magic Link and Confirm signup templates | you |
| Screenshots | 2 to 8, taken on a real phone from the real app, with made-up conversations | you, on the phone |
| Crash reports | The app sends none today. Play's own Android vitals covers a first test | later |
| Buying a plan in the app | The app sells nothing and links to no price page. Keep it so until Play Billing is built | later |

## The upload key

Make it on your own computer, not in a chat or a cloud session. Keep the file and its password in a password
manager: they are what lets you send updates.

```bash
keytool -genkeypair -v -keystore kanha-upload.keystore -alias upload -keyalg RSA -keysize 4096 -validity 10000
```

Use the same password for the store and the key. Turn the file into text:

```bash
base64 -i kanha-upload.keystore | tr -d '\n' > kanha-upload.txt
```

In GitHub → Settings → Secrets and variables → Actions, add:
- `KANHA_UPLOAD_KEYSTORE_BASE64`: what is in `kanha-upload.txt`. Then delete that file.
- `KANHA_UPLOAD_PASSWORD`: the password.

This repository is public, so anyone signed in to GitHub can download what a workflow keeps. That is fine
for the bundle (it is what Play hands out) and never for the key, which is deleted after the build.
Raise `versionCode` in `mobile/android/app/build.gradle.kts` for every upload.

## Reviewers' sign-in

Google's reviewers can't receive an emailed code, so one address has a fixed code instead. They use the
app's ordinary email screen. The address is in Vercel as `APP_REVIEW_EMAIL` (`play-review@kanha.example`; `.example`
can never receive mail, so nobody can ask for a code to it). The code is that account's password in Supabase and is
kept nowhere else.

1. **Make a random 10-digit code** in your password manager: digits only, not a date or a phone number.
2. **Supabase → Authentication → Users → Add user → Create new user.** Email `play-review@kanha.example`, password the
   10-digit code, *Auto Confirm User* ticked.
3. **Try it** in the app (0.8.1 or later): type the address, tap *Email me a code*, type the code.
4. **Play Console → App content → App access** → "All or some functionality is restricted" → add instructions:
   - Username: `play-review@kanha.example`. Password: the code.
   - > On the sign-in screen, type the email address under "or with email" and tap "Email me a code". No email is
     > sent for this address. Type the 10-digit code and tap "Sign in". Then tick the required boxes to continue.

- **What it can do:** only what any free account can. If someone guesses it, they get an empty test account.
- **Deleting it in the app** clears its conversations, memory and consent but keeps the sign-in, so the next review still works.
- **10 messages a day** on the free plan may be too few for a review. Give the account Plus once it exists.
- **Changing the code:** delete the user in Supabase and add it again, then update Play Console.
- **Turning it off:** delete the user in Supabase, remove `APP_REVIEW_EMAIL` in Vercel and redeploy. Keep it while the app is on
  Play: Google reviews updates too.

## Listing

**Category:** Lifestyle. **Price:** free. **Ads:** no. **Contact email:** the grievance address or a support one.

| | English (India) | हिन्दी |
|---|---|---|
| Name (30) | Kanha: talk with the Gita | कान्हा: गीता से बात |
| Short description (80) | An AI companion for everyday worries, drawing on the Bhagavad Gita. | रोज़ की उलझनों में एक AI साथी, भगवद् गीता के सहारे। |

**Full description, English**

> Some things are hard to say to anyone. Say them to Kanha.
>
> Kanha is an AI companion for work, family, study, love and loss. Tell it what is on your mind. It answers in a few plain words, pushes back when it should, and draws on the Bhagavad Gita when that helps.
>
> PLEASE KNOW THIS FIRST
> Kanha is software. It is not God, not Krishna, not a guru and not a therapist. It speaks in Krishna's voice, and the figure you see is an AI-animated drawing. AI can be wrong: check what matters with someone who knows the texts.
>
> WHAT YOU CAN DO
> • Talk in English, हिन्दी or Hinglish
> • Type, or talk aloud in voice mode and interrupt whenever you like
> • Open the verse behind an answer and read what it means
> • Read one verse from the Gita each day
> • Go back to earlier conversations
>
> ANSWERS ABOUT THE BOOKS ARE CHECKED
> Before you see an answer about the Gita, the Bhagavatam or the Mahabharata, two AI checkers compare it with our library. When it can't be backed up, Kanha says it isn't certain. If something still reads wrong, tap Report under the reply.
>
> YOUR WORDS STAY YOURS
> • No ads and no advertising trackers
> • See what Kanha remembers about you, and erase it
> • Delete your account and everything in it from the app
>
> For adults aged 18 and over. If you are in danger, call 112. For free mental-health support in India, call Tele-MANAS on 14416.

**Full description, Hindi**

> कुछ बातें किसी से कहना मुश्किल होता है। कान्हा से कहिए।
>
> कान्हा एक AI साथी है: काम, परिवार, पढ़ाई, प्यार और बिछड़ने की बातों के लिए। जो मन में है, लिखिए या बोलिए। वह थोड़े, सीधे शब्दों में जवाब देता है, ज़रूरत हो तो टोकता भी है, और जहाँ काम आए वहाँ भगवद् गीता का सहारा लेता है।
>
> पहले यह जान लीजिए
> कान्हा एक सॉफ़्टवेयर है। वह न भगवान है, न कृष्ण, न गुरु, न डॉक्टर। वह कृष्ण की आवाज़ में बोलता है, और जो चित्र दिखता है वह AI से चलने वाला चित्र है। AI ग़लत भी हो सकता है: ज़रूरी बात किसी जानकार से पूछ लीजिए।
>
> आप क्या कर सकते हैं
> • हिन्दी, English या Hinglish में बात
> • लिखकर, या बोलकर; बीच में टोक भी सकते हैं
> • जवाब के पीछे का श्लोक और उसका अर्थ
> • हर दिन गीता का एक श्लोक
> • पुरानी बातचीत पर लौटना
>
> ग्रंथों की बात जाँचकर
> गीता, भागवत या महाभारत के बारे में हर जवाब दिखाने से पहले दो AI जाँचकर्ता उसे हमारे संग्रह से मिलाते हैं। पक्का न हो तो कान्हा साफ़ कहता है। फिर भी कुछ ग़लत लगे तो जवाब के नीचे Report दबाइए।
>
> आपकी बात, आपकी
> • न विज्ञापन, न विज्ञापन वाले ट्रैकर
> • कान्हा को क्या याद है, देखिए और मिटाइए
> • ऐप से ही खाता और सब कुछ मिटाइए
>
> 18 साल या उससे बड़ों के लिए। ख़तरा हो तो 112 पर फ़ोन करें। मन की परेशानी में मुफ़्त मदद: टेली-मानस 14416।

**Graphics**
- Icon: `docs/store/icon-512.png` (512×512, square: Google rounds the corners itself).
- Feature graphic: `docs/store/feature-graphic-en.jpg` and `-hi.jpg` (1024×500). They carry the AI line and no figure.
- Screenshots: portrait 9:16, 1080×1920 or larger. Suggested: a conversation; an open verse; today's verse;
  voice mode; "What Kanha remembers". No real person's words. The AI label must be visible.

## Forms under *App content*

**Privacy policy:** `https://kanhacall.vercel.app/privacy` (your own domain once you have it).
**Target audience:** 18 and over only. **Ads:** none. **News, government, financial:** no.
**Health:** none of the health features. Never describe Kanha as treating anxiety or depression.
**Content rating:** answer that people talk with an AI, and that talk can touch on grief, self-harm and abuse,
where it gives helplines. No user-to-user contact, no location sharing, no gambling.
**AI-generated content:** Play requires a way to report a reply without leaving the app: "Report" is under each one.

### Data safety

- Collects or shares data: **yes**. Encrypted in transit: **yes**. People can ask for deletion: **yes**.
- Deletion link: `https://kanhacall.vercel.app/delete-account`

| Data type | Collected | Shared | Needed | Why |
|---|---|---|---|---|
| Email address | yes | no | required | account management |
| User IDs | yes | no | required | account management, app functionality |
| Other in-app messages (the conversation) | yes | no | required | app functionality, personalisation |
| Political or religious beliefs | yes | no | required | app functionality, personalisation |
| Health info | yes, if they write about it | no | optional | app functionality |
| Other user-generated content (report notes) | yes | no | optional | app functionality |
| App interactions (messages per day, for limits) | yes | no | required | app functionality, fraud prevention |
| Voice or sound recordings | no | no | | the phone's own recogniser hears the speech; the app sends us text only |
| Location, contacts, photos, device IDs, crash logs, advertising data | no | no | | not used |

- **Why "shared: no":** AI and hosting companies process messages for us and on our instructions, which Google
  calls a *service provider*. That holds only while their contracts say so: have the lawyer confirm it.
- **Why religious beliefs and health are yes:** the form has no "maybe". People say these things to Kanha and
  the memory profile can hold them. Declaring too little is the mistake that gets apps removed.
- If crash reports, push or Play Billing are added, change this table and the form in the same release.

## Undoing a release

Play can't take an installed version back. Halt the rollout, fix, raise `versionCode`, upload again.
`APP_MIN_VERSION_CODE` in Vercel makes older builds ask for an update.

## Sources

- [Testing requirements for new personal accounts](https://support.google.com/googleplay/android-developer/answer/14151465)
- [Data safety form](https://support.google.com/googleplay/android-developer/answer/10787469)
- [Account deletion](https://support.google.com/googleplay/android-developer/answer/13327111)
- [Listing graphics](https://support.google.com/googleplay/android-developer/answer/9866151)
- [AI-generated content](https://support.google.com/googleplay/android-developer/answer/14094294)
