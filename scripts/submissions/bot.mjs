#!/usr/bin/env node
/**
 * Skill submission bot. Runs from .github/workflows/submissions.yml on issue and
 * issue-comment events. No dependencies: Node 22 (fetch, crypto) + the repo's
 * POSIX validator.
 *
 * Issue types (by title prefix, matching the issue forms):
 *   [New]:    a SKILL.md pasted in the issue, or a skill-bundle (the whole folder,
 *             gzipped, binary files included) that the site sends when the plain text
 *             won't fit in a link
 *   [Import]: skill folders in the submitter's public repo, pinned to a commit
 *   [Verify]: claim authorship of a published skill
 *
 * Status labels:  submission → [extracting] → need-fix | validated → approved → published
 *                                                             ↘ need-fix | rejected
 * A submission is `need-fix` when the checks report any error or warning.
 * A [New] issue carrying a skill-bundle is labelled `extracting` while the bot unpacks it
 * into the issue (SKILL.md as plain text, other files in a hidden skill-files block),
 * then it's reviewed again like any other.
 * Commands (write access):  /approve   /reject <reason>   /needs-fix <notes>
 * Commands (anyone):        /revalidate
 * Labels (instead of the commands): `approved` → /approve, `need-fix` → /needs-fix,
 *   `rejected` → /reject, `revalidate` or `validated` → /revalidate. The bot removes the
 *   label that was added and runs the command, which sets the real status; `published`
 *   and `extracting` are the bot's own and are removed again if a person adds them.
 *
 * Environment: GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_EVENT_NAME, GITHUB_EVENT_PATH,
 * optional SITE_DEPLOY_HOOK (POSTed after a publish), DRY_RUN=1 (log writes instead),
 * optional BOT_LOGIN / BOT_EMAIL (the GitHub App the token belongs to; defaults to github-actions).
 */

import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, chmodSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";

/* ---------- config ---------- */

const REPO = process.env.GITHUB_REPOSITORY ?? "pphatdev/skills";
const TOKEN = process.env.GITHUB_TOKEN ?? "";
const DRY = process.env.DRY_RUN === "1";
// Who the token acts as: commits are authored as this account, and its own issue edits are skipped.
const BOT_LOGIN = process.env.BOT_LOGIN || "github-actions[bot]";
const BOT_EMAIL = process.env.BOT_EMAIL || "41898282+github-actions[bot]@users.noreply.github.com";
const ROOT = process.cwd();
const SKILLS_DIR = ".agents/skills";
const AUTHORS_FILE = ".agents/authors.json";
const API = "https://api.github.com";
const MARKER = "<!-- skills-bot:report -->";

