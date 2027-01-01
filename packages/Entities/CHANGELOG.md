# @mj-biz-apps/tasks-github-entities

## 7.2.0

## 7.1.0

### Minor Changes

- 5260151: Add three Layer 2 built-in `MJ: User Views` for GitHub Issues, Pull Requests, and Repositories (Triage & Planning Board, Review & CI Console, and Tracked Portfolio) with paired `UI`-role `MJ: Resource Permissions`, sync ordering, and `docs/BUILT_IN_VIEWS.md`.

## 7.0.1

## 7.0.0

### Major Changes

- 9542a76: Release v7.0.0 for MemberJunction 6.3 (`6.3.0-edge.4`) directly from `next`, with updated v7.x BizApp dependencies (`@mj-biz-apps/common-*` `7.0.2`, `@mj-biz-apps/tasks-*` `7.0.0`) and full SQL Server & PostgreSQL migration parity.

### Minor Changes

- e70a408: Add `GitHubTasksEngineBase` (`BaseEngine` + `BaseSingleton` + `@RegisterForStartup()`) in `@mj-biz-apps/tasks-github-entities` caching bounded non-RLS `Git Hub Repositories` and `Git Hub Identities` with O(1) lookup helpers, impersonation/provider-switch safety, `userId`-switch cache reset, `CanRead` permission gating, and immediate auto-refresh invalidation. Wire `GitHubTasksEngineBase` and collapse independent `RunView` bursts into batched `rv.RunViews([...])` calls across Core, Actions, and Angular packages, and document the 5-Rule BizApps Performance & Caching Standard in `CLAUDE.md` and `AGENTS.md`.
- 8032d17: Initial release of the BizApps Tasks GitHub extension Open App (`mj-bizapps-tasks-github`), providing IS-A `Task` subtypes (`GitHubIssueTask` and `GitHubPullRequestTask`), repository and identity registries, idempotent pull sync with strict GitHub vs. Tasks field ownership, fail-closed HMAC-SHA256 webhook ingestion, LLM planning field inference via `MJ: Field Suggestions`, and the `"GitHub Tasks & Pull Requests"` Chief of Staff skill.
- 223b429: Modernize `bizapps-tasks-github` for MemberJunction 6.3 `RelatedRecordCollection` and provider-arbitrated entity transactions:

  - Declare read-only `IssueTasks` and `PullRequestTasks` `RelatedRecordCollection` metadata and generated `DeclareRelatedRecords` properties on `GitHubRepository` (`Source: "database"`, `Load: "explicit"`, `ReadOnly: true`, `OnRemove: "refuse"`, `OrderBy: "Number DESC"`).
  - Refactor `GitHubTaskSyncService` to persist IS-A leaf entities (`GitHubIssueTask` / `GitHubPullRequestTask`) in a single save inside `BeginEntityTransaction()`, reconcile `TaskAssignment` rows atomically within the same transaction scope (using parent `Task.Assignments` companion when available), and wrap multi-PR `UpdatePullRequestChecksStatus` updates in `BeginEntityTransaction()`.
  - Fix live `CK_Task_Priority` bug in `GitHubTaskInferenceService` and prompt template by deriving valid priorities directly from `mjBizAppsTasksTaskEntity['Priority']` (`'Low' | 'Medium' | 'High' | 'Critical'`) instead of invalid `'Urgent'`, and wrap suggestion supersede + create in `BeginEntityTransaction()`.
  - Enforce `protected constructor()` across all `BaseSingleton` core services (`GitHubTaskSyncService`, `GitHubTaskInferenceService`, `GitHubWebhookService`).
  - Fix `GitHubTasksAdminResource` sync banner `SummaryJSON` array aggregation and replace the unbounded `MJ_BizApps_Common: People` query with a scoped current-user lookup.
  - Eliminate redundant self-subtype re-queries in `TaskGitHubLinksPanel`, validate all UUIDs across form panels before `ExtraFilter` interpolation, and reuse pre-loaded `GitHubRepository.IssueTasks` / `PullRequestTasks` in `GitHubRepositoryOverviewPanel`.

### Patch Changes

- 8f45062: Update `mj-app.json` to conform to MJ Open App manifest v1 schema: add `manifestVersion: 1`, update `$schema`, add `role: "library"` to `packages.shared` entries, and replace legacy package roles (`"graphql"` and `"ui"`) with `"bootstrap"`.
