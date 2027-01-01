# @mj-biz-apps/tasks-github-ng

## 7.2.0

### Patch Changes

- @mj-biz-apps/tasks-github-entities@7.2.0

## 7.1.0

### Patch Changes

- 5567bd3: Normalize the GitHub Tasks widget `Namespace` from `TasksGitHub/Widgets` to `Tasks/GitHub/Widgets` in `metadata/components/.tasks-github-components.json` (both `fields.Namespace` and `Specification.namespace`) and `metadata/components/.mj-sync.json`'s pull filter to match the `<App>/<SubApp>/Widgets` BizApps convention. Historical append-only SQL migrations are unchanged.
- Updated dependencies [5260151]
  - @mj-biz-apps/tasks-github-entities@7.1.0

## 7.0.1

### Patch Changes

- @mj-biz-apps/tasks-github-entities@7.0.1

## 7.0.0

### Major Changes

- 9542a76: Release v7.0.0 for MemberJunction 6.3 (`6.3.0-edge.4`) directly from `next`, with updated v7.x BizApp dependencies (`@mj-biz-apps/common-*` `7.0.2`, `@mj-biz-apps/tasks-*` `7.0.0`) and full SQL Server & PostgreSQL migration parity.

### Minor Changes

- 07d3196: Add Left-Rail Generated Forms for all GitHub Tasks entities (`Git Hub Repositories`, `Git Hub Pull Request Tasks`, `Git Hub Issue Tasks`, and `Git Hub Identities`) and BaseFormPanel contributions for Repository Overview, Pull Request Hero, Issue Hero, and Task GitHub Links.
- 125ebdf: Register the compiled `TasksGitHubLinkedWorkWidget` and `TasksGitHubSyncHealthWidget` dashboard parts in `metadata/components/.tasks-github-components.json` (linked to the `Tasks` application via `@lookup:MJ: Applications.Name=Tasks`) for central Part Gallery discovery and lazy loading.
- f5e0f86: Adopt `@memberjunction/ui-primitives-core/angular` standalone primitives (`<mj-surface>`, `<mj-card>`, `<mj-stat-tile>`, `<mj-badge>`, `<mj-row>`, `<mj-icon>`) across `GitHubTasksAdminResource`, `GitHubWorkPanelComponent`, and `GitHubTaskDetailBadgeComponent`, add `@memberjunction/ui-primitives-core` (`^6.3.0-edge.1`) and `@memberjunction/ng-dashboard-viewer` (`^6.3.0-edge.1`) peer dependency pins, enforce pure `--mj-*` semantic CSS design tokens, and add component unit tests and package documentation.
- 41194a9: Add pluggable compiled Angular dashboard widgets (`GitHubSyncHealthWidgetComponent` registered as `TasksGitHubSyncHealthWidget` and `GitHubLinkedWorkWidgetComponent` registered as `TasksGitHubLinkedWorkWidget`) using `@memberjunction/ng-dashboard-viewer` (`BaseDashboardPart`, `WidgetDiscoveryMetadata`) and `@memberjunction/ui-primitives-core/angular`, exported via `public-api.ts` and retained in `LoadBizAppsTasksGitHubClient()`.

### Patch Changes

