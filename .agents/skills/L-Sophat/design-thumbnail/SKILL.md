---
name: design-thumbnail
description: >-
    Design a widescreen 2560x1440 thumbnail for a pphat.me post or project,
    used as the post image (thumbnail.webp, uploaded to pphatdev/assets) and
    as the image attached to the Telegram post (thumbnail.png). Three layouts rendered from HTML templates -
    "stack" for a project (browser windows of the live site), "guide" for a
    usage guide (code snippet and its result), "story" for a personal story
    (the user's photo with a Khmer title). Use when the user asks for a thumbnail,
    cover, banner, title card or Telegram image, or wants to replace a
    post's thumbnail.
---

# Thumbnail for pphat.me

One 2560×1440 card, rendered from an HTML template with Playwright, used as
both the post's thumbnail and the Telegram image. The viewers scroll past it
on pphat.me, in link previews and in the Telegram channel, so it has to read
at a glance: one big title, a short line, one picture.

## 1. Pick the layout

| Post | Layout | Template | Picture |
| --- | --- | --- | --- |
| Project announcement, redesign, Projects entry | **Stack** | `templates/stack.html` | three screenshots of the live site fanned in 3D |
| Usage guide (API, tool, library) | **Guide** | `templates/guide.html` | the first real snippet in a code window, and the result it renders |
| Personal story (Khmer) | **Story** | `templates/story.html` | one of the user's photos, full bleed |

Examples: `projects/notes.pphat.me/cover.webp` and
`blogs/introducing-index-notes-pphat-me/cover.webp` in the assets repo are
Stack cards (older posts named the file `cover.webp`; new ones use
`thumbnail.webp`). For a project post, the [`project-post`](../project-post/SKILL.md)
skill takes the screenshots, then sends you here for the thumbnail.

## 2. Set up

Use the same workdir as the post, in the scratchpad:

```shell
eval "$(bash .agents/skills/project-post/scripts/setup.sh <workdir>)"
cd <workdir>
```

It installs `playwright-core` and `sharp`, copies `render.mjs`, `style.mjs`
and `upload.sh` in, copies the templates to `<workdir>/templates/`, and
prints the `export CHROME=…` line. Prefix later `node` commands with that
line in a new shell.

## 3. Gather what goes on the card

Never put a word, number or snippet on the card that you haven't seen in a
source. Everything comes from the post, the live site or the user.

- **Stack:** name, domain, one line and the description from the post;
  screenshots `out/<name>.png` from `project-post` (home page in front).
  Key chips for a keyboard-first app, otherwise the start command.
- **Guide:** the product name, its domain, the first snippet in the guide
  exactly as written, three to five real parameter names, and the result:
  a remote URL of the real output (for example
  `https://stats.pphat.top/stats?username=pphatdev`) or a screenshot in
  `out/`.
- **Story:** the post title (Khmer, with its emoji), the place and date in
  Khmer numerals, and the photo. Use a photo the user gave or one already in
  the post (`blogs/<slug>/section-1-1.webp`). Ask which one if there are
  several and none is obviously the group shot. Copy it to `photos/`.

## 4. Fill the template

1. `cp templates/<layout>.html thumbnail.html`.
2. **Colours and fonts.** Stack and Guide: run `node style.mjs <url>` on the
   live site and set the Google Fonts link and the `:root` variables to the
   site's own fonts and accent. Story: pick `--accent` from the photo (sky,
   sea, a shirt) and keep Kantumruy Pro.
3. Replace every `{{…}}`. The comment at the top of each template lists its
   own rules. At most one `<em>` accent phrase per card.
4. Delete the blocks you don't use (the chips or the command in Stack, the
   result in Guide, the one-line `<p>` in Story when the title says it all),
   and check that no `{{` is left: `grep -n '{{' thumbnail.html`.

Layout notes:

- **Stack:** a long name (a domain) needs `--title-size` of about 110px.
- **Guide:** the code window runs the full width, so a one-line URL fits
  unwrapped. Lower `--code-size` to 28px for a line of about 120
  characters. Ligatures are off, so `<!--` and `=>` show as typed.
- **Story:** set `--focus` (the `object-position`) so the faces stay in the
  frame and out from under the title. When faces fill the whole frame, as in a
  group selfie, add `class="band"` to `<body>`. The photo then sits above a
  solid strip that holds the text. Keep Khmer `line-height` at 1.5 or more,
  or vowels and subscripts get clipped.

## 5. Render and check

```shell
node render.mjs thumbnail.html          # thumbnail.png and webp/thumbnail.webp
node render.mjs thumbnail.html thumbnail-b  # a variant, to compare side by side
```

Read `thumbnail.png` with the Read tool and fix, then re-render, until:

- no text is cut off, overflows its box or touches a window, photo face or
  the code window;
- no Khmer vowel or subscript is clipped, and emoji show in colour;
- every image loaded (`render.mjs` prints `MISSING IMAGES` otherwise);
- the title still reads when the card is scaled down to about 400px wide.

## 6. Preview, then upload

Never upload before the user has seen the card. Show the full path of
`thumbnail.png` and what's on it. Upload only after they confirm, from the
admin.pphat.me root:

```shell
bash <workdir>/upload.sh blogs/<slug> <workdir>/webp             # a post
bash <workdir>/upload.sh projects/<domain> <workdir>/webp        # a Projects entry
```

`upload.sh` uploads every `.webp` in the folder, so move test renders and
variants out of `webp/` first. It skips a file that already exists. Add
`--replace` only when the user has agreed to replace the current thumbnail.
Raw links cache for about 5 minutes.

The thumbnail URL is
`https://raw.githubusercontent.com/pphatdev/assets/main/<folder>/thumbnail.webp`.
To put it on an existing post, `PATCH /v1/api/articles/<id>` with
`{ thumbnail }` (or the project rules in `project-post` section 6). Say
first if the post is public, because the change shows on pphat.me straight away.

## 7. Hand over

- The thumbnail URL, or the local `webp/thumbnail.webp` if not uploaded.
- `thumbnail.png` (full path) as the image to attach to the Telegram post from
  the `telegram-post` skill.
- Anything you guessed or couldn't check (a photo choice, a colour, a
  shortened line).

## Anti-patterns

- Made-up features, parameters, numbers or Khmer text on the card.
- A screenshot or result that shows something outdated.
- Two accent phrases, a paragraph of text, or a title under 100px.
- Shipping without reading the rendered PNG.
- Uploading before the user has seen the card, or replacing a thumbnail
  without asking.
