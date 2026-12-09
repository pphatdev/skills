---
name: project-post
description: >-
  Write or refresh a post or portfolio entry about a software project, with
  real screenshots of the live site (dark and light), a widescreen cover card in the
  project's own fonts and colours used as the thumbnail and social image,
  images previewed then uploaded to an image host, and the post saved as a
  draft through a CMS API. Use when the user asks to announce a project, write
  about a redesign, add screenshots or a cover to a project post, or create a
  portfolio entry for a site.
user-invocable: true
---

# Project post

## Purpose

Turn a live project into one post or portfolio entry, end to end: facts,
screenshots, cover card, Markdown, preview, upload, save. Writing rules
(voice, Markdown, metadata, saving) come from the
[`blog-post`](../blog-post/SKILL.md) skill: follow its steps 1, 3, 5 and 6
when writing.

Pick the job first:

| Job | Starts from | Ends with |
| --- | --- | --- |
| **New project** | the live site and repo | a new post (draft) |
| **Redesign** | the live site, the repo's design notes and `git log` | a post about what changed |
| **Portfolio entry** | the live site and repo | a project page: gallery, about, features, stack |
| **Refresh** | the existing post and the live site | the same post with new screenshots, a cover and fixes |

## Workflow

### 1. Gather the facts

Never describe a feature, label, shortcut, version or number you haven't
seen.

- **Live site:** open it and read the real labels, links and numbers.
- **Repo:** read the README, the routes, any design notes or `AGENTS.md`,
  the package manifest (for versions) and
  `git log --format='%h %ad %s' --date=short`. Where the README and the
  code disagree (a dependency the README names but the manifest doesn't
  have), trust the code and tell the user.
- **No repo:** use the live site only, and say so.
- **Refresh:** fetch the post, save its content as `original.md` as a
  backup, and list every claim that no longer matches the live site.
- Check the slug or name is free in the CMS before creating anything.

### 2. Screenshots

Set up a working folder once per session:

```shell
eval "$(<skill-dir>/scripts/setup.sh <workdir>)"
cd <workdir>
```

`setup.sh` installs `playwright-core` and `sharp`, copies the scripts and
the cover template in, finds Playwright's cached Chromium (install it with
`npx playwright-core install chromium` if there is none), and on Linux
without sudo fetches missing system libraries into the workdir. It prints an
`export` line: prefix later `node` commands with it in a new shell.

1. **Look first.** Shoot the home page and look at it before planning the
   rest. If the app opens empty for a new visitor, ask whether to add demo
   data, keep the empty state, or use the user's own screenshots.
2. **Demo data**, if chosen: add it through the app's own forms in a
   throwaway browser context and save `storageState` to `state.json`. Log
   every non-GET request while seeding and confirm nothing reached a real
   account. Use generic content and real public sites. Tell the user
   exactly what you added.
3. **Shoot.** List the pages in `shots.json` (the format is at the top of
   `scripts/shoot.mjs`: `path`, `scrollTo`, `heading`, `click`, `theme`) and
   run `node shoot.mjs shots.json`. Shots are 1920×1080, dark unless
   `"theme": "light"`, with waits for animations. Always start with a clean
   shot of the home page. For a portfolio entry, shoot each page as a
   `dark-<n>` / `light-<n>` pair.
4. **Check every image.** A contact sheet of all shots is the quickest way.
   Retake anything empty, collapsed or half-loaded. Note what's outdated
   (old commands, stale versions) and pairs that look the same because a
   section is dark in both themes on purpose.
5. **Convert:** `node towebp.mjs home=section-1-1 search=section-2-1 …` for a
   post, or `dark-1=dark-1 light-1=light-1 …` for a portfolio entry.

### 3. Cover card

One 2560×1440 title card in the "Stack" layout is both the thumbnail
(`webp/cover.webp`, uploaded) and the social image (`cover.png`, kept
locally).

1. `node style.mjs <url>` prints the site's fonts and colours.
2. Edit `cover-card.html` in the workdir: set the Google Fonts link and the
   `:root` variables, then replace every `{{…}}`:
   - **Label:** `// side project · <domain>` or `// redesign · <package>`.
   - **Name:** the product or package name (lower `--title-size` to about
     110px for a long one).
   - **One line:** with at most one `<em>` accent phrase.
   - **Description:** two lines, from the post.
   - **Chips or command:** key chips for a keyboard-first app, otherwise the
     start or install command.
   - **Windows:** three screenshots back to front, the home page in front,
     each with its real URL. Leave out any that show something outdated.
   - **Footer:** the domain and the author's name.
3. `node render.mjs cover-card.html` writes `cover.png` and
   `webp/cover.webp`. Look at the PNG and re-render until the title clears
   the windows, no descender touches the line below, and nothing is cut
   off.

### 4. Write

- **New project:** the project announcement template in `blog-post`.
- **Redesign:** what the project is and that it was redesigned, then
  `Why I redesigned it`, `What's new` (one sub-heading per page, each with
  its screenshot), `The design`, `Try it`. If the reason isn't written down
  anywhere, write a neutral one and flag it.
- **Portfolio entry:** a gallery of the dark/light pairs, then `About`,
  `Features`, a commands or shortcuts table if there is one, and
  `Tech stack` with the versions from the manifest.
- **Refresh:** keep the author's wording. Add screenshots where each feature
  is described, change only sentences that no longer match, and show the
  diff against `original.md`.

### 5. Preview, then upload

Never upload before the user has previewed the files.

1. Show a table: local path, what it shows, target path. Include
   `cover.webp`, the post file and the metadata table.
2. After the user confirms, upload. For a GitHub repo used as an image host:

   ```shell
   ASSETS_REPO=owner/assets <workdir>/upload.sh blogs/<slug> <workdir>/webp
   ```

   It reads `ASSETS_TOKEN` (or `GH_TOKEN`) from the environment or `./.env`,
   never prints it, and skips files that already exist. Add `--replace`
   only when the user agreed to replace those files. Raw GitHub links cache
   for about 5 minutes.
3. Report each uploaded path.

### 6. Save

- Build every JSON body with a script and report what the API returns.
- Create as a draft or unpublished entry. Publish or schedule only when the
  user asks.
- When updating, send only the changed fields, plus any status field the API
  resets when it's missing. Some CMS APIs fill missing fields with defaults
  (for example `published: true`), so read the entry back after every
  update and fix anything that changed.
- Never delete old images from the host.

## Output

- The post or entry link, its status, and when it goes live if scheduled.
- The uploaded paths, and `cover.png` as the image for social posts.
- What to check: guessed sentences, outdated screenshots, demo data, version
  mismatches, and the backup path for a refresh.

## Anti-patterns

- Describing a feature from the README without seeing it on the live site.
- Screenshots that are empty, half-loaded or show outdated commands.
- A cover whose title overlaps the windows or whose text is cut off.
- Uploading before the user previewed the files, or overwriting an image.
- Publishing, or changing a live post, without being asked.
- Printing a token or API key.

## Escalation

Stop and ask the user when:

- the app is empty for a new visitor (demo data or not);
- the live site and the repo disagree on something the post states;
- a target image path or slug already exists;
- an update changes a field you didn't send, such as the publish status.
