---
name: blog-post
description: >-
  Write one blog post that matches the voice and Markdown conventions of an
  existing blog, from checked facts, with images previewed before upload, and
  optionally save it as a draft through the blog's CMS API. Covers project
  announcements, usage guides for an API or tool, and personal stories such as
  a trip or event. Use when the user asks to write, draft or publish a blog
  post, article or write-up.
user-invocable: true
---

# Blog post

## Purpose

Write one post that reads as if the blog's author wrote it: same voice, same
headings, same image layout. The output is a Markdown file, plus the metadata
the blog needs. Saving to a CMS is optional and only ever as a draft.

For a post about a software project with screenshots and a cover image, use
the [`project-post`](../project-post/SKILL.md) skill, which follows this one
for the writing.

## Workflow

### 1. Learn the blog

Before writing, find out how this blog works. Ask for anything you can't
find, once, in one message.

- **Voice:** read two or three recent posts of the same type. Note the
  language, person (`I` or `we`), sentence length, heading style (H1 or H2,
  bold, emoji), how code and UI labels are marked, and how posts open and
  close.
- **Rendering:** what the Markdown is rendered by, and whether it supports
  raw HTML (galleries, `<br/>`), tables and footnotes. Copy the markup an
  existing post uses for galleries instead of inventing one.
- **Images:** where existing images are hosted and how they are named.
- **Saving:** whether there is a CMS API, its endpoint, auth header and the
  body it expects. Read the key from an environment variable or `.env`
  inside the command, never from the chat. Never print it.

Write what you learn in a short "house style" note in the working folder and
reuse it for the next post.

### 2. Gather the facts

Never invent features, parameters, numbers, dates, names or events.

- **Project or guide:** read the live site, the repo's README and routes,
  `git log`, and any API docs. Every parameter, value and shortcut you list
  must exist.
- **Story:** use only what the user tells you and the photos they give. If
  the timeline or names are thin, ask before writing rather than filling
  gaps.

### 3. Pick the post type

**Project announcement**

```
<One sentence: what you built, linked, and where it lives. One line on what it's for.>

## Why I built it
<the problem, first person, 2–4 sentences>

## Features
### <Feature as a short phrase>
<what it does and how to use it; UI labels and shortcuts in **bold**>
(a table when there's a list of shortcuts or options)

## The design
<a short paragraph on the look and feel>

## Try it
<the link and one concrete first step; an invitation for feedback>
```

**Usage guide** (API, CLI, library)

- Open with what it is in one or two sentences.
- For every option: one sentence on what it does, the parameter and its
  values, a code block with the exact snippet, then the result (output or
  image).
- List parameters in a table: name, description, required, default.
- Show visual variants (themes, sizes) side by side in a gallery.
- Close with links to the repo and docs.

**Personal story** (trip, event, team day)

- Write in the blog's language and register: if past stories are casual and
  funny, so is this one.
- Tell it in time order, one section per scene, with photos between scenes.
- Follow the blog's habits for names, places, quotes, numerals and emoji.

### 4. Images

- Use URLs the user gives you, or upload the local images they give you.
  Otherwise leave clearly marked placeholders and list them. Never make up
  image URLs that look real.
- Convert to WebP (quality about 80) and name by position:
  `section-<n>-<m>.webp`, where `n` is the post section and `m` the order in
  it, under one folder per post (for example `blogs/<slug>/`).
- **Preview first.** List each local file's full path, what it shows and
  its target path, and upload only after the user confirms. "Upload it" in
  the request is not a preview of the images.
- Never overwrite an existing file without asking. If the host is a GitHub
  repo, `project-post/scripts/upload.sh` uploads a folder and skips files
  that already exist.

### 5. Metadata

| Field | Rule |
| --- | --- |
| `title` | Follow the blog's pattern for the type, e.g. `Introducing <Name>: <what it does>` or `Using <X> with <Y>` |
| `slug` | Lowercase and dashes, matching how existing slugs are built (some blogs date stories: `DD-MM-YYYY-<place>`) |
| `description` | One sentence in the post's language, within the CMS's length limit |
| `tags` | 2–4 tags the blog already uses, lowercase unless the blog does otherwise |
| `thumbnail` | A URL from the user, the cover from `project-post`, or a cover photo. If there is none, say so |

### 6. Save

1. Write the post to a Markdown file and show the metadata table.
2. Save to the CMS **only when the user asks**, and as a draft by default.
   Build the JSON body with a script, not by hand, so the Markdown is
   escaped correctly. Report the returned id, slug and status.
3. Schedule or publish only when the user asks, and at the time they give.

## Standards

- A blank line before and after every image, gallery, code block, table and
  heading. A heading glued to the end of an image line doesn't render.
- No H1 for the post title when the title is a separate field.
- Captions on gallery images are real captions, or left empty on purpose.
- Plain words. Name the actual feature instead of describing it in general
  terms.

## Output

- The Markdown file's path and the metadata table.
- The images: uploaded paths, or the placeholder list.
- What to check: facts you couldn't confirm, guessed sentences, missing
  images or thumbnail.

## Anti-patterns

- Marketing language ("revolutionary", "seamless", "game-changer").
- Features, parameters or events you didn't check against a source.
- Rewriting a casual voice into formal prose, or translating a post the
  author writes in another language.
- Uploading before the user has previewed the images, overwriting an
  existing image, or printing a token or API key.
- Publishing, or changing a live post, without being asked.

## Escalation

Stop and ask the user when:

- the blog's voice or conventions can't be found and there are no posts to
  learn from;
- a fact the post depends on (a name, a date, a number) has no source;
- an image path already exists, or a live post would change on save;
- the CMS API returns something unexpected, such as a draft coming back
  published.
