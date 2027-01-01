# @mj-biz-apps/tasks-github-core

## 7.2.0

### Minor Changes

- cde5a75: Add the `Tasks GitHub: Sync Failed` Unified Inbox notification type (`metadata/notification-types/`) and emit high-priority, action-needed admin notifications via `@memberjunction/notifications` (`NotificationEngine`) on GitHub vault authentication failures, webhook signature/secret verification failures, and repository sync failures with graceful degradation and forward-compatible Edge 10 fields.

### Patch Changes

- @mj-biz-apps/tasks-github-entities@7.2.0

## 7.1.0

### Patch Changes

- Updated dependencies [5260151]
  - @mj-biz-apps/tasks-github-entities@7.1.0

## 7.0.1

### Patch Changes

- 224ba80: Move `@mj-biz-apps/tasks-github-core` from `packages.shared` to `packages.server` in `mj-app.json`. Core holds Node-only code (`node:crypto`, `node:fs`, and `@memberjunction/ai-prompts`), and no client package imports it, but as a `shared` package `mj app install` pinned it in the host's Explorer and added it to `dynamicPackages.client`, so the host's Explorer build failed with esbuild `Could not resolve` errors. Hosts now install core for MJAPI only; `mj app upgrade` from 7.0.0 removes its Explorer pin and its `dynamicPackages.client` entry.
  - @mj-biz-apps/tasks-github-entities@7.0.1

## 7.0.0

### Major Changes

- 9542a76: Release v7.0.0 for MemberJunction 6.3 (`6.3.0-edge.4`) directly from `next`, with updated v7.x BizApp dependencies (`@mj-biz-apps/common-*` `7.0.2`, `@mj-biz-apps/tasks-*` `7.0.0`) and full SQL Server & PostgreSQL migration parity.

### Minor Changes

- 8032d17: Initial release of the BizApps Tasks GitHub extension Open App (`mj-bizapps-tasks-github`), providing IS-A `Task` subtypes (`GitHubIssueTask` and `GitHubPullRequestTask`), repository and identity registries, idempotent pull sync with strict GitHub vs. Tasks field ownership, fail-closed HMAC-SHA256 webhook ingestion, LLM planning field inference via `MJ: Field Suggestions`, and the `"GitHub Tasks & Pull Requests"` Chief of Staff skill.
- 223b429: Modernize `bizapps-tasks-github` for MemberJunction 6.3 `RelatedRecordCollection` and provider-arbitrated entity transactions:

  - Declare read-only `IssueTasks` and `PullRequestTasks` `RelatedRecordCollection` metadata and generated `DeclareRelatedRecords` properties on `GitHubRepository` (`Source: "database"`, `Load: "explicit"`, `ReadOnly: true`, `OnRemove: "refuse"`, `OrderBy: "Number DESC"`).
  - Refactor `GitHubTaskSyncService` to persist IS-A leaf entities (`GitHubIssueTask` / `GitHubPullRequestTask`) in a single save inside `BeginEntityTransaction()`, reconcile `TaskAssignment` rows atomically within the same transaction scope (using parent `Task.Assignments` companion when available), and wrap multi-PR `UpdatePullRequestChecksStatus` updates in `BeginEntityTransaction()`.
  - Fix live `CK_Task_Priority` bug in `GitHubTaskInferenceService` and prompt template by deriving valid priorities directly from `mjBizAppsTasksTaskEntity['Priority']` (`'Low' | 'Medium' | 'High' | 'Critical'`) instead of invalid `'Urgent'`, and wrap suggestion supersede + create in `BeginEntityTransaction()`.
  - Enforce `protected constructor()` across all `BaseSingleton` core services (`GitHubTaskSyncService`, `GitHubTaskInferenceService`, `GitHubWebhookService`).
  - Fix `GitHubTasksAdminResource` sync banner `SummaryJSON` array aggregation and replace the unbounded `MJ_BizApps_Common: People` query with a scoped current-user lookup.
  - Eliminate redundant self-subtype re-queries in `TaskGitHubLinksPanel`, validate all UUIDs across form panels before `ExtraFilter` interpolation, and reuse pre-loaded `GitHubRepository.IssueTasks` / `PullRequestTasks` in `GitHubRepositoryOverviewPanel`.

### Patch Changes

- e70a408: Add `GitHubTasksEngineBase` (`BaseEngine` + `BaseSingleton` + `@RegisterForStartup()`) in `@mj-biz-apps/tasks-github-entities` caching bounded non-RLS `Git Hub Repositories` and `Git Hub Identities` with O(1) lookup helpers, impersonation/provider-switch safety, `userId`-switch cache reset, `CanRead` permission gating, and immediate auto-refresh invalidation. Wire `GitHubTasksEngineBase` and collapse independent `RunView` bursts into batched `rv.RunViews([...])` calls across Core, Actions, and Angular packages, and document the 5-Rule BizApps Performance & Caching Standard in `CLAUDE.md` and `AGENTS.md`.
- cd8fe7d: Add intra-repo TypeScript path mappings (`tsconfig.json`) and Vitest module aliases (`vitest.config.ts`) across workspace packages so isolated worktree builds and unit tests resolve sibling `@mj-biz-apps/tasks-github-*` packages cleanly.
- 846639e: Complete the limits sweep and runaway-guard resolution across `@mj-biz-apps/tasks-github-*`: add the classified sweep inventory (`reports/limits-sweep-bizapps-tasks-github.csv`), introduce `GitHubTasksLimitsResolver` in `@mj-biz-apps/tasks-github-core` integrating with `@memberjunction/core`'s `LimitsConfigResolver`, route all `RunawayGuard`, `ResourceGuard`, and `Tuning` limits across Core, Actions, and Server through the resolver with safe `ProtocolLimit` clamping and fallback defaults, annotate all retained `ProtocolLimit` constants inline, and upgrade interactive Angular hero panel chips to semantic `<button type="button">` controls with keyboard accessibility.
- Updated dependencies [e70a408]
- Updated dependencies [8032d17]
- Updated dependencies [8f45062]
- Updated dependencies [223b429]
- Updated dependencies [9542a76]
  - @mj-biz-apps/tasks-github-entities@7.0.0
