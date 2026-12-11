---
name: tailwind-suggest-canonical-classes
description: >-
  Enforces and suggests canonical Tailwind CSS utility classes instead of
  arbitrary values, redundant CSS properties, or legacy syntax (mirroring
  tailwindCSS.lint.suggestCanonicalClasses). Use when writing, refactoring, or
  reviewing Tailwind CSS classes in JSX/TSX components or styles.
user-invocable: true
---

# Skill: Tailwind CSS Canonical Classes (`suggestCanonicalClasses`)

Category: General

This skill defines the rules, patterns, and conversion guidelines for writing **canonical Tailwind CSS** utilities across `admin.pphat.me`.

It mirrors the behavior of the official Tailwind CSS IntelliSense linter rule `tailwindCSS.lint.suggestCanonicalClasses`, ensuring that all agent-written and refactored code favors design-token-backed utilities, concise shorthands, and modern Tailwind CSS v4 syntax over verbose or arbitrary definitions.

---

## 1. Core Principles

1. **Design Tokens First:** If a spacing, sizing, color, or border value matches a Tailwind scale token, the canonical utility MUST be used instead of an arbitrary value (e.g., `mt-4` over `mt-[16px]`).
2. **Compound Shorthands:** Prefer unified dimensional and directional shorthand classes (e.g., `size-4` over `w-4 h-4`, `inset-x-0` over `left-0 right-0`).
3. **Utilities Over Declarations:** Never write arbitrary CSS declarations like `[display:flex]` or `[position:relative]` when first-class Tailwind utilities exist.
4. **Tailwind v4 Idioms:** Leverage modern Tailwind v4 syntax (such as `*:` child variants) and design tokens defined in [globals.css](file:///d:/Project/Sophat/labs/home-made/admin.pphat.me/src/shared/styles/globals.css).
5. **Legitimate Arbitrary Values:** Arbitrary brackets `[...]` are reserved exclusively for non-scale, one-off dimensions (e.g. `max-w-[432px]`), viewport calculations (e.g. `max-h-[calc(100svh-3rem)]`), or custom grid tracks (`grid-cols-[240px_1fr]`).

---

## 2. Canonical Conversion Rules

### 2.1 Spacing & Sizing Scale

Convert arbitrary values matching the standard 4px (0.25rem) spacing scale to canonical utilities:

| Non-Canonical / Arbitrary | Canonical Equivalent | Notes / Meaning |
| :--- | :--- | :--- |
| `p-[0px]`, `m-[0]`, `gap-[0px]` | `p-0`, `m-0`, `gap-0` | 0px |
| `p-[1px]`, `m-[1px]`, `border-[1px]` | `p-px`, `m-px`, `border` | 1px border / offset |
| `p-[2px]`, `gap-[2px]`, `translate-y-[2px]` | `p-0.5`, `gap-0.5`, `translate-y-0.5` | 2px (0.125rem) |
| `p-[4px]`, `gap-[4px]`, `mt-[4px]` | `p-1`, `gap-1`, `mt-1` | 4px (0.25rem) |
| `p-[6px]`, `gap-[6px]`, `py-[6px]` | `p-1.5`, `gap-1.5`, `py-1.5` | 6px (0.375rem) |
| `p-[8px]`, `gap-[8px]`, `m-[8px]` | `p-2`, `gap-2`, `m-2` | 8px (0.5rem) |
| `p-[10px]`, `gap-[10px]` | `p-2.5`, `gap-2.5` | 10px (0.625rem) |
| `p-[12px]`, `gap-[12px]`, `h-[12px]` | `p-3`, `gap-3`, `h-3` | 12px (0.75rem) |
| `p-[14px]`, `gap-[14px]` | `p-3.5`, `gap-3.5` | 14px (0.875rem) |
| `p-[16px]`, `mt-[16px]`, `w-[16px]` | `p-4`, `mt-4`, `w-4` | 16px (1rem) |
| `p-[20px]`, `gap-[20px]` | `p-5`, `gap-5` | 20px (1.25rem) |
| `p-[24px]`, `gap-[24px]` | `p-6`, `gap-6` | 24px (1.5rem) |
| `p-[28px]`, `gap-[28px]` | `p-7`, `gap-7` | 28px (1.75rem) |
| `p-[32px]`, `gap-[32px]` | `p-8`, `gap-8` | 32px (2rem) |
| `w-[100%]`, `h-[100%]` | `w-full`, `h-full` | 100% dimension |
| `w-[100vw]` | `w-screen` | Viewport width |
| `h-[100vh]` | `h-screen` (or `h-svh` / `h-dvh`) | Viewport height |
| `w-[auto]`, `h-[auto]` | `w-auto`, `h-auto` | Automatic sizing |
| `w-[min-content]`, `w-[max-content]` | `w-min`, `w-max` | Content sizing |

For the complete scale reference, see [references/scale-tokens.md](./references/scale-tokens.md).

---

### 2.2 Dimensional & Directional Shorthands

Always collapse multi-class pairs or four-direction rules into canonical shorthands:

| Non-Canonical Pair / Sequence | Canonical Shorthand | Reason |
| :--- | :--- | :--- |
| `w-4 h-4` | `size-4` | Equal width & height |
| `w-6 h-6` | `size-6` | Equal width & height |
| `w-full h-full` | `size-full` | Full square |
| `left-0 right-0` | `inset-x-0` | Horizontal positioning |
| `top-0 bottom-0` | `inset-y-0` | Vertical positioning |
| `top-0 right-0 bottom-0 left-0` | `inset-0` | Full perimeter pin |
| `pl-4 pr-4` | `px-4` | Horizontal padding |
| `pt-2 pb-2` | `py-2` | Vertical padding |
| `ml-auto mr-auto` | `mx-auto` | Horizontal auto-centering |
| `overflow-x-hidden overflow-y-hidden` | `overflow-hidden` | 2-axis overflow |

---

### 2.3 Arbitrary CSS Properties to Canonical Utilities

Never use arbitrary bracketed CSS syntax `[property:value]` when standard utilities exist:

| Non-Canonical Arbitrary Property | Canonical Tailwind Utility |
| :--- | :--- |
| `[display:flex]` | `flex` |
| `[display:grid]` | `grid` |
| `[display:block]` | `block` |
| `[display:inline-flex]` | `inline-flex` |
| `[display:none]` | `hidden` |
| `[position:relative]` | `relative` |
| `[position:absolute]` | `absolute` |
| `[position:fixed]` | `fixed` |
| `[position:sticky]` | `sticky` |
| `[cursor:pointer]` | `cursor-pointer` |
| `[cursor:not-allowed]` | `cursor-not-allowed` |
| `[user-select:none]` | `select-none` |
| `[pointer-events:none]` | `pointer-events-none` |
| `[overflow:hidden]` | `overflow-hidden` |
| `[white-space:nowrap]` | `whitespace-nowrap` |
| `[word-break:break-word]` | `break-words` |
| `[text-align:center]` | `text-center` |
| `[vertical-align:middle]` | `align-middle` |
| `[visibility:hidden]` | `invisible` |
| `[opacity:0]`, `[opacity:1]` | `opacity-0`, `opacity-100` |
| `[z-index:10]`, `[z-index:50]` | `z-10`, `z-50` |

For more mappings, see [references/arbitrary-properties.md](./references/arbitrary-properties.md).

---

### 2.4 Colors, Opacities & Design Tokens

Utilize project design tokens declared in [globals.css](file:///d:/Project/Sophat/labs/home-made/admin.pphat.me/src/shared/styles/globals.css) and standard color names:

| Non-Canonical Color | Canonical Token / Class | Description |
| :--- | :--- | :--- |
| `text-[#fff]`, `text-[white]` | `text-white` | White color |
| `text-[#000]`, `text-[black]` | `text-black` | Black color |
| `bg-[transparent]` | `bg-transparent` | Transparent background |
| `border-[currentColor]` | `border-current` | Current text color |
| `bg-[var(--primary)]` | `bg-primary` | Theme primary token |
| `text-[var(--foreground)]` | `text-foreground` | Theme foreground token |
| `border-[var(--border)]` | `border-border` | Theme border token |
| `bg-primary/50` | `bg-primary/50` | Opacity slash syntax (preferred over rgba/oklch brackets) |

---

### 2.5 Tailwind CSS v4 Modern Syntaxes

Tailwind CSS v4 introduces cleaner, canonical modifier syntax:

| Non-Canonical / v3 Syntax | Canonical v4 Syntax | Purpose |
| :--- | :--- | :--- |
| `[&>*]:p-2` | `*:p-2` | Direct child selector variant |
| `[&>*]:border-b` | `*:border-b` | Direct child border |
| `[&>svg]:size-4` | `*:svg:size-4` (or `[&_svg]:size-4`) | Direct SVG child styling |
| `[@media_print]:flex` | `print:flex` | Print media query |
| `[@media(min-width:768px)]:flex` | `md:flex` | Screen breakpoint variant |
| `transform rotate-45` | `rotate-45` | Transforms are un-prefixed in v4 |
| `filter blur-sm` | `blur-sm` | Filters are un-prefixed in v4 |

For complete v4 updates, see [references/v4-syntax.md](./references/v4-syntax.md).

---

### 2.6 Typography & Border Radii

| Non-Canonical Value | Canonical Utility |
| :--- | :--- |
| `text-[12px]` | `text-xs` |
| `text-[14px]` | `text-sm` |
| `text-[16px]` | `text-base` |
| `text-[18px]` | `text-lg` |
| `text-[20px]` | `text-xl` |
| `text-[24px]` | `text-2xl` |
| `font-[400]` | `font-normal` |
| `font-[500]` | `font-medium` |
| `font-[600]` | `font-semibold` |
| `font-[700]` | `font-bold` |
| `rounded-[4px]` | `rounded` |
| `rounded-[6px]` | `rounded-md` |
| `rounded-[8px]` | `rounded-lg` |
| `rounded-[12px]` | `rounded-xl` |
| `rounded-[9999px]` | `rounded-full` |

---

## 3. Permissible Arbitrary Values (Exceptions)

Arbitrary values `[...]` remain valid and permitted ONLY when:

1. **Specific Non-Scale Measurements:** E.g., `max-w-[432px]`, `w-[320px]`, `min-h-[420px]`.
2. **Calculations with `calc()`:** E.g., `max-h-[calc(100svh-3rem)]`, `w-[calc(100%-2rem)]`.
3. **Complex Grid Definitions:** E.g., `grid-cols-[240px_1fr]`, `grid-template-rows-[auto_1fr]`.
4. **Custom CSS Variables:** E.g., `[--sidebar-width:280px]`.

---

## 4. Agent Execution Checklist

When authoring or refactoring JSX/TSX components:

- [ ] Scan for arbitrary brackets `-[...]` and convert any scale-matching values to canonical numbers (`mt-4`, `p-2`, `gap-3`).
- [ ] Collapse identical width and height pairs into `size-{n}` (`size-4`, `size-5`, `size-full`).
- [ ] Replace arbitrary CSS properties (`[display:...]`, `[position:...]`) with utility classes.
- [ ] Ensure theme tokens (`bg-card`, `text-primary`, `border-border`) are used rather than raw hex colors.
- [ ] Replace legacy child syntax `[&>*]` with canonical Tailwind v4 `*:` syntax.
- [ ] Enforce tab width of **4 spaces** and kebab-case file naming across all changes.
