# One-Contract Wave S6.1: Tasks GitHub Overview & Hero Form Panels (`@mj-biz-apps/tasks-github-ng`)

- **Task**: `4488F8F2-B181-4A5A-8B3B-C0081A5F4D23` (`Slice 1: Convert read-only GitHub overview/hero form panels to ui-primitives-core`)
- **FactoryPlan**: `7C6D5617-191E-40A0-8CB7-8C9E3AC7F882` (v2)
- **Package**: `@mj-biz-apps/tasks-github-ng` (`packages/Angular`)

## 1. Candidate Panel Classification & Primitives Mapping

| Panel | Class / Registration Key | Classification | Slot & SortKey | Primitives Used |
| --- | --- | --- | --- | --- |
| `github-issue-hero.panel` | `GitHubIssueHeroPanel` (`github-tasks:issue-hero-panel`) | Read-only (navigation links only) | `before-fields`, `10` | `<mj-surface Level="bare" [Frameless]="true" Padding="none">`, `<mj-surface Level="base">`, `<mj-row>`, `<mj-badge>` |
| `github-pull-request-hero.panel` | `GitHubPullRequestHeroPanel` (`github-tasks:pull-request-hero-panel`) | Read-only (navigation links only) | `before-fields`, `10` | `<mj-surface Level="bare" [Frameless]="true" Padding="none">`, `<mj-surface Level="base">`, `<mj-row>`, `<mj-badge>` |
| `github-repository-overview.panel` | `GitHubRepositoryOverviewPanel` (`github-tasks:repository-overview-panel`) | Read-only (navigation links only) | `before-fields`, `10` | `<mj-surface Level="bare" [Frameless]="true" Padding="none">`, `<mj-surface Level="base">`, `<mj-row>`, `<mj-badge>`, `<mj-metric>` |
| `task-github-links.panel` | `TaskGitHubLinksPanel` (`github-tasks:task-github-links-panel`) | Read-only (zero add/remove/edit mutations; record navigation & external links only) | `after-fields`, `20` | `<mj-surface Level="bare" [Frameless]="true" Padding="none">`, `<mj-collapsible-panel>`, `<mj-row>` (non-interactive for WCAG 4.1.2), `<mj-icon>`, `<mj-surface Level="sunken">`, `<mj-card>`, `<mj-badge>` |

## 2. Architecture & Hygiene Invariants

- **NgModule Imports (`github-tasks-form-panels.module.ts`)**: Imports `MJSurfaceComponent`, `MJCardComponent`, `MJMetricComponent`, `MJBadgeComponent`, `MJRowComponent`, `MJRowLeadingDirective`, `MJRowContentDirective`, `MJRowTrailingDirective`, and `MJIconComponent` directly from `@memberjunction/ui-primitives-core/angular` with zero cross-package re-exports.
- **Dependency Model (`packages/Angular/package.json`)**: Retains `"@memberjunction/ui-primitives-core": "^6.3.0-edge.1"` and `@angular/*` `"^21.1.3"` in `peerDependencies` without modifying `pnpm-lock.yaml`.
- **CSS & Icon Hygiene (`github-form-panels.css`)**: Removes redundant `.gh-chip*`, `.gh-stat-*`, and card chrome rules; enforces pure `--mj-*` CSS design tokens (including `--mj-tone-merged-*`), zero raw color literals, zero decorative left borders, and FA6 Free Solid (`fa-solid`) / built-in `<mj-icon>` SVG icons (zero `fa-regular` or FA Pro classes).
- **CI Workflow Verification**: Confirmed `.github/workflows/build.yml` and `.github/workflows/repo-checks.yml` already execute dependency model guards, caret-pin checks, `pnpm run build:packages`, and `pnpm run test` on PRs without modifying `.github/**`.

## 3. Verification

- `pnpm --filter @mj-biz-apps/tasks-github-ng build` (`ngc`)
- `pnpm --filter @mj-biz-apps/tasks-github-ng test` (Vitest suites including `github-issue-hero.panel.spec.ts`, `github-pull-request-hero.panel.spec.ts`, `github-repository-overview.panel.spec.ts`, and `task-github-links.panel.spec.ts` mounting real Angular DOM trees in JSDOM with regression snapshots)
- Headless Chromium Playwright before/after screenshot comparison across all four panels with 0 `pageErrors` and 0 `consoleErrors`
