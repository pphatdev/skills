# Contributing

Thanks for contributing. The conventions below keep the collection
loadable in every supported agent; the README covers the background.

## Adding or changing a skill

1. Edit the canonical skill under `.agents/` only - there are no
   mirrors or generated copies anywhere in the repo.
2. Follow the house format: unquoted frontmatter with `name` and
   `description`, directory name equal to `name`, a body structured as
   purpose, workflow, standards or output, anti-patterns, escalation.
3. Frontmatter values must not contain `': '` - unquoted YAML scalars
   with a colon-space break strict parsers and the skill gets skipped
   by skills.sh and any strict consumer.
4. Validate and commit:

   ```bash
   sh scripts/validate-skills.sh
   ```

5. CI runs validation plus a skills.sh discovery smoke test.

## Submitting a skill through an issue

No fork or pull request needed: the issue forms and a bot do the paperwork.
Write the skill on [skills.pphat.me/submit](https://skills.pphat.me/submit)
(live preview, import from your repo), or open a form directly:

| Form | Title | For |
| --- | --- | --- |
| **[New]** | `[New]: <skill-name>` | A SKILL.md you paste into the issue, or a `skill-bundle/1` block (the whole folder, gzipped) that [skills.pphat.me/submit](https://skills.pphat.me/submit) fills in for long or multi-file skills |
| **[Import]** | `[Import]: <owner/repo>` | Skill folders in your public repo (scripts and templates included) |
| **[Verify]** | `[Verify]: <owner>/<skill-name>` | Claim authorship of a published skill |

What happens next (labels in brackets):

1. **[extracting]** (a `[New]` issue sent as a `skill-bundle/1` block only):
   the bot unpacks the bundle into the issue. The SKILL.md field becomes the
   plain SKILL.md, which you can read and edit there. An `### Other files`
   section lists the rest, which travel in a hidden block at the end of the
   issue. Then it goes on to the checks below. To change those other files,
   submit the skill again.
2. **[submission]**: the bot (`.github/workflows/submissions.yml`) builds the
   candidate and runs `scripts/validate-skills.sh` over the collection plus the
   candidate. It also checks name clashes, file count and size, and path safety.
   If a title doesn't match its form (say `[New]: my-skil` for the name
   `my-skill`), the bot renames the issue to match instead of failing it.
   It posts one report comment and labels the issue **[validated]** or
   **[need-fix]**. Editing the issue re-runs the checks. Imports are pinned to
   the commit that was validated.
3. **Review**: a maintainer sets the status with a label, or with the matching
   comment:

   | Label | Comment | Does |
   | --- | --- | --- |
   | **[approved]** | `/approve` | publishes (step 4) |
   | **[need-fix]** | `/needs-fix <notes>` | asks for changes (put notes in a comment) |
   | **[rejected]** | `/reject <reason>` | rejects and closes |
   | **[revalidate]** or **[validated]** | `/revalidate` | re-runs the checks |

   The bot removes the label you added and runs the action, which sets the real
   status. So a refused action leaves the status as it was: approving before
   `validated`, or without write access. **[published]** and **[extracting]** are
   the bot's own and are removed if a person adds them. Anyone can comment
   `/revalidate`. An edit after validation resets the review.
4. **[approved] → [published]**: on approval, the bot re-checks that nothing
   changed since validation. It commits the skill to `.agents/skills/<owner>/<name>/`,
   records the author in `.agents/authors.json` and closes the issue.

`.agents/authors.json` maps each skill to its author. New skills credit the
submitter. Imports credit the repo's owner, verified when the submitter owns
the repo. A **[Verify]** issue proves ownership with a repo you own that holds
the same SKILL.md. The site builds author pages from this file.

## Commits and PRs

- Conventional-commit subjects: `feat:`, `fix:`, `docs:`, `chore:`,
  with a scope where it helps (`feat(skills):`, `feat(tooling):`).
- One feature per commit; the body explains the why, not the what.
- The PR template checklist is the review gate - CI enforces most of it.

## Reporting problems

Open an issue with the template that fits - a bug report for anything
wrong in a skill or script, a skill request for a new capability. Include
the agent you were using; skills behave slightly differently across
agents and that context shortcuts the diagnosis.