- e70a408: Add `GitHubTasksEngineBase` (`BaseEngine` + `BaseSingleton` + `@RegisterForStartup()`) in `@mj-biz-apps/tasks-github-entities` caching bounded non-RLS `Git Hub Repositories` and `Git Hub Identities` with O(1) lookup helpers, impersonation/provider-switch safety, `userId`-switch cache reset, `CanRead` permission gating, and immediate auto-refresh invalidation. Wire `GitHubTasksEngineBase` and collapse independent `RunView` bursts into batched `rv.RunViews([...])` calls across Core, Actions, and Angular packages, and document the 5-Rule BizApps Performance & Caching Standard in `CLAUDE.md` and `AGENTS.md`.
- cd8fe7d: Add intra-repo TypeScript path mappings (`tsconfig.json`) and Vitest module aliases (`vitest.config.ts`) across workspace packages so isolated worktree builds and unit tests resolve sibling `@mj-biz-apps/tasks-github-*` packages cleanly.
- 846639e: Complete the limits sweep and runaway-guard resolution across `@mj-biz-apps/tasks-github-*`: add the classified sweep inventory (`reports/limits-sweep-bizapps-tasks-github.csv`), introduce `GitHubTasksLimitsResolver` in `@mj-biz-apps/tasks-github-core` integrating with `@memberjunction/core`'s `LimitsConfigResolver`, route all `RunawayGuard`, `ResourceGuard`, and `Tuning` limits across Core, Actions, and Server through the resolver with safe `ProtocolLimit` clamping and fallback defaults, annotate all retained `ProtocolLimit` constants inline, and upgrade interactive Angular hero panel chips to semantic `<button type="button">` controls with keyboard accessibility.
- 223b429: Modernize `bizapps-tasks-github` for MemberJunction 6.3 `RelatedRecordCollection` and provider-arbitrated entity transactions:

  - Declare read-only `IssueTasks` and `PullRequestTasks` `RelatedRecordCollection` metadata and generated `DeclareRelatedRecords` properties on `GitHubRepository` (`Source: "database"`, `Load: "explicit"`, `ReadOnly: true`, `OnRemove: "refuse"`, `OrderBy: "Number DESC"`).
  - Refactor `GitHubTaskSyncService` to persist IS-A leaf entities (`GitHubIssueTask` / `GitHubPullRequestTask`) in a single save inside `BeginEntityTransaction()`, reconcile `TaskAssignment` rows atomically within the same transaction scope (using parent `Task.Assignments` companion when available), and wrap multi-PR `UpdatePullRequestChecksStatus` updates in `BeginEntityTransaction()`.
  - Fix live `CK_Task_Priority` bug in `GitHubTaskInferenceService` and prompt template by deriving valid priorities directly from `mjBizAppsTasksTaskEntity['Priority']` (`'Low' | 'Medium' | 'High' | 'Critical'`) instead of invalid `'Urgent'`, and wrap suggestion supersede + create in `BeginEntityTransaction()`.
  - Enforce `protected constructor()` across all `BaseSingleton` core services (`GitHubTaskSyncService`, `GitHubTaskInferenceService`, `GitHubWebhookService`).
  - Fix `GitHubTasksAdminResource` sync banner `SummaryJSON` array aggregation and replace the unbounded `MJ_BizApps_Common: People` query with a scoped current-user lookup.
  - Eliminate redundant self-subtype re-queries in `TaskGitHubLinksPanel`, validate all UUIDs across form panels before `ExtraFilter` interpolation, and reuse pre-loaded `GitHubRepository.IssueTasks` / `PullRequestTasks` in `GitHubRepositoryOverviewPanel`.

- fdfa20d: Convert all four read-only `BaseFormPanel` overview/hero contributions (`GitHubIssueHeroPanel`, `GitHubPullRequestHeroPanel`, `GitHubRepositoryOverviewPanel`, and `TaskGitHubLinksPanel`) to `@memberjunction/ui-primitives-core/angular` (`<mj-surface Level="bare" [Frameless]="true" Padding="none">` roots, `<mj-row>`, `<mj-badge>`, `<mj-metric>`, `<mj-card>`, and `<mj-icon>`) with zero layout drift, remove redundant bespoke chip/stat/card CSS, and add JSDOM component specs with regression snapshots. `TaskGitHubLinksPanel` was classified as read-only (zero add/remove/edit mutations — record navigation and external link actions only) and converted alongside the three hero/overview panels.
- Updated dependencies [e70a408]
- Updated dependencies [8032d17]
- Updated dependencies [8f45062]
- Updated dependencies [223b429]
- Updated dependencies [9542a76]
  - @mj-biz-apps/tasks-github-entities@7.0.0
