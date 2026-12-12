# PPhat Skills

<img width="1901" height="1079" alt="image" src="https://github.com/user-attachments/assets/9d6111fc-c404-4fb1-a588-fb1446b48c6b" />

A curated collection of skills for agent workflows, following the open
[Agent Skills](https://agentskills.io) `SKILL.md` format. The same 26
skills live in one place - the cross-agent standard `.agents/skills/`
directory, one folder per author (plus `.agents/agents/` for role
skills) - load natively in Mistral Vibe and install into any agent with
`pphat add skill` - see [Multi-agent support](#multi-agent-support) for
how each agent is bridged.

## Structure

```
.
├── .agents/                 canonical skills - edit here
│   ├── skills/              catalog skills, one folder per author: <owner>/<skill>/
│   │   ├── pphatdev/        the maintainer's workflow skills
│   │   │   ├── brainstorming/   design: brainstorming, research, planning
│   │   │   ├── debug/           development: run, debug, test
│   │   │   └── ...
│   │   └── L-Sophat/        a contributor's skills, under their GitHub handle
│   └── agents/              role skills: who does it
│       ├── agent-start/     startup contract for every session
│       ├── design/          design-agent
│       ├── development/     development-agent
│       ├── testing/         testing-agent
│       ├── documentation/   documentation-agent
│       └── rules/          governance-agent
├── .vibe/config.toml        Vibe skill_paths wiring
├── .github/
│   ├── workflows/skills.yml     CI: validate, discovery
│   ├── workflows/submissions.yml  submission bot: checks, review labels, publish
│   ├── CONTRIBUTING.md         how to add or submit a skill
│   ├── PULL_REQUEST_TEMPLATE.md
│   ├── ISSUE_TEMPLATE/          [New], [Import], [Verify] submission forms; bug report, skill request
│   └── CODEOWNERS
├── scripts/
│   ├── validate-skills.sh     frontmatter and name validation (CI-ready)
│   └── submissions/bot.mjs    the submission bot (no dependencies)
├── samples/                 sample projects
│   └── console-mistral-ai/
├── assets/
│   └── cover.jpg              README cover image
└── README.md
```

Canonical skills live only under `.agents/`; the only other dotted
directory is configuration (`.vibe/`). There are no mirrors or generated
copies.

Catalog skills are namespaced by author: `.agents/skills/<owner>/<skill>/SKILL.md`,
where `<owner>` is the author's GitHub handle and `name` in the frontmatter
equals `<skill>`. A skill's id is `<owner>/<skill>` (for example
`L-Sophat/project-structure`), so two authors can both publish a `review`.
Names stay unique per owner. Installed copies are still flat
(`<agent>/skills/<skill>/`), so only one skill of a given name can be
installed at a time; `pphat add skill` keeps the first and says so.

Workflow skills define *how* to do a kind of work (debug, plan, test). Role
skills define *how an agent operates* in a domain and compose the workflow
skills for that domain.

## Task routing

Six routing skills select and compose the others by task shape. Every one
of them validates the request first: an invalid request gets an error
message naming what is missing - never a guess; a valid request is
executed by loading the specific phase skills.

| Skill | Loads when the user asks for | Composes |
|---|---|---|
| `full` | a complete task end to end | design, implementation, documentation, test, e2e |
| `design` | design work only | brainstorming, research, planning |
| `implementation` | implementing a change only | run, coding-standards, security-standards, debug |
| `documentation` | documentation only | user-, technical-, api-documentation |
| `test` | writing tests only | unit-testing, integration-testing |
| `e2e` | end-to-end tests only | end-to-end-testing |

Complete tasks go to `full`; separated tasks go to the phase skill.
`full` must not be loaded for a separated task, and a phase skill must
not silently absorb a complete one - each returns the routing error
instead. If a composed skill is missing from the session, the routing
skill asks the user to install it (via skills.sh or a manual copy) and
retries - it never improvises a substitute.

## Skill format

Each skill is one directory containing a `SKILL.md` with YAML frontmatter:

```markdown
---
name: my-skill
description: Load this skill when ... (routing text the model sees first)
user-invocable: true
---

# My Skill

Instructions, workflow, standards, anti-patterns, escalation criteria.
```

Conventions this repo enforces:

- Names are lowercase kebab-case, `^[a-z0-9]+(-[a-z0-9]+)*$`, 1-64 chars,
  and the directory name must equal the frontmatter `name`.
- Never reuse a built-in Vibe skill name (`vibe`, `worktree`,
  `skill-creator`, `create-plugin`, `code-review`, `find-skills`) - the
  collision is silently skipped at load time.
- `description` is 1-1024 chars and states *when to load* - it is the only
  text the model sees before selecting the skill.
- Body follows the house template: purpose, workflow, output or standards,
  anti-patterns, escalation criteria.
- Support files live in the same directory, referenced by relative path.

## Adding a skill

1. Create `.agents/skills/<your-github-handle>/<skill-name>/SKILL.md` with valid frontmatter.
2. Validate: `sh scripts/validate-skills.sh` - must exit 0.
3. Reload in your session with `/reload` (Vibe) or start a new session
   (other agents).

## Submitting a skill

You don't need to clone the repository or open a pull request to share a skill.
Submissions go through an issue: a bot checks them, a maintainer reviews them,
and the bot publishes approved ones and credits you as the author.

### From the website (easiest)

Go to [skills.pphat.me/submit](https://skills.pphat.me/submit). You can:

- **Write it in the form**, with a live SKILL.md preview and a checklist.
- **Import from a public GitHub repo**: paste `owner/repo` or a link to the
  folder, then pick one skill or several at once. The bot copies the whole folder
  (SKILL.md, `references/`, `scripts/`) from the commit it checked.
- **Pick a folder on your device**. It's read in your browser and never uploaded.

`submit for review ↗` opens a prefilled issue here. A long skill, or one with
files besides SKILL.md, is sent as a compressed `skill-bundle/1` block, which
the bot unpacks for you. A skill too big even for that can be submitted by
signing in with GitHub, or copied and pasted into the form.

### Straight from GitHub

Open an issue with one of the forms under [Issues → New issue](https://github.com/pphatdev/skills/issues/new/choose):

| Form | Title | For |
|---|---|---|
| **[New]** | `[New]: <skill-name>` | Paste a SKILL.md into the issue |
| **[Import]** | `[Import]: <owner>/<repo>` | Skill folders from your public repo, pinned to a commit, published under `<owner>/` |
| **[Verify]** | `[Verify]: <owner>/<skill-name>` | Claim authorship of a published skill |

### What happens next

| Status label | Meaning |
|---|---|
| `extracting` | A skill-bundle is being unpacked into the issue: SKILL.md becomes readable and editable, and other files are listed |
| `need-fix` | The checks found problems; the report comment lists them. Edit the issue and the checks re-run |
| `validated` | The checks passed (the same `validate-skills.sh` as CI, plus name clashes, file limits and path safety). It waits for review |
| `approved` → `published` | A maintainer approved it. The bot commits it to `.agents/skills/<owner>/<name>/` (your handle for [New], the repo owner's for [Import]), credits you in `.agents/authors.json` and closes the issue |
| `rejected` | Not accepted |

A title that doesn't match its form is renamed by the bot, so it never fails a
submission on its own.

**Maintainers** set the status by adding a label: `approved`, `need-fix`,
`rejected`, or `revalidate` to re-run the checks. Alternatively, comment
`/approve`, `/needs-fix <notes>`, `/reject <reason>` or `/revalidate` (anyone
can use `/revalidate`). The bot removes the label you added and runs the
action, so a refused one (such as approving before `validated`) leaves the
status unchanged.

Full details: [CONTRIBUTING.md](.github/CONTRIBUTING.md).

## Validation

```bash
sh scripts/validate-skills.sh              # checks .agents/
sh scripts/validate-skills.sh DIR           # checks another root
```

Exit code 0 means every skill passes: name slug and directory match,
description length and YAML-safe values, no unknown frontmatter keys, no
reserved or duplicate names. All of this runs in CI - see [CI](#ci).

## Multi-agent support

Every agent discovers skills flat (`<dir>/<skill-name>/SKILL.md`, one
level). The catalog is one level deeper (`<owner>/<skill>/`), so agents
that scan `.agents/skills/` natively don't load it when you work inside
this repo; install the skills you want instead (`pphat add skill` finds
the nested layout). Vibe lists the owner folders in its config:

| Agent | Discovery path | How it is provided |
|---|---|---|
| Mistral Vibe | `skill_paths` in `.vibe/config.toml` | committed config, points at each `.agents/skills/<owner>/` and the role-skill categories |
| Gemini CLI | `.agents/skills/` | not one level deep any more - install via `pphat add skill` |
| Cursor | `.agents/skills/` | not one level deep any more - install via `pphat add skill` |
| OpenCode | `.agents/skills/` | not one level deep any more - install via `pphat add skill` |
| Codex | `.agents/skills/` | native scan (undocumented depth) |
| Claude Code | `.claude/skills/` | not discovered in this repo - install via skills.sh or copy manually |

The collection previously mirrored `.agents/` into `.claude/skills/`,
`.gemini/skills/`, and `.codex/skills/` generated directories. Those
mirrors were removed in favor of the flat canonical layout: one source
of truth, no generated output, no sync script. The trade-off is
documented above - Claude Code does not read `.agents/`, so it needs a
one-time install (see [Installation](#installation)) instead of native
discovery.

The six role skills stay under `.agents/agents/<category>/<name>/`
because Vibe's `skill_paths` config reaches them directly; flat scanners
do not scan `.agents/agents/`, so they are not duplicated there.

### skills.sh support (`npx skills`)

The [skills.sh](https://skills.sh) CLI installs skills from a GitHub
repository into any of its supported agents:

```bash
npx skills add pphatdev/skills --list      # list first
npx skills add pphatdev/skills             # interactive
npx skills add pphatdev/skills --skill debug -a claude-code -y
```

How this repo supports it:

- The catalog skills under `.agents/skills/<owner>/<skill>/` are found by
  the CLI's walk of its discovery containers (CI checks this on every
  push). Two owners' skills with one name install to the same folder, so
  pick one with `--skill`.
- Frontmatter values must not contain `': '`: unquoted YAML scalars
  with a colon-space break strict parsers (the CLI skips such skills
  entirely). The validator rejects them.
- Publishing is pushing to GitHub - this collection is published at
  github.com/pphatdev/skills. Once users install from it, the
  collection appears on the skills.sh leaderboard automatically via
  anonymous install telemetry.

Known scope: the six role skills under `.agents/agents/` are not
discoverable by the CLI, because `.agents/agents/` is not one of its
discovery containers - only the 20 workflow skills install via
skills.sh. To publish the role skills too, they would move under
`.agents/skills/agents/<name>/SKILL.md`.

## CI

`.github/workflows/skills.yml` runs on every pull request and push:

| Job | When | What it does |
|---|---|---|
| validate | PR + push | `validate-skills.sh` - frontmatter, names, duplicates |
| discovery | PR + push | `npx skills add . --list` - the skills.sh CLI must find the collection with no parse errors |

`.github/workflows/submissions.yml` runs the submission bot on issue events
(opened, edited, labeled) and comments. See [Submitting a skill](#submitting-a-skill).

## Installation

Three ways to get the skills, depending on where you start.

### 1. Working inside this repository - zero install

Every agent discovers the skills automatically:

| Agent | Setup |
|---|---|
| Gemini CLI | run `/trust` once - reads `.agents/skills/` |
| Cursor, OpenCode | none - they read `.agents/skills/` on session start |
| Codex | none - it scans `.agents/skills/` |
| Mistral Vibe | trust the folder when prompted, then `/reload` - `skill_paths` is already wired |
| Claude Code | not auto-discovered - use option 2 or 3 below to install into `.claude/skills/` |

### 2. Into another project - via skills.sh (recommended)

```bash
npx skills add pphatdev/skills --list     # preview
npx skills add pphatdev/skills            # interactive: pick skills and agents
npx skills add pphatdev/skills --all      # all skills, all detected agents
npx skills add pphatdev/skills --skill debug --skill planning -a claude-code -y
npx skills add pphatdev/skills -g         # global (~) instead of project
```

The CLI detects your installed agents and installs into each one's
skills directory. Add `--copy` where symlinks are unreliable (for
example Windows without developer mode). A local checkout works the
same way, before any GitHub push:

```bash
npx skills add /path/to/agent-workflows-engineering --list
```

The 20 workflow skills install this way; the six role skills are not
discoverable by the CLI - see
[skills.sh support](#skillssh-support-npx-skills).


### Maintenance after install

```bash
npx skills update          # pull the latest versions
npx skills list            # see what is installed
npx skills remove <name>   # uninstall
```

## License

[MIT](LICENSE). Submitted skills are published under the same license: the submission form's terms checkbox says so.
