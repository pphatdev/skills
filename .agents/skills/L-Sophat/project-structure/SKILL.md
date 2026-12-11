---
name: project-structure
description: >-
  Use this skill when scaffolding new pages, sub-modules, components, hooks,
  types, utilities, middleware, or public SEO/LLM files. Enforces the
  domain-driven modular folder structure pattern with strict colocation and
  shared layer separation.
user-invocable: true
---

# Skill: Project Structure & Modular Architecture

Category: General

This skill defines and enforces the architecture pattern for `admin.pphat.me`.
All new features, routes, components, hooks, types, utilities, tests, and documentation
must strictly comply with this blueprint.

---

## 1. Directory Tree Specification

The project is structured according to a strict domain-driven, colocation-first hierarchy:

```text
public
├── robots.txt               # Crawler instructions and search engine boundaries
├── sitemap.xml              # XML URL index for indexing engines
├── llms.txt                 # Curated markdown context for LLMs (llmstxt.org)
├── llms-full.txt            # Complete documentation/context file for LLMs
└── assets/                  # Static assets (logos, icons, illustrations, media)
src
├── pages/                   # Route-driven domain feature modules
│   └── [module-name]/       # Top-level feature module (e.g., dashboard, articles)
│       ├── layout.tsx       # Module-level layout wrapper
│       ├── page.tsx         # Route entrypoint (TanStack Router createFileRoute)
│       ├── [sub-module-name]/ # Nested sub-modules (e.g., [id], new, settings)
│       │   ├── layout.tsx   # Sub-module layout (optional)
│       │   ├── page.tsx     # Sub-route entrypoint
│       │   ├── components/  # Sub-module-scoped components
│       │   ├── hooks/       # Sub-module-scoped hooks
│       │   ├── types/       # Sub-module-scoped types
│       │   └── utils/       # Sub-module-scoped utils
│       ├── components/      # Module-scoped components
│       │   └── [component-name].tsx
│       ├── hooks/           # Module-scoped custom hooks & React Query hooks
│       │   └── [hook-name].ts
│       ├── types/           # Module-scoped TypeScript domain models & DTOs
│       │   └── [type-name].ts
│       └── utils/           # Module-scoped helper functions & transforms
│           └── [util-name].ts
├── shared/                  # Cross-cutting primitives and global building blocks
│   ├── components/          # Reusable components across 2+ modules
│   │   ├── ui/              # Headless/Shadcn primitives (button, dialog, card, badge)
│   │   ├── icons/           # Global SVG icons and icon wrappers
│   │   └── [shared-widget].tsx # Cross-feature widgets (empty-state, page-header)
│   ├── layouts/             # Global layout shells & navigation frames
│   │   ├── layout.tsx       # Root authenticated layout (_app shell)
│   │   ├── root-layout.tsx  # Document HTML root layout
│   │   └── components/      # Sidebar, top-nav, user-avatar, theme-toggle
│   ├── hooks/               # Global hooks used across multiple modules
│   │   ├── use-session.ts   # Session & auth state
│   │   ├── use-theme.tsx    # Theme provider & hook
│   │   ├── queries.ts       # Shared React Query definitions
│   │   └── [hook-name].ts
│   ├── types/               # Global TypeScript definitions
│   │   ├── api.ts           # Standard ApiResponse, ApiError, PaginatedResult
│   │   └── [type-name].ts
│   ├── utils/               # Global utility functions
│   │   ├── auth/            # Auth storage, token management, session helpers
│   │   ├── api/             # HTTP client and error handlers
│   │   └── index.ts         # Global helpers (cn, formatters, dates)
│   └── styles/              # Global styling & Tailwind CSS
│       └── globals.css
└── middleware/              # Edge & server middleware (Cloudflare Worker runtime)
    ├── auth.ts              # Bearer token verification & role check
    └── github.ts            # GitHub API proxy / media asset middleware

docs/                        # Architecture documentation, ADRs, specifications
test/                        # Unit tests, integration tests, E2E specs, and mocks
```

---

## 2. Architectural Boundaries & Responsibility Rules

### 2.1 The Colocation Invariant (Local vs Shared)
- **Local by Default:** Every component, hook, type, or utility starts inside `src/pages/[module-name]/`.
- **Promotion Rule:** Only promote a file to `src/shared/` when it is genuinely required by **two or more distinct modules**.
- **No Sibling Imports:** A page module (`src/pages/articles`) must **NEVER** import directly from a sibling page module (`src/pages/projects`). If code is needed by both, refactor it into `src/shared/`.

### 2.2 Layer Responsibilities

| Layer | Path | Responsibility | What NOT to put here |
| :--- | :--- | :--- | :--- |
| **Public** | `public/` | Static crawl files (`robots.txt`, `sitemap.xml`), LLM context (`llms.txt`, `llms-full.txt`), and static binaries (`assets/`). | Dynamic scripts or TypeScript code. |
| **Page Route** | `src/pages/**/page.tsx` | Route binding via `createFileRoute`, SEO meta tags, data loader hooks, and assembling module components. | Heavy business logic, raw inline JSX forms with hundreds of lines. Delegate to `components/`. |
| **Page Layout** | `src/pages/**/layout.tsx` | Sub-navigation, breadcrumb slots, persistent sub-headers, or sidebar wrappers for the subtree. | Root provider definitions or global state stores. |
| **Local Modules** | `src/pages/[module]/` | Self-contained domain feature logic. Holds local `components/`, `hooks/`, `types/`, `utils/`. | Code intended for global consumption across multiple disparate domains. |
| **Shared Primitives** | `src/shared/components/ui/` | Pure design-system components (Shadcn style). Minimal domain logic. | Direct API queries or module-specific business rules. |
| **Shared Layouts** | `src/shared/layouts/` | Authenticated shell (`/_app`), sidebar navigation, header slots, profile switchers. | Domain forms or specific CRUD views. |
| **Middleware** | `src/middleware/` | Worker runtime edge functions, token validation (`requireUser`), CORS, API proxies. | React components or browser-only APIs. |
| **Docs** | `docs/` | Architecture decision records (ADRs), API contracts, changelogs, setup runbooks. | Executable application code. |
| **Test** | `test/` | Vitest / Playwright test suites, API mock handlers, fixture datasets. | Production runtime code. |