const LIMITS = { files: 50, fileBytes: 200_000, totalBytes: 1_000_000, importSkills: 20 };
const SAFE_PATH = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
const NAME_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** A GitHub handle: the owner folder in `.agents/skills/<owner>/<skill>/`. */
const OWNER_RE = /^[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/;
/** Where a catalog skill lives, and its id: `<owner>/<skill>`. */
const skillId = s => `${s.owner}/${s.name}`;
const skillDir = (root, s) => join(root, SKILLS_DIR, s.owner, s.name);

const LABELS = {
    submission: ["5319e7", "A skill submission from the issue forms"],
    "type:new": ["c5def5", "Submission: a new skill"],
    "type:import": ["c5def5", "Submission: skills imported from the author's repo"],
    "type:verify": ["c5def5", "Submission: claim authorship of a published skill"],
    extracting: ["fbca04", "Unpacking a skill-bundle into the issue before the checks"],
    "need-fix": ["d93f0b", "The submission needs changes before review"],
    validated: ["0e8a16", "Passed the bot's checks, waiting for a maintainer"],
    approved: ["1d76db", "Approved by a maintainer, publishing"],
    rejected: ["b60205", "Not accepted"],
    published: ["6f42c1", "Published to the catalog"],
    revalidate: ["ededed", "Add to re-run the submission checks; the bot removes it again"],
};
const STATUS = ["extracting", "need-fix", "validated", "approved", "rejected", "published"];

/* ---------- GitHub API ---------- */

const log = (...a) => console.log("[bot]", ...a);

async function gh(method, path, body) {
    const url = path.startsWith("http") ? path : `${API}${path}`;
    const write = method !== "GET";
    if (write && DRY) {
        log("DRY", method, path, body ? JSON.stringify(body).slice(0, 300) : "");
        return {};
    }
    const res = await fetch(url, {
        method,
        headers: {
            Accept: "application/vnd.github+json",
            "X-GitHub-Api-Version": "2022-11-28",
            ...(TOKEN ? { Authorization: `Bearer ${TOKEN}` } : {}),
            ...(body ? { "Content-Type": "application/json" } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 204) return {};
    const text = await res.text();
    const data = text ? JSON.parse(text) : {};
    if (!res.ok) {
        const err = new Error(`${method} ${path} → ${res.status} ${data.message ?? ""}`);
        err.status = res.status;
        throw err;
    }
    return data;
}

const issuePath = n => `/repos/${REPO}/issues/${n}`;

async function ensureLabels() {
    const have = new Set((await gh("GET", `/repos/${REPO}/labels?per_page=100`)).map(l => l.name));
    for (const [name, [color, description]] of Object.entries(LABELS)) if (!have.has(name)) await gh("POST", `/repos/${REPO}/labels`, { name, color, description });
}

/** Replace the review status label, keeping `submission` and the type label. */
async function setStatus(issue, status) {
    const current = issue.labels.map(l => (typeof l === "string" ? l : l.name));
    for (const s of STATUS) if (s !== status && current.includes(s)) await gh("DELETE", `${issuePath(issue.number)}/labels/${encodeURIComponent(s)}`).catch(() => {});
    const add = [status, "submission", `type:${kindOf(issue.title) ?? "new"}`].filter(l => !current.includes(l));
    if (add.length) await gh("POST", `${issuePath(issue.number)}/labels`, { labels: add });
    issue.labels = [...current.filter(l => !STATUS.includes(l) || l === status), ...add];
}

const comment = (n, body) => gh("POST", `${issuePath(n)}/comments`, { body });

/** POST the site's deploy hook (SITE_DEPLOY_HOOK); true when the build was queued. */
async function triggerSiteBuild() {
    if (!process.env.SITE_DEPLOY_HOOK) return false;
    if (DRY) {
        log("would POST SITE_DEPLOY_HOOK");
        return true;
    }
    try {
        const res = await fetch(process.env.SITE_DEPLOY_HOOK, { method: "POST" });
        if (!res.ok) log(`SITE_DEPLOY_HOOK answered ${res.status}`);
        return res.ok;
    } catch (e) {
        log(`SITE_DEPLOY_HOOK failed: ${e.message ?? e}`);
        return false;
    }
}

/** The bot's single report comment on an issue, created or updated in place. */
/** Comments on an issue. In a dry run against a fixture issue there are none (or a test fingerprint). */
async function listComments(n) {
    if (DRY && process.env.DRY_FIXTURE) {
        const fp = process.env.DRY_FINGERPRINT;
        return fp ? [{ id: 1, user: { type: "Bot" }, body: `${MARKER}\n<!-- fingerprint:${fp} -->` }] : [];
    }
    return gh("GET", `${issuePath(n)}/comments?per_page=100`);
}

async function upsertReport(n, body) {
    const comments = await listComments(n);
    const mine = comments.find(c => c.body?.includes(MARKER) && c.user?.type === "Bot");
    if (mine) await gh("PATCH", `/repos/${REPO}/issues/comments/${mine.id}`, { body });
    else await comment(n, body);
}

async function reportFingerprint(n) {
    const comments = await listComments(n);
    const mine = comments.find(c => c.body?.includes(MARKER) && c.user?.type === "Bot");
    return mine?.body.match(/<!-- fingerprint:([a-f0-9]{64}) -->/)?.[1] ?? null;
}

async function canReview(login) {
    if (DRY && process.env.DRY_FIXTURE) return true;
    try {
        const { permission } = await gh("GET", `/repos/${REPO}/collaborators/${encodeURIComponent(login)}/permission`);
        return ["admin", "maintain", "write"].includes(permission);
    } catch {
        return false;
    }
}

/* ---------- parsing ---------- */

/** "[New]: x" → "new". */
function kindOf(title = "") {
    const m = title.match(/^\s*\[(new|import|verify)\]\s*:/i);
    return m ? m[1].toLowerCase() : null;
}

const titleValue = title => title.replace(/^\s*\[[^\]]+\]\s*:\s*/, "").trim();

/**
 * The `### Label` headings of an issue-form body that start a section: [offset, label]
 * for each one outside a fenced code block. A SKILL.md pasted into a field is fenced, and
 * its own `### ` headings must not split the field.
 */
export function formHeadings(text) {
    const out = [];
    let fence = null; // the opening fence's character and length while inside a block
    let at = 0;
    for (const line of text.split("\n")) {
        const f = line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
        if (fence) {
            if (f && f[1][0] === fence[0] && f[1].length >= fence.length && !f[2].trim()) fence = null;
        } else if (f && !(f[1][0] === "`" && f[2].includes("`"))) {
            fence = f[1];
        } else {
            const h = line.match(/^### +(.*)$/);
            if (h) out.push([at, h[1].trim()]);
        }
        at += line.length + 1;
    }
    return out;
}

/** Issue-form bodies are `### Label\n\nvalue` sections; "_No response_" means empty. */
export function parseForm(body = "") {
    const out = {};
    const text = body.replace(/\r\n/g, "\n");
    const heads = formHeadings(text);
    heads.forEach(([at, label], i) => {
        const end = i + 1 < heads.length ? heads[i + 1][0] : text.length;
        let value = text.slice(text.indexOf("\n", at) === -1 ? end : Math.min(end, text.indexOf("\n", at) + 1), end).trim();
        if (value === "_No response_") value = "";
        out[label.toLowerCase()] = value;
    });
    return out;
}

/** The content of the first fenced block, or the text itself. */
export function unfence(text = "") {
    const m = text.match(/^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1\s*$/m);
    return (m ? m[2] : text).replace(/\r\n/g, "\n").trim() + "\n";
}

/** "owner/repo", github.com links incl. /tree/<ref>/<path> and /blob/<ref>/<path>/SKILL.md. */
export function parseRepo(input = "") {
    const clean = input.trim().replace(/^https?:\/\//, "").replace(/^(www\.)?github\.com\//, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
    const [owner, repo, kind, ref, ...rest] = clean.split("/");
    if (!owner || !repo || !/^[\w.-]+$/.test(owner) || !/^[\w.-]+$/.test(repo)) return null;
    const out = { owner, repo: repo.replace(/\.git$/, "") };
    if ((kind === "tree" || kind === "blob") && ref) {
        out.ref = ref;
        const p = rest.join("/").replace(/\/?SKILL\.md$/i, "");
        if (p) out.path = p;
    }
    return out;
}

/** Minimal frontmatter read: name and whether there's a body after it. */
function frontmatter(md) {
    const m = md.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!m) return null;
    const name = m[1].match(/^name:\s*(.+)$/m)?.[1]?.trim().replace(/^(["'])(.*)\1$/, "$2") ?? "";
    return { name, body: m[2].trim() };
}

const sha256 = data => createHash("sha256").update(data).digest("hex");
const normalize = s => s.replace(/\r\n/g, "\n").trim();

/* ---------- building candidates ---------- */

/**
 * A candidate skill: its name, files (path relative to the skill folder → Buffer, plus
 * the executable bit) and, for imports, where it came from.
 */

/* ---------- skill-bundle ---------- */

/**
 * A skill folder packed into the [New] form's SKILL.md field by skills.pphat.me, for
 * skills too long for a prefilled link or with more files than SKILL.md:
 *
 *     skill-bundle/1 gzip+base64
 *     <base64 or base64url of gzip(JSON {"files":[{"path":"SKILL.md","text":"..."}, ...]})>
 *
 * Each file carries either `text` (UTF-8) or `base64` (its bytes, for binary files such
 * as images). Every path must pass SAFE_PATH, sizes stay within LIMITS (checked before
 * and while inflating, so a gzip bomb stops early), and a file starting with `#!` is
 * made executable.
 */
export const BUNDLE_HEADER = "skill-bundle/1 gzip+base64";

/** Bytes a text file can hold: valid UTF-8 with no NUL. Anything else travels as base64. */
export const isText = buf => !buf.includes(0) && Buffer.from(buf.toString("utf8")).equals(buf);

/**
 * gzip(JSON {"files":[{path,text|base64}]}) in base64 → files, or the reason it can't be read.
 * Shared by the bundle and the hidden skill-files block, with the same limits.
 */
function unpackFiles(b64, what) {
    if (!/^[A-Za-z0-9+/_-]+=*$/.test(b64)) return { error: `The ${what} isn't valid base64. Submit it again from skills.pphat.me/submit.` };
    let data;
    try {
        const json = gunzipSync(Buffer.from(b64, "base64"), { maxOutputLength: LIMITS.totalBytes * 2 }).toString("utf8");
        data = JSON.parse(json);
    } catch {
        return { error: `The ${what} couldn't be unpacked (it may have been cut off). Submit it again from skills.pphat.me/submit.` };
    }
    const list = Array.isArray(data?.files) ? data.files : null;
    if (!list?.length) return { error: `The ${what} has no files.` };
    if (list.length > LIMITS.files) return { error: `The ${what} has ${list.length} files; the limit is ${LIMITS.files}.` };
    const files = [];
    const seen = new Set();
    for (const f of list) {
        const hasText = typeof f?.text === "string";
        const hasBytes = typeof f?.base64 === "string";
        if (typeof f?.path !== "string" || hasText === hasBytes) return { error: `The ${what} has an entry without a path, or without exactly one of text and base64.` };
        if (hasBytes && !/^[A-Za-z0-9+/]*=*$/.test(f.base64)) return { error: `\`${f.path.slice(0, 120)}\` in the ${what} isn't valid base64.` };
        if (!SAFE_PATH.test(f.path) || f.path.split("/").some(seg => seg === "." || seg === "..")) return { error: `\`${f.path.slice(0, 120)}\` has characters that aren't allowed in a file path.` };
        if (seen.has(f.path)) return { error: `\`${f.path}\` appears twice in the ${what}.` };
        seen.add(f.path);
        const buf = hasText ? Buffer.from(f.text) : Buffer.from(f.base64, "base64");
        if (buf.length > LIMITS.fileBytes) return { error: `\`${f.path}\` is ${buf.length} bytes; files are limited to ${LIMITS.fileBytes}.` };
        files.push({ path: f.path, data: buf, exec: buf.subarray(0, 2).toString("latin1") === "#!" });
    }
    return { files };
}

/** null when the field isn't a bundle; otherwise the files, or the reason it can't be read. */
export function unbundle(field) {
    const text = field.replace(/\r\n/g, "\n").trim();
    if (!text.startsWith(BUNDLE_HEADER)) return null;
    const out = unpackFiles(text.slice(BUNDLE_HEADER.length).replace(/\s+/g, ""), "skill bundle");
    if (out.error) return out;
    if (!out.files.some(f => f.path === "SKILL.md")) return { error: "The skill bundle has no SKILL.md at its top level." };
    return out;
}

/* ---------- extracting a bundle into the issue ---------- */

/** Where an extracted bundle keeps the files besides SKILL.md: a hidden comment at the end of the body. Standard base64, so no "--" inside the comment. */
const FILES_RE = /<!-- skill-files\/1 gzip\+base64\n([A-Za-z0-9+/=\s]+?)\n-->/;

export const packFiles = files =>
    gzipSync(Buffer.from(JSON.stringify({ files: files.map(f => (isText(f.data) ? { path: f.path, text: f.data.toString("utf8") } : { path: f.path, base64: f.data.toString("base64") })) }))).toString("base64");

/** The files in an extracted issue's hidden block (never SKILL.md: that's the visible field), null when there's none. */
export function extraFiles(body = "") {
    const m = body.match(FILES_RE);
    if (!m) return null;
    const out = unpackFiles(m[1].replace(/\s+/g, ""), "skill-files block");
    if (out.error) return out;
    if (out.files.some(f => f.path === "SKILL.md")) return { error: "The skill-files block can't hold SKILL.md; it belongs in the SKILL.md field." };
    return out;
}

/** A code fence longer than any backtick run in the text, so the text can't close it. */
const fenceFor = text => "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(m => m[0].length + 1)));

/**
 * The issue body with the bundle unpacked: the SKILL.md section holds the SKILL.md as
 * plain text (so it can be read and edited in the issue), an `### Other files` section
 * lists the rest, and those files ride along in the hidden skill-files block. Every
 * other section is kept as it was. null when the result won't fit in an issue.
 */
export function extractedBody(body, files) {
    const text = body.replace(/\r\n/g, "\n");
    const heads = formHeadings(text);
    const i = heads.findIndex(([, label]) => label.toLowerCase() === "skill.md");
    if (i === -1) return null;
    const start = heads[i][0];
    // The section ends at the next heading, except an `### Other files` left by an earlier extraction.
    const next = heads.slice(i + 1).find(([, label]) => label.toLowerCase() !== "other files");
    const end = next ? next[0] - 1 : text.length;
    const md = files.find(f => f.path === "SKILL.md").data.toString("utf8").replace(/\n+$/, "");
    const others = files.filter(f => f.path !== "SKILL.md").sort((a, b) => a.path.localeCompare(b.path));
    const fence = fenceFor(md);
    const section = [`### SKILL.md`, "", `${fence}markdown`, md, fence];
    if (others.length) {
        section.push("", "### Other files", "", ...others.map(f => `- \`${f.path}\` · ${f.data.length} bytes${isText(f.data) ? "" : " · binary"}${f.exec ? " · executable" : ""}`), "", "_Unpacked from a skill-bundle by the bot. Edit the SKILL.md above to change it; to change these files, submit the skill again._");
    }
    let out = `${text.slice(0, start)}${section.join("\n")}\n${text.slice(end)}`.replace(FILES_RE, "").trimEnd();
    if (others.length) out += `\n\n<!-- skill-files/1 gzip+base64\n${packFiles(others)}\n-->`;
    return out.length <= 65_000 ? out : null;
}

async function fromNew(issue) {
    const form = parseForm(issue.body);
    const errors = [];
    const name = (form["skill name"] ?? "").trim();
    const field = unfence(form["skill.md"] ?? "");
    const bundle = unbundle(field);
    if (bundle?.error) return { errors: [bundle.error], skills: [] };
    const extra = bundle ? null : extraFiles(issue.body);
    if (extra?.error) return { errors: [extra.error], skills: [] };
    const files = bundle ? bundle.files : [{ path: "SKILL.md", data: Buffer.from(field), exec: false }, ...(extra?.files ?? [])];
    const md = files.find(f => f.path === "SKILL.md").data.toString("utf8");
    const fm = frontmatter(md);
    if (!fm) errors.push("The SKILL.md has no frontmatter. It must start with a `---` block holding `name` and `description`.");
    else {
        if (fm.name !== name) errors.push(`The **Skill name** field (\`${name || "empty"}\`) must equal \`name\` in the frontmatter (\`${fm.name || "missing"}\`).`);
        if (!fm.body) errors.push("The SKILL.md has no instructions after the frontmatter.");
    }
    if (titleValue(issue.title) !== name) errors.push(`Set the issue title to \`[New]: ${name || "<skill-name>"}\`.`);
    // a new skill is published under the submitter's handle
    return { errors, skills: [{ owner: issue.user.login, name, files, source: null, bundled: bundle ? "bundle" : extra ? "extracted" : null }] };
}

async function resolveRef(owner, repo, ref) {
    const info = await gh("GET", `/repos/${owner}/${repo}`);
    const r = ref || info.default_branch;
    const commit = await gh("GET", `/repos/${owner}/${repo}/commits/${encodeURIComponent(r)}`);
    // the owner's handle as GitHub spells it, whatever case the form used
    return { ref: r, sha: commit.sha, owner: info.owner?.login ?? owner };
}

async function fromImport(issue) {
    const form = parseForm(issue.body);
    const errors = [];
    const src = parseRepo(form["repository"] ?? "");
    if (!src) return { errors: ["**Repository** must be `owner/repo` or a github.com link."], skills: [] };
    const fullName = `${src.owner}/${src.repo}`;
    if (titleValue(issue.title).toLowerCase() !== fullName.toLowerCase()) errors.push(`Set the issue title to \`[Import]: ${fullName}\`.`);

    let pinned;
    try {
        pinned = await resolveRef(src.owner, src.repo, (form["branch, tag or commit"] ?? "").trim() || src.ref);
    } catch (e) {
        return { errors: [e.status === 404 ? `Couldn't read \`${fullName}\`${src.ref ? ` at \`${src.ref}\`` : ""}. Is it public, and does the branch exist?` : `GitHub error reading the repo: ${e.message}`], skills: [] };
    }
    const tree = await gh("GET", `/repos/${src.owner}/${src.repo}/git/trees/${pinned.sha}?recursive=1`);
    if (tree.truncated) errors.push("The repo is too large to list in one go; name the skill folders explicitly.");
    const entries = tree.tree;

    const wanted = (form["skill folders"] ?? "")
        .split("\n")
        .map(l => l.trim().replace(/^[-*]\s+/, "").replace(/\/?SKILL\.md$/i, "").replace(/^\.?\//, "").replace(/\/+$/, ""))
        .filter(Boolean);
    if (!wanted.length && src.path) wanted.push(src.path);
    const dirs = wanted.length
        ? wanted
        : entries.filter(e => e.type === "blob" && /(^|\/)SKILL\.md$/.test(e.path) && !e.path.includes("node_modules/")).map(e => e.path.replace(/\/?SKILL\.md$/, ""));
    if (!dirs.length) errors.push(`No SKILL.md found in \`${fullName}\` at \`${pinned.ref}\`.`);
    if (dirs.length > LIMITS.importSkills) errors.push(`That's ${dirs.length} skills; import at most ${LIMITS.importSkills} per issue.`);

    const skills = [];
    for (const dir of dirs.slice(0, LIMITS.importSkills)) {
        const prefix = dir ? `${dir}/` : "";
        const inDir = entries.filter(e => (dir ? e.path.startsWith(prefix) : !e.path.includes("/")) && e.type !== "tree");
        if (!inDir.some(e => e.path === `${prefix}SKILL.md`)) {
            errors.push(`\`${dir || "/"}\` has no SKILL.md.`);
            continue;
        }
        const files = [];
        for (const e of inDir) {
            const rel = e.path.slice(prefix.length);
            if (e.type === "commit") errors.push(`\`${e.path}\` is a submodule; skills can't include submodules.`);
            else if (e.mode === "120000") errors.push(`\`${e.path}\` is a symlink; skills can't include symlinks.`);
            else if (!SAFE_PATH.test(rel)) errors.push(`\`${e.path}\` has characters that aren't allowed in a file path.`);
            else if (e.size > LIMITS.fileBytes) errors.push(`\`${e.path}\` is ${e.size} bytes; files are limited to ${LIMITS.fileBytes}.`);
            else {
                const blob = await gh("GET", `/repos/${src.owner}/${src.repo}/git/blobs/${e.sha}`);
                files.push({ path: rel, data: Buffer.from(blob.content, "base64"), exec: e.mode === "100755" });
            }
        }
        const md = files.find(f => f.path === "SKILL.md")?.data.toString("utf8") ?? "";
        const fm = frontmatter(normalize(md) + "\n");
        if (!fm?.name) errors.push(`\`${prefix}SKILL.md\` has no \`name\` in its frontmatter.`);
        else if (!fm.body) errors.push(`\`${prefix}SKILL.md\` has no instructions after the frontmatter.`);
        // an import is published under the repo owner's handle
        skills.push({ owner: pinned.owner, name: fm?.name ?? dir.split("/").pop(), files, source: { repo: fullName, ref: pinned.ref, sha: pinned.sha, path: dir } });
    }
    return { errors, skills, pinned };
}

/** Common checks on candidates, then the repo's own validator over repo + candidates. */
function checkCandidates(skills, errors) {
    const seen = new Set();
    for (const s of skills) {
        if (!OWNER_RE.test(s.owner)) errors.push(`\`${s.owner}\` isn't a GitHub handle the catalog can file skills under.`);
        if (!NAME_RE.test(s.name)) errors.push(`\`${s.name}\`: names are lowercase letters, digits and single hyphens.`);
        if (seen.has(skillId(s))) errors.push(`\`${skillId(s)}\` appears twice in this submission.`);
        seen.add(skillId(s));
        if (existsSync(skillDir(ROOT, s))) errors.push(`\`${skillId(s)}\` already exists in the catalog. Pick another name, or open a pull request to update the existing skill.`);
        if (s.files.length > LIMITS.files) errors.push(`\`${s.name}\` has ${s.files.length} files; the limit is ${LIMITS.files}.`);
        const total = s.files.reduce((n, f) => n + f.data.length, 0);
        if (total > LIMITS.totalBytes) errors.push(`\`${s.name}\` is ${total} bytes; the limit is ${LIMITS.totalBytes}.`);
    }
    // Only an unsafe name stops the validator (it becomes a folder path); otherwise it
    // runs too, so the report lists every problem at once.
    if (skills.some(s => !OWNER_RE.test(s.owner) || !NAME_RE.test(s.name) || existsSync(skillDir(ROOT, s)))) return { errors, warnings: [] };

    // The validator runs over a copy of .agents with the candidates added, so it also
    // catches clashes with every existing skill and agent.
    const tmp = mkdtempSync(join(tmpdir(), "skills-"));
    try {
        cpSync(join(ROOT, ".agents"), join(tmp, ".agents"), { recursive: true });
        for (const s of skills) writeSkill(skillDir(tmp, s), s.files);
        let out = "";
        try {
            out = execFileSync("sh", [join(ROOT, "scripts/validate-skills.sh"), join(tmp, ".agents")], { encoding: "utf8" });
        } catch (e) {
            out = String(e.stdout ?? "");
        }
        const strip = l => l.replace(`${tmp}/`, "").replace(/^(ERROR|WARN)\s+/, "");
        const lines = out.split("\n");
        return {
            errors: [...new Set([...errors, ...lines.filter(l => l.startsWith("ERROR")).map(strip)])],
            // The validator checks the whole catalog; only the submission's own warnings count.
            warnings: lines.filter(l => l.startsWith("WARN") && skills.some(s => l.includes(`/${SKILLS_DIR}/${s.owner}/${s.name}/`))).map(strip),
        };
    } finally {
        rmSync(tmp, { recursive: true, force: true });
    }
}

function writeSkill(dir, files) {
    for (const f of files) {
        const p = join(dir, f.path);
        mkdirSync(dirname(p), { recursive: true });
        writeFileSync(p, f.data);
        if (f.exec) chmodSync(p, 0o755);
    }
}

/** What exactly was validated: approving checks this hasn't changed. */
function fingerprint(kind, skills, extra = "") {
    const h = createHash("sha256").update(`${kind}\n${extra}\n`);
    for (const s of [...skills].sort((a, b) => skillId(a).localeCompare(skillId(b)))) {
        h.update(`skill:${skillId(s)}\n${s.source ? `${s.source.repo}@${s.source.sha}:${s.source.path}\n` : ""}`);
        for (const f of [...s.files].sort((a, b) => a.path.localeCompare(b.path))) h.update(`${f.path}:${f.exec ? 1 : 0}:${sha256(f.data)}\n`);
    }
    return h.digest("hex");
}

/* ---------- verify (claim authorship) ---------- */

function readAuthors() {
    const p = join(ROOT, AUTHORS_FILE);
    return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")) : {};
}

async function ownsRepo(login, owner) {
    if (owner.toLowerCase() === login.toLowerCase()) return true;
    const o = await gh("GET", `/users/${encodeURIComponent(owner)}`).catch(() => null);
    if (o?.type !== "Organization") return false;
    return gh("GET", `/orgs/${encodeURIComponent(owner)}/public_members/${encodeURIComponent(login)}`).then(
        () => true,
        () => false
    );
}

/**
 * A [Verify] form's skill as `owner/skill`: given that way it must exist; a bare name is
 * accepted when exactly one owner has it. null when it names no published skill.
 */
function resolveSkillId(asked) {
    const [a, b, ...rest] = asked.split("/");
    if (rest.length) return null;
    if (b !== undefined) return OWNER_RE.test(a) && NAME_RE.test(b) && existsSync(join(ROOT, SKILLS_DIR, a, b, "SKILL.md")) ? `${a}/${b}` : null;
    if (!NAME_RE.test(a)) return null;
    const root = join(ROOT, SKILLS_DIR);
    const owners = readdirSync(root).filter(o => OWNER_RE.test(o) && existsSync(join(root, o, a, "SKILL.md")));
    return owners.length === 1 ? `${owners[0]}/${a}` : null;
}

async function checkVerify(issue) {
    const form = parseForm(issue.body);
    const errors = [];
    const asked = (form["skill name"] ?? "").trim();
    const login = issue.user.login;
    const name = resolveSkillId(asked);
    const published = name && join(ROOT, SKILLS_DIR, ...name.split("/"), "SKILL.md");
    if (!name || !existsSync(published)) return { errors: [`\`${asked || "empty"}\` isn't a published skill. Use \`owner/skill\` as shown in the catalog.`], claim: null };
    if (titleValue(issue.title) !== name) errors.push(`Set the issue title to \`[Verify]: ${name}\`.`);
    const leaf = name.split("/")[1];
    const current = readAuthors()[name];
    if (current?.author?.toLowerCase() === login.toLowerCase() && current.verified) errors.push(`@${login} is already the verified author of \`${name}\`.`);

    const src = parseRepo(form["proof repository"] ?? "");
    if (!src) return { errors: [...errors, "**Proof repository** must be `owner/repo` or a github.com link."], claim: null };
    if (!(await ownsRepo(login, src.owner))) errors.push(`\`${src.owner}/${src.repo}\` isn't owned by @${login} (or by an org you're a public member of).`);

    let match = null;
    try {
        const pinned = await resolveRef(src.owner, src.repo, src.ref);
        const tree = await gh("GET", `/repos/${src.owner}/${src.repo}/git/trees/${pinned.sha}?recursive=1`);
        const candidates = tree.tree.filter(e => e.type === "blob" && (src.path ? e.path === `${src.path}/SKILL.md` : e.path === `${leaf}/SKILL.md` || e.path.endsWith(`/${leaf}/SKILL.md`)));
        const want = normalize(readFileSync(published, "utf8"));
        for (const c of candidates) {
            const blob = await gh("GET", `/repos/${src.owner}/${src.repo}/git/blobs/${c.sha}`);
            if (normalize(Buffer.from(blob.content, "base64").toString("utf8")) === want) {
                match = { repo: `${src.owner}/${src.repo}`, ref: pinned.ref, sha: pinned.sha, path: c.path.replace(/\/?SKILL\.md$/, "") };
                break;
            }
        }
        if (!candidates.length) errors.push(`No \`${leaf}/SKILL.md\` found in \`${src.owner}/${src.repo}\`.`);
        else if (!match) errors.push(`The SKILL.md in \`${src.owner}/${src.repo}\` doesn't match the published \`${name}\` (compared ignoring line endings and surrounding whitespace).`);
    } catch (e) {
        errors.push(e.status === 404 ? `Couldn't read \`${src.owner}/${src.repo}\`. Is it public?` : `GitHub error reading the proof repo: ${e.message}`);
    }
    return { errors, claim: match ? { name, login, source: match } : null };
}

/* ---------- validate + report ---------- */

async function evaluate(issue) {
    const kind = kindOf(issue.title);
    if (kind === "verify") {
        const { errors, claim } = await checkVerify(issue);
        const fp = claim ? sha256(`verify\n${claim.name}\n${claim.login}\n${claim.source.repo}@${claim.source.sha}`) : null;
        return { kind, errors, warnings: [], skills: [], claim, fp };
    }
    const built = kind === "import" ? await fromImport(issue) : await fromNew(issue);
    const { errors, warnings } = checkCandidates(built.skills, built.errors);
    return { kind, errors, warnings, skills: built.skills, pinned: built.pinned, fp: fingerprint(kind, built.skills) };
}

/** Warnings block review too: a submission passes only with no errors and no warnings. */
const needsFix = r => r.errors.length > 0 || r.warnings.length > 0;

function renderReport(issue, r, note = "") {
    const ok = !needsFix(r);
    const lines = [MARKER, `<!-- fingerprint:${r.fp ?? ""} -->`, `### ${ok ? "✅ Validated" : "🛠️ Needs fixes"}`, ""];
    if (note) lines.push(`> ${note}`, "");
    if (r.kind === "verify") {
        if (r.claim) lines.push(`Claim: @${r.claim.login} wrote \`${r.claim.name}\`, proven by \`${r.claim.source.repo}@${r.claim.source.sha.slice(0, 7)}\` (\`${r.claim.source.path || "/"}\`).`, "");
    } else if (r.skills.length) {
        lines.push("| skill | files | source |", "| --- | --- | --- |");
        for (const s of r.skills) lines.push(`| \`${skillId(s)}\` | ${s.files.length} | ${s.source ? `\`${s.source.repo}@${s.source.sha.slice(0, 7)}\` \`${s.source.path || "/"}\`` : s.bundled ? `this issue (${s.bundled})` : "this issue"} |`);
        lines.push("");
        // Bundled or extracted files aren't readable in the issue body, so show reviewers what's inside.
        for (const s of r.skills.filter(x => x.bundled)) lines.push(...bundleContents(s), "");
    }
    if (r.errors.length) lines.push("**Fix these, then edit the issue (the checks re-run on every edit):**", "", ...r.errors.map(e => `- ${e}`), "");
    if (r.warnings.length) lines.push(`**Warnings${r.errors.length ? "" : " (fix these, then edit the issue; the checks re-run on every edit)"}:**`, "", ...r.warnings.map(w => `- ${w}`), "");
    if (ok) {
        lines.push("A maintainer will review it next. Maintainers: add the `approved`, `need-fix` or `rejected` label, or comment `/approve`, `/needs-fix <notes>` or `/reject <reason>`.");
        if (r.kind === "import") lines.push("", `Pinned to \`${r.pinned.sha.slice(0, 7)}\`: later pushes to the repo won't change what gets published. To pick up new commits, comment \`/revalidate\`.`);
    }
    return lines.join("\n");
}

/** Each bundled file, collapsed, so reviewers can read it. Capped to keep the comment under GitHub's 65,536 characters. */
const SHOW_BYTES = 45_000;
function bundleContents(skill) {
    const out = [`**Files in the \`${skillId(skill)}\` bundle:**`, ""];
    let budget = SHOW_BYTES;
    for (const f of [...skill.files].sort((a, b) => (a.path === "SKILL.md" ? -1 : b.path === "SKILL.md" ? 1 : a.path.localeCompare(b.path)))) {
        const size = ` · ${f.data.length} bytes${f.exec ? " · executable" : ""}`;
        if (!isText(f.data)) {
            out.push(`- \`${f.path}\`${size} · binary (not shown; check it in the published commit)`);
            continue;
        }
        const text = f.data.toString("utf8");
        if (text.length > budget) {
            out.push(`- \`${f.path}\`${size} (too long to show here; read it in the published commit)`);
            continue;
        }
        budget -= text.length;
        const fence = "`".repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(m => m[0].length + 1)));
        // Markdown isn't rendered inside <summary>; paths are SAFE_PATH, so they need no escaping.
        out.push(`<details><summary><code>${f.path}</code>${size}</summary>`, "", fence, text.replace(/\n$/, ""), fence, "", "</details>", "");
    }
    return out;
}

/**
 * The title the form would have written, from the issue's own fields, when it differs
 * from the current one only in its value: `[New]: <name>`, `[Import]: <owner/repo>`,
 * `[Verify]: <name>`. null when it already matches or the field itself is unusable
 * (those errors stay in the report).
 */
export function expectedTitle(issue) {
    const kind = kindOf(issue.title);
    const form = parseForm(issue.body ?? "");
    let value = null;
    if (kind === "new") {
        const name = (form["skill name"] ?? "").trim();
        if (NAME_RE.test(name) && titleValue(issue.title) !== name) value = name;
    } else if (kind === "verify") {
        const id = resolveSkillId((form["skill name"] ?? "").trim());
        if (id && titleValue(issue.title) !== id) value = id;
    } else if (kind === "import") {
        const src = parseRepo(form["repository"] ?? "");
        const full = src && `${src.owner}/${src.repo}`;
        if (full && titleValue(issue.title).toLowerCase() !== full.toLowerCase()) value = full;
    }
    return value && `[${kind[0].toUpperCase()}${kind.slice(1)}]: ${value}`;
}

/** Rename the issue to match its fields instead of asking the submitter to. Returns a note for the report. */
async function fixTitle(issue) {
    const title = expectedTitle(issue);
    if (!title) return "";
    const was = issue.title;
    await gh("PATCH", issuePath(issue.number), { title });
    issue.title = title;
    return `The title was \`${was.slice(0, 120)}\`; the bot renamed it to \`${title}\` to match the form.`;
}

/**
 * A [New] issue whose SKILL.md field is a skill-bundle: label it `extracting`, unpack it
 * into the issue body (extractedBody) and carry on, so the review that follows reads the
 * plain SKILL.md. Edits by the bot's token don't start another run. Returns a note.
 */
async function extractBundle(issue) {
    if (kindOf(issue.title) !== "new") return "";
    const bundle = unbundle(unfence(parseForm(issue.body ?? "")["skill.md"] ?? ""));
    if (!bundle || bundle.error) return ""; // not a bundle, or the review reports why it can't be read
    await setStatus(issue, "extracting");
    await upsertReport(issue.number, `${MARKER}\n<!-- fingerprint: -->\n### ⏳ Extracting\n\nUnpacking the skill-bundle (${bundle.files.length} file${bundle.files.length === 1 ? "" : "s"}) into this issue, then reviewing it again…`);
    const body = extractedBody(issue.body, bundle.files);
    if (!body) return "The skill-bundle is too big to unpack into the issue, so it stays packed; the files below come from it.";
    await gh("PATCH", issuePath(issue.number), { body });
    issue.body = body;
    log(`#${issue.number} extracted ${bundle.files.length} file(s)`);
    return `Extracted ${bundle.files.length} file${bundle.files.length === 1 ? "" : "s"} from the skill-bundle into this issue and reviewed it again.`;
}

async function validateAndReport(issue, note) {
    const notes = [note, await fixTitle(issue), await extractBundle(issue)].filter(Boolean);
    note = notes.join(" ");
    const r = await evaluate(issue);
    const report = renderReport(issue, r, note);
    if (process.env.DRY_REPORT) writeFileSync(process.env.DRY_REPORT, report);
    await upsertReport(issue.number, report);
    await setStatus(issue, needsFix(r) ? "need-fix" : "validated");
    log(`#${issue.number} ${r.kind}: ${needsFix(r) ? `need-fix (${r.errors.length} errors, ${r.warnings.length} warnings)` : "validated"}`);
    return r;
}

/* ---------- publish ---------- */

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();

/** Commit as the submitter (so they, not the bot, show among the repo's contributors), committed by the bot. */
function commitAndPush(message, paths, author) {
    if (DRY) {
        log("DRY git commit", JSON.stringify(message.split("\n")[0]), paths.join(" "));
        return "dry-run";
    }
    git("config", "user.name", BOT_LOGIN);
    git("config", "user.email", BOT_EMAIL);
    git("add", "--", ...paths);
    git("commit", "--author", author, "-m", message);
    for (let i = 0; i < 3; i++) {
        try {
            git("push", "origin", "HEAD");
            return git("rev-parse", "HEAD");
        } catch {
            git("pull", "--rebase", "origin", git("rev-parse", "--abbrev-ref", "HEAD"));
        }
    }
    throw new Error("push failed three times");
}

function writeAuthors(update) {
    const authors = readAuthors();
    update(authors);
    const sorted = Object.fromEntries(Object.keys(authors).sort().map(k => [k, authors[k]]));
    writeFileSync(join(ROOT, AUTHORS_FILE), `${JSON.stringify(sorted, null, 4)}\n`);
}

async function publish(issue, r, approver) {
    const login = issue.user.login;
    const userId = issue.user.id;
    const author = `${login} <${userId}+${login}@users.noreply.github.com>`;
    const now = new Date().toISOString();

    if (r.kind === "verify") {
        writeAuthors(a => {
            a[r.claim.name] = { ...(a[r.claim.name] ?? {}), author: login, verified: true, proof: r.claim.source, verifiedIn: issue.number, verifiedAt: now };
        });
        const sha = commitAndPush(`chore(authors): credit @${login} for ${r.claim.name} (#${issue.number})\n\nApproved by @${approver}.`, [AUTHORS_FILE], author);
        return { sha, names: [r.claim.name] };
    }

    for (const s of r.skills) writeSkill(skillDir(ROOT, s), s.files);
    const owners = {};
    for (const s of r.skills) {
        // New skills belong to the submitter. Imports belong to the repo's owner; verified
        // when the submitter owns the repo (or is a public member of its org).
        owners[skillId(s)] = { author: s.owner, verified: s.source ? await ownsRepo(login, s.owner) : true };
    }
    writeAuthors(a => {
        for (const s of r.skills)
            a[skillId(s)] = { ...owners[skillId(s)], submittedBy: login, issue: issue.number, type: r.kind, ...(s.source ? { source: s.source } : {}), publishedAt: now };
    });

    // The live tree must still validate (another submission may have landed meanwhile).
    try {
        execFileSync("sh", [join(ROOT, "scripts/validate-skills.sh")], { cwd: ROOT, encoding: "utf8" });
    } catch (e) {
        throw new Error(`validation failed on the live tree:\n${String(e.stdout ?? "").slice(-1500)}`);
    }
    const names = r.skills.map(skillId);
    const subject = names.length === 1 ? `feat(skills): add ${names[0]} (#${issue.number})` : `feat(skills): import ${names.length} skills from ${r.skills[0].source.repo} (#${issue.number})`;
    const body = [
        r.kind === "import" ? `Imported from ${r.skills[0].source.repo}@${r.skills[0].source.sha}.` : `Submitted in #${issue.number}.`,
        names.length > 1 ? `Skills: ${names.join(", ")}.` : "",
        `Approved by @${approver}.`,
    ].filter(Boolean);
    const sha = commitAndPush(`${subject}\n\n${body.join("\n")}`, [...names.map(n => `${SKILLS_DIR}/${n}`), AUTHORS_FILE], author);
    return { sha, names };
}

/* ---------- commands ---------- */

export function parseCommand(body = "") {
    const m = body.trim().match(/^\/(approve|reject|needs-fix|need-fix|revalidate)\b[ \t]*([\s\S]*)$/i);
    if (!m) return null;
    const cmd = m[1].toLowerCase() === "need-fix" ? "needs-fix" : m[1].toLowerCase();
    return { cmd, arg: m[2].trim() };
}

async function onCommand(issue, commentBody, actor) {
    const c = parseCommand(commentBody);
    if (!c) return;
    return act(issue, c.cmd, c.arg, actor, `/${c.cmd}`);
}

/**
 * Status labels a maintainer can add instead of commenting a command. The bot first
 * removes the label that was added, then runs the command, which sets the real status
 * itself; so a refused action (not validated yet, no write access) leaves the status
 * as it was. Labels the bot alone sets are removed again.
 */
export const LABEL_ACTIONS = { approved: "approve", "need-fix": "needs-fix", rejected: "reject", revalidate: "revalidate", validated: "revalidate" };
const BOT_ONLY = ["published", "extracting"];

async function onLabel(issue, label, actor) {
    const cmd = LABEL_ACTIONS[label];
    if (!cmd && !BOT_ONLY.includes(label)) return; // any other label, incl. the ones a form adds when the issue opens
    await gh("DELETE", `${issuePath(issue.number)}/labels/${encodeURIComponent(label)}`).catch(() => {});
    issue.labels = issue.labels.filter(l => (typeof l === "string" ? l : l.name) !== label);
    if (!cmd) return comment(issue.number, `@${actor} \`${label}\` is set by the bot only, so it was removed. Use \`approved\`, \`need-fix\`, \`rejected\` or \`revalidate\`.`);
    if (issue.state !== "open" && cmd === "revalidate") return log(`#${issue.number} closed: ${label} label ignored`);
    return act(issue, cmd, "", actor, `the \`${label}\` label`);
}

/** Run a maintainer action, from a comment command or a status label (`via` says which, for messages). */
async function act(issue, cmd, arg, actor, via) {
    const n = issue.number;
    const labels = issue.labels.map(l => (typeof l === "string" ? l : l.name));
    const c = { cmd, arg };

    if (c.cmd === "revalidate") return validateAndReport(issue, via.startsWith("/") ? `Re-checked on request by @${actor}.` : `Re-checked: @${actor} added ${via}.`);

    if (!(await canReview(actor))) return comment(n, `@${actor} only maintainers with write access can use ${via.startsWith("/") ? `\`${via}\`` : via}.`);
    if (issue.state !== "open") return comment(n, `This submission is closed; reopen it first.`);

    if (c.cmd === "reject") {
        await setStatus(issue, "rejected");
        await comment(n, `Rejected by @${actor}${via.startsWith("/") ? "" : ` (${via})`}.${c.arg ? `\n\n> ${c.arg.replace(/\n/g, "\n> ")}` : ""}`);
        return gh("PATCH", issuePath(n), { state: "closed", state_reason: "not_planned" });
    }
    if (c.cmd === "needs-fix") {
        await setStatus(issue, "need-fix");
        return comment(n, `@${issue.user.login} changes requested by @${actor}${c.arg ? `:\n\n> ${c.arg.replace(/\n/g, "\n> ")}` : via.startsWith("/") ? "." : ` (${via}); see the review comments for what to change.`}\n\nEdit the issue to apply them; the checks re-run and it goes back for review.`);
    }

    // /approve
    if (!labels.includes("validated")) return comment(n, `@${actor} this submission isn't \`validated\` yet, so it can't be approved. Wait for the checks to pass (or add the \`revalidate\` label).`);
    const validated = await reportFingerprint(n);
    const r = await evaluate(issue);
    if (needsFix(r)) {
        await upsertReport(n, renderReport(issue, r, `Approval by @${actor} stopped: the submission no longer passes.`));
        return setStatus(issue, "need-fix");
    }
    if (!validated || validated !== r.fp) {
        await upsertReport(n, renderReport(issue, r, "The submission changed after it was validated; re-checked."));
        return comment(n, `@${actor} the content changed since the last validation (an edit, or a new upstream commit was picked up). It's been re-checked: review the report above and approve again (the \`approved\` label or \`/approve\`).`);
    }
    await setStatus(issue, "approved");
    try {
        const { sha, names } = await publish(issue, r, actor);
        await setStatus(issue, "published");
        const site = "https://skills.pphat.me";
        const list = names.map(x => (r.kind === "verify" ? `- \`${x}\`: ${site}/skills/${x}` : `- \`${x}\`: ${site}/skills/${x} · install with \`npx pphat add skill ${REPO} --skill ${x}\``)).join("\n");
        // Rebuild the site first, so the comment can say honestly when the page goes live.
        const rebuilding = await triggerSiteBuild();
        const when = rebuilding
            ? "⏳ The site is rebuilding now: give it a few minutes before opening the link (a 404 until then just means the build isn't done)."
            : "⏳ The page appears on the site after its next build; until then the link shows a 404.";
        const cli = r.kind === "verify" ? "" : "\n\nFirst time? Install the CLI once with `npm install -g @pphatdev/registry@latest` (there's no npm package named `pphat`, so `npx pphat` needs it).";
        await comment(
            n,
            `🚀 ${r.kind === "verify" ? `@${issue.user.login} is now credited as the author` : "Published"} in ${sha === "dry-run" ? "(dry run)" : sha.slice(0, 7)}. Approved by @${actor}.\n\n${list}\n\n${when}${cli}`
        );
        return gh("PATCH", issuePath(n), { state: "closed", state_reason: "completed" });
    } catch (e) {
        log(e.stack ?? e);
        return comment(n, `⚠️ Publishing failed after approval; the submission stays \`approved\`. A maintainer can fix the cause and approve again (the \`approved\` label or \`/approve\`).\n\n\`\`\`\n${String(e.message).slice(0, 1500)}\n\`\`\``);
    }
}

/* ---------- entry ---------- */

async function main() {
    const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"));
    const name = process.env.GITHUB_EVENT_NAME;
    const issue = event.issue;
    if (!issue || issue.pull_request) return;
    const kind = kindOf(issue.title);
    const labels = issue.labels.map(l => l.name);
    if (!kind && !labels.includes("submission")) return log("not a submission");
    if (!kind) {
        await upsertReport(issue.number, `${MARKER}\n<!-- fingerprint: -->\n### 🛠️ Needs fixes\n\nStart the title with \`[New]:\`, \`[Import]:\` or \`[Verify]:\` (the issue forms do this for you).`);
        return setStatus(issue, "need-fix");
    }
    await ensureLabels();

    if (name === "issues" && event.action === "labeled") {
        // Labels the bot sets itself (with GITHUB_TOKEN) don't start a run, so this is a person.
        if (event.sender?.type === "Bot") return;
        return onLabel(issue, event.label?.name ?? "", event.sender?.login ?? "a maintainer");
    }
    if (name === "issues") {
        // An App token's own edits (title fix, bundle extraction) start a run, unlike GITHUB_TOKEN's.
        if (event.sender?.login === BOT_LOGIN) return log("own edit");
        if (issue.state !== "open") return;
        if (event.action === "edited" && !event.changes?.body && !event.changes?.title) return;
        const wasApproved = labels.includes("approved") || labels.includes("validated");
        return validateAndReport(issue, event.action === "edited" && wasApproved ? "The issue was edited, so it was re-checked and needs review again." : "");
    }
    if (name === "issue_comment" && event.action === "created") {
        if (event.comment.user.type === "Bot") return;
        return onCommand(issue, event.comment.body, event.comment.user.login);
    }
}

if (import.meta.url === `file://${process.argv[1]}`) {
    main().catch(e => {
        console.error(e);
        process.exit(1);
    });
}
