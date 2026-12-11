---
name: telegram-post
description: >-
  Write a short Khmer announcement for Sophat's Telegram channel about a new
  project, feature, release or update, in the channel's established style
  (Khmer prose with English tech terms, ✅ feature list, 🔗 links). Use when the
  user asks for a Telegram post/message/caption, "post to channel", "announce
  this", or "write it like my recent posts".
---

# Telegram channel post (Khmer)

Write one ready-to-paste Telegram message announcing what the user built or
shipped. The audience is Khmer-speaking developers and friends who follow the
channel. Each post goes out with a screenshot or short video, so the text stays short.

## 1. Gather the facts first

Never invent features. Work out what is new from these sources, in order:

1. The user's message (features, links, screenshots).
2. A live URL they give: fetch it and note the real features.
3. A blog post on pphat.me about it (`https://pphat.me/posts/<slug>`), if one exists.
4. The current repo: README, `git log` for recent commits, routes and pages.

If you can't find the try-it link or the more-info link, ask for it instead of guessing.

## 2. Pick the opening

| Situation | Opening pattern |
| --- | --- |
| A new project you built | `ថ្មីៗនេះខ្ញុំបានបង្កើត <Thing> មួយដែល<purpose>` |
| An update to an existing project | `ថ្មីៗនេះខ្ញុំបាន Update <what> (<Khmer gloss>) <detail>` |
| An official launch or public release | `**<Product Name>** ត្រូវបានដាក់ឱ្យប្រើប្រាស់ជាផ្លូវការហើយ!`, then one line on who can use it and how |

If the project has a name, add it with `ដែលមានឈ្មោះថា` and put the name in
`backticks`. Optionally follow it with `ឬ <Khmer meaning>`.

## 3. Structure

```
<opening sentence, 1–2 lines>

[optional lead-in, e.g. ដែលមាន Feature:]
✅ <feature>
✅ <feature>
✅ <feature>

🔗 សាកល្បង: <live url>
🔗 ព័ត៌មានបន្ថែម: <blog / repo / short link>
```

- Use **2–5 ✅ lines**. Each one is a short phrase, not a sentence. Start the
  ones about an update with `បន្ថែម` ("added"). A line can add detail after a
  colon, for example `✅ Online: អាចលេង...`.
- Link labels: `🔗 សាកល្បង:` is the try-it link, `🔗 ព័ត៌មានបន្ថែម:` is the
  more-info link, and `🔗 អាចសាកល្បងបាន៖` is used when there's only one link.
  Only include links you actually have.
- Prefer `go.pphat.me/<name>` short links or `<name>.pphat.me` domains when the user has them.

## 4. Language and tone

- Write the prose in Khmer. Keep tech and product terms in English as-is:
  Map, API, UI, Web Extension, Typing Game, Online, Bookmarks, Notes, Developer, Open API.
- Add a Khmer gloss in parentheses for an English term the reader might not
  know: `Filter Boundaries (ព្រំប្រទល់)`.
- Use Khmer numerals inside Khmer text (`៣កម្រិត`, `៤ ថ្នាក់`, `១០០%`).
- Write in the first person (`ខ្ញុំ`). Keep it friendly, plain and proud, with no hype.
- Use only the ✅ and 🔗 emoji, plus at most one `!` in a launch opening. No hashtags.
- Formatting: `**bold**` only for the product name in launch posts, and
  `backticks` only for a project's proper name.
- Keep the whole post under 600 characters.

## 5. Output

Reply with:
1. The post in one ```text code block, ready to paste.
2. One line suggesting the media to attach (a screenshot of the main screen,
   or a 20–90 second screen recording for games and interactive demos).
3. If anything was unclear, at most one short note listing what to check,
   such as a feature you weren't sure of or a missing link.

Don't send or post the message anywhere. The user posts it themselves.

## Examples (past channel posts)

**Update**
```text
ថ្មីៗនេះខ្ញុំបាន Update Filter Boundaries (ព្រំប្រទល់) ពីខេត្ត ដល់ ឃុំ និង អាចបង្ហាញលើ Map បាន

✅ បន្ថែម Map UI
✅ បន្ថែម API ព្រំប្រទល់

🔗 ព័ត៌មានបន្ថែម: https://go.pphat.me/geo-cambodia
```

**New project (named)**
```text
ថ្មីៗនេះខ្ញុំបានបង្កើត Typing Game មួយដែលមានឈ្មោះថា `Om Touk` ឬ ប្រណាំងទូកសម្រាប់ហ្វឹកហាត់ល្បឿនក្នុងការសរសេរ

✅ លេងម្នាក់ឯង មាន ៣កម្រិត: ងាយ, មធ្យម, ពិបាក
✅ Online: អាចលេងជាមួយគ្នា និង បង្កើតបន្ទប់សម្រាប់លេងជាមួយមិត្តភក្តិ
✅ លេងលើឧបករណ៍តែមួយ

🔗 ព័ត៌មានបន្ថែម: https://om-touk-game.pphat.me
```

**New project with a feature lead-in**
```text
ថ្មីៗនេះខ្ញុំបានបង្កើត Web Extension មួយដែលជាជំនួយដល់ការងារ Research ប្រចាំថ្ងៃ

ដែលមាន Feature:
✅ Web search
✅ Bookmarks
✅ Notes
✅ Custom Domain Name (Auth)
✅ Local/Remote

🔗 សាកល្បង: https://notes.pphat.me
🔗 ព័ត៌មានបន្ថែម: https://pphat.me/posts/introducing-index-notes-pphat-me
```

**Official launch**
```text
**Cambodia Geography API** ត្រូវបានដាក់ឱ្យប្រើប្រាស់ជាផ្លូវការហើយ!

ឥឡូវនេះ Developer ទាំងអស់អាចប្រើ Open API នេះបានដោយសេរី

✅ ទិន្នន័យពេញលេញ ៤ ថ្នាក់រដ្ឋបាល (ខេត្ត/រាជធានី, ស្រុក/ខណ្ឌ/ក្រុង, ឃុំ/សង្កាត់, ភូមិ)
✅ ឥតគិតថ្លៃ ១០០% សម្រាប់មនុស្សគ្រប់គ្នា
✅ ល្បឿនលឿន

🔗 អាចសាកល្បងបាន៖ https://opengeo-cambodia.pphat.me
```