---

## 3. Step-by-Step Scaffolding Procedures

### 3.1 Creating a New Feature Module

When creating a new feature (e.g., `customers` or `billing`):

1. **Create the module directory tree:**
   ```bash
   src/pages/<module-name>/
   ├── layout.tsx
   ├── page.tsx
   ├── components/
   ├── hooks/
   ├── types/
   └── utils/
   ```

2. **Define domain types first in `types/<module-name>.ts`:**
   ```typescript
   export interface Customer {
       id: string;
       name: string;
       email: string;
       created_at: string;
   }
   ```

3. **Define data fetching hooks in `hooks/use-<module-name>.ts`:**
   ```typescript
   import { useQuery } from '@tanstack/react-query';
   import type { Customer } from '../types/customer';

   export function useCustomers() {
       return useQuery<Customer[]>({
           queryKey: ['customers'],
           queryFn: async () => { /* fetch logic */ },
       });
   }
   ```

4. **Build focused components in `components/`:**
   - E.g., `customer-table.tsx`, `customer-card.tsx`, `customer-filter.tsx`.
   - Use atomic primitives from `@/shared/components/ui/`.

5. **Assemble the route in `page.tsx`:**
   ```tsx
   import { createFileRoute } from '@tanstack/react-router';
   import { PageHeader } from '@/shared/components/page-header';
   import { CustomerTable } from './components/customer-table';
   import { useCustomers } from './hooks/use-customers';

   export const Route = createFileRoute('/_app/<module-name>/')({
       head: () => ({ meta: [{ title: 'Customers · Admin' }] }),
       component: CustomersPage,
   });

   function CustomersPage() {
       const { data, isLoading } = useCustomers();
       return (
           <div className="grid gap-6">
               <PageHeader title="Customers" description="Manage user accounts" />
               <CustomerTable data={data} isLoading={isLoading} />
           </div>
       );
   }
   ```

### 3.2 Creating a Nested Sub-Module

For sub-routes such as `articles/new` or `articles/[id]`:

1. **Nest the folder inside the parent module:**
   ```text
   src/pages/articles/[id]/
   ├── page.tsx
   ├── components/
   │   └── article-editor.tsx
   ├── hooks/
   │   └── use-article-detail.ts
   ├── types/
   │   └── article-detail.ts
   └── utils/
   ```
2. **Access parent types if needed:** Sub-modules can import types and utilities from the parent module (`../types/article`), or define specialized sub-module types inside their own `types/`.

### 3.3 Adding Public Discovery Files (`public/`)

Always keep public discovery files up-to-date in `public/`:
- `robots.txt`: Disallow private admin routes (`Disallow: /`) while allowing essential public assets or health checks.
- `sitemap.xml`: Document public indices.
- `llms.txt`: Provide high-level context, project structure overview, and tech stack for AI systems.
- `llms-full.txt`: Comprehensive reference for LLMs, including API endpoints, conventions, and design system tokens.

---

## 4. Helper Script

Use the built-in scaffolding script to create a compliant module in one command:
```bash
./.agents/skills/L-Sophat/project-structure/scripts/scaffold-module.sh <module-name> [sub-module-name]
```

See [scripts/scaffold-module.sh](./scripts/scaffold-module.sh) for details.

---

## 5. Naming & Formatting Invariants

- **Strict Lowercase File & Directory Names:** ALL files and folders MUST be completely **lowercase** (`kebab-case`). Never use uppercase characters in file or folder names (e.g. `customer-table.tsx`, `use-session.ts`, `api-keys.ts`).
- **Indentation:** Exactly **4 spaces** (strictly enforced across all `.ts`, `.tsx`, `.json`, `.css`).
- **Component Names:** **PascalCase** in TypeScript code (`CustomerTable`, `PageHeader`), while the containing file remains lowercase.
- **Path Aliases:** Use `@/` which maps to `./src/*` (e.g., `@/shared/components/ui/button`, `@/pages/dashboard/...`).
- **Route Definitions:** Every page route file must be named `page.tsx` and export `Route = createFileRoute(...)`.

---

## 6. Verification Checklist

Before considering any refactor or new feature complete:
- [ ] Are ALL file and directory names strictly **lowercase** with no uppercase letters?
- [ ] Is the feature placed in `src/pages/<module-name>/`?
- [ ] Are module-specific components, hooks, types, and utils colocated inside the module?
- [ ] Are shared items located in `src/shared/` without circular dependencies?
- [ ] Did you avoid importing directly from sibling modules?
- [ ] Is `page.tsx` lightweight and focused on layout and composition?
- [ ] Are file names in `kebab-case` with 4-space indentation?
