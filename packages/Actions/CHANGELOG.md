# @mj-biz-apps/tasks-github-actions

## 7.2.0

### Patch Changes

- Updated dependencies [cde5a75]
  - @mj-biz-apps/tasks-github-core@7.2.0
  - @mj-biz-apps/tasks-github-entities@7.2.0

## 7.1.0

### Patch Changes

- Updated dependencies [5260151]
  - @mj-biz-apps/tasks-github-entities@7.1.0
  - @mj-biz-apps/tasks-github-core@7.1.0

## 7.0.1

### Patch Changes

- Updated dependencies [224ba80]
  - @mj-biz-apps/tasks-github-core@7.0.1
  - @mj-biz-apps/tasks-github-entities@7.0.1

## 7.0.0

### Major Changes

- 9542a76: Release v7.0.0 for MemberJunction 6.3 (`6.3.0-edge.4`) directly from `next`, with updated v7.x BizApp dependencies (`@mj-biz-apps/common-*` `7.0.2`, `@mj-biz-apps/tasks-*` `7.0.0`) and full SQL Server & PostgreSQL migration parity.

### Minor Changes

- a9a894e: Standardize Chief of Staff skill metadata folder to `metadata/chief-of-staff-skills/` and add two-user RLS isolation and personal-instance inheritance tests.
- 3964530: Bring `bizapps-tasks-github` onto the Chief of Staff Extensible Skills contract:

  - Add three strongly-typed, `AuthorizesCaller = true`, `TypedActionPolicyGuard`-enforced Chief of Staff actions in `@mj-biz-apps/tasks-github-actions`: `Get My GitHub PRs` (`GetMyGitHubPRsAction`), `Get GitHub Reviews Waiting On Me` (`GetGitHubReviewsWaitingOnMeAction`), and deterministic briefing contributor `Get My GitHub Briefing` (`GetMyGitHubBriefingAction`).
  - Update the `GitHub Tasks & Pull Requests` skill metadata with `AllowMetadataSyncUpdate: true` on the `Chief of Staff` grant, bind the read tools (`Role: 'Tool'`, `ExposeToModel: true`) and briefing contributor (`Role: 'Briefing'`, `ExposeToModel: false`), keep bulk sync/inference operator actions out of default model exposure (`ExposeToModel: false`), and refresh the skill instructions template.
  - Add the offered `PRs Waiting On You` (`github-review-queue`, `45 8 * * 1-5` UTC) Chief of Staff rhythm template under `metadata/rhythm-templates/` and register it in `metadata/.mj-sync.json`.
  - Update SQL Server and PostgreSQL teardown scripts to disable materialized `github-review-queue` routines and remove the rhythm template, proactive suggestions, and new CoS action metadata cleanly.

- 8032d17: Initial release of the BizApps Tasks GitHub extension Open App (`mj-bizapps-tasks-github`), providing IS-A `Task` subtypes (`GitHubIssueTask` and `GitHubPullRequestTask`), repository and identity registries, idempotent pull sync with strict GitHub vs. Tasks field ownership, fail-closed HMAC-SHA256 webhook ingestion, LLM planning field inference via `MJ: Field Suggestions`, and the `"GitHub Tasks & Pull Requests"` Chief of Staff skill.

### Patch Changes

- e70a408: Add `GitHubTasksEngineBase` (`BaseEngine` + `BaseSingleton` + `@RegisterForStartup()`) in `@mj-biz-apps/tasks-github-entities` caching bounded non-RLS `Git Hub Repositories` and `Git Hub Identities` with O(1) lookup helpers, impersonation/provider-switch safety, `userId`-switch cache reset, `CanRead` permission gating, and immediate auto-refresh invalidation. Wire `GitHubTasksEngineBase` and collapse independent `RunView` bursts into batched `rv.RunViews([...])` calls across Core, Actions, and Angular packages, and document the 5-Rule BizApps Performance & Caching Standard in `CLAUDE.md` and `AGENTS.md`.
- cd8fe7d: Add intra-repo TypeScript path mappings (`tsconfig.json`) and Vitest module aliases (`vitest.config.ts`) across workspace packages so isolated worktree builds and unit tests resolve sibling `@mj-biz-apps/tasks-github-*` packages cleanly.
- 846639e: Complete the limits sweep and runaway-guard resolution across `@mj-biz-apps/tasks-github-*`: add the classified sweep inventory (`reports/limits-sweep-bizapps-tasks-github.csv`), introduce `GitHubTasksLimitsResolver` in `@mj-biz-apps/tasks-github-core` integrating with `@memberjunction/core`'s `LimitsConfigResolver`, route all `RunawayGuard`, `ResourceGuard`, and `Tuning` limits across Core, Actions, and Server through the resolver with safe `ProtocolLimit` clamping and fallback defaults, annotate all retained `ProtocolLimit` constants inline, and upgrade interactive Angular hero panel chips to semantic `<button type="button">` controls with keyboard accessibility.
- Updated dependencies [e70a408]
- Updated dependencies [8032d17]
- Updated dependencies [cd8fe7d]
- Updated dependencies [846639e]
- Updated dependencies [8f45062]
- Updated dependencies [223b429]
- Updated dependencies [9542a76]
  - @mj-biz-apps/tasks-github-entities@7.0.0
  - @mj-biz-apps/tasks-github-core@7.0.0
