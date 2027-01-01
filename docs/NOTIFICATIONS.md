# BizApps Tasks GitHub Extension — Notifications & Unified Inbox Guide

This document describes how **BizApps Tasks — GitHub Extension (`mj-bizapps-tasks-github`)** integrates with MemberJunction's Unified Inbox (`@memberjunction/notifications` / `NotificationEngine`), the `Tasks GitHub: Sync Failed` notification type, all operational failure triggers, admin recipient resolution, deduplication behavior, payload/navigation contracts, and local verification commands.

---

## 1. Overview & Architecture

`bizapps-tasks-github` emits operational failure alerts through a single centralized singleton, **`GitHubSyncNotificationService`** (`packages/Core/src/GitHubSyncNotificationService.ts`), backed exclusively by MemberJunction's **`NotificationEngine`** (`@memberjunction/notifications`) with **zero direct writes** to `MJ: User Notifications`.

Every emitted alert is best-effort and never throws — notification failures are logged via `LogError` so repository sync error returns and GitHub webhook HTTP responses (`401`/`500`) are never disrupted.

```mermaid
flowchart LR
  subgraph Triggers["Failure Triggers (@mj-biz-apps/tasks-github-core & -server)"]
    AUTH["GitHubVaultAuthResolver\n(vault_auth)"]
    FETCH["DefaultGitHubRestRepositoryFetcher\n(vault_auth)"]
    SYNC["GitHubTaskSyncService\n(sync_failed)"]
    WH["GitHubWebhookService\n(webhook_verification, sync_failed)"]
    MW["webhookMiddleware & webhookBootstrap\n(webhook_verification, sync_failed)"]
  end

  subgraph Service["GitHubSyncNotificationService"]
    DEDUP["WeakSet<Error> Dedup\n(Mark/IsGitHubSyncFailureNotified)"]
    RECIP["ResolveRepositoryAdminUserIds()\n(explicit -> env -> roles -> contextUser)"]
    COPY["buildNotificationCopy()\n+ resourceConfiguration & templateData"]
  end

  subgraph MJ["MemberJunction Platform"]
    ENG["NotificationEngine\n(In-App + Preference-Gated Email)"]
    INBOX["Unified Inbox\n(/app/inbox?view=notifications&app=Tasks)"]
    ADMIN["GitHubTasksAdminResource\n(Tasks -> GitHub Sync Console)"]
  end

  AUTH --> DEDUP
  FETCH --> DEDUP
  SYNC --> DEDUP
  WH --> DEDUP
  MW --> DEDUP
  DEDUP --> RECIP --> COPY --> ENG --> INBOX --> ADMIN
```

---

## 2. Notification Types

`bizapps-tasks-github` ships and raises **1 notification type**, defined in `metadata/notification-types/.tasks-github-notification-types.json`. (Task assignment, approval, blocked, overdue, comment, and completion notifications for synced GitHub Issues and PRs are inherited automatically from `bizapps-tasks` via the shared IS-A `Task` base entity.)

| Type Name | Trigger | Recipients | Priority | NeedsAction | Default Channels | Card Driver | Code Location |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **Tasks GitHub: Sync Failed** | Any of three operational failure categories: `vault_auth` (missing/inactive/failed MJ Vault credential or token exchange), `webhook_verification` (missing secret, malformed/missing `X-Hub-Signature-256`, or HMAC mismatch), or `sync_failed` (repository sync, single-item webhook sync, or PR check-status update failure). | Resolved Tasks GitHub repository admins via `ResolveRepositoryAdminUserIds()` (precedence: explicit `adminUserIds` → `GITHUB_SYNC_ADMIN_USER_IDS` env var → active MJ users holding `Administrator` or `Tasks Admin` roles → fallback `contextUser.ID`). | `High` (`DefaultPriority: "High"`, sort `10`) | `true` (`DefaultNeedsAction: true`) | In-App, Email (`DefaultInApp: true`, `DefaultEmail: true`, `DefaultSMS: false`) | Standard (none) | `metadata/notification-types/.tasks-github-notification-types.json`, `packages/Core/src/GitHubSyncNotificationService.ts`, `packages/Core/src/GitHubVaultAuthResolver.ts`, `packages/Core/src/GitHubTaskSyncService.ts`, `packages/Core/src/GitHubWebhookService.ts`, `packages/Server/src/webhookMiddleware.ts`, `packages/Server/src/webhookBootstrap.ts` |

### Metadata Details (`metadata/notification-types/.tasks-github-notification-types.json`)

- **Primary Key ID**: `D2DA7B81-6A37-4DCF-90E8-7B7A56AC35AC`
- **`AllowUserPreference`**: `true`
- **`AutoExpireDays`**: `30`
- **`Icon` / `Color`**: `fa-brands fa-github` / `#D32F2F`
- **`WrapInBrandKit`**: `true`
- **`EmailTemplateID` / `SMSTemplateID`**: `null` / `null` (uses MJ `NotificationEngine` default branded email rendering with `title`, `message`, and structured `templateData`)

---

## 3. App-Specific Deep Dives

### 3.1 Complete Failure Trigger Matrix

Every failure path passes a typed `failureCategory: 'vault_auth' | 'webhook_verification' | 'sync_failed'` into `GitHubSyncNotificationService.Instance.NotifySyncFailed(...)`:

| Failure Category | Trigger Condition | Emitter Location | Title Pattern |
| --- | --- | --- | --- |
| **`vault_auth`** | Explicit Vault credential ID not found or inactive, or default Vault credential fails and no fallback resolves (`failureNotes.length > 0`). | `packages/Core/src/GitHubVaultAuthResolver.ts` (`ResolveGitHubVaultAuth`) | `GitHub vault authentication failed` *(or `... (<owner>/<repo>)`)* |
| **`vault_auth`** | Exception thrown during Vault resolution, allowlist enforcement (`GitHubRepoNotAllowedError`), or GitHub App RS256 JWT / installation token exchange. | `packages/Core/src/GitHubVaultAuthResolver.ts` (`ResolveGitHubVaultAuth` `catch`) | `GitHub vault authentication failed` *(or `... (<owner>/<repo>)`)* |
| **`vault_auth`** | `DefaultGitHubRestRepositoryFetcher.FetchRepositoryItems` receives `null` / empty token from `ResolveGitHubVaultAuth`. | `packages/Core/src/GitHubTaskSyncService.ts` (`DefaultGitHubRestRepositoryFetcher.FetchRepositoryItems`) | `GitHub vault authentication failed (<owner>/<repo>)` |
| **`webhook_verification`** | `webhookSecret` is empty/unconfigured (fail-closed rejection) or `X-Hub-Signature-256` fails constant-time HMAC-SHA256 verification inside `HandleWebhook`. | `packages/Core/src/GitHubWebhookService.ts` (`GitHubWebhookService.HandleWebhook`) | `GitHub webhook verification failed` *(or `... (<owner>/<repo>)`)* |
| **`webhook_verification`** | Missing/non-`sha256=` signature header, failed immediate secret check, missing Vault/env secret, or failed Vault secret verification before `HandleWebhook` is called (HTTP `401`). | `packages/Server/src/webhookMiddleware.ts` (`createGitHubTasksWebhookHandler`), `packages/Server/src/webhookBootstrap.ts` (`MountGitHubWebhookEndpoint`) | `GitHub webhook verification failed` *(or `... (<owner>/<repo>)`)* |
| **`sync_failed`** | Engine/reference context load failure in `SyncRepositories` (explicitly excluding `"not found"` errors for an invalid `repositoryId` lookup), per-repository sync failure, `SyncSingleItem` failure, or `UpdatePullRequestChecksStatus` failure. | `packages/Core/src/GitHubTaskSyncService.ts` (`SyncRepositories`, `SyncSingleItem`, `UpdatePullRequestChecksStatus`) | `GitHub repository sync failed` *(or `... (<owner>/<repo>)`)* |
| **`sync_failed`** | Unhandled exception while processing a verified webhook delivery in `HandleWebhook` or in Express middleware/bootstrap catch blocks (HTTP `500`). | `packages/Core/src/GitHubWebhookService.ts` (`HandleWebhook` `catch`), `packages/Server/src/webhookMiddleware.ts`, `packages/Server/src/webhookBootstrap.ts` | `GitHub repository sync failed` *(or `... (<owner>/<repo>)`)* |

> **Repository extraction on unverified webhooks**: Even when HMAC verification rejects a raw webhook payload, `ExtractRepositoryFullNameFromRawWebhookPayload(rawPayload)` performs a safe, non-throwing best-effort JSON parse of `repository.full_name` (or `repository.owner.login` + `repository.name`) so the admin alert identifies which repository's webhook secret is misconfigured. If `repositoryId` is omitted and `GitHubTasksEngineBase.Instance.Loaded` is true, `NotifySyncFailed` also resolves `repositoryId` via `RepositoryByFullName(repoLabel)`.

### 3.2 Admin Recipient Resolution (`ResolveRepositoryAdminUserIds`)

`GitHubSyncNotificationService.Instance.ResolveRepositoryAdminUserIds()` resolves recipients in strict 4-step precedence:

1. **Explicit `adminUserIds`**: Validated, deduplicated UUIDs passed directly in `GitHubSyncFailureNotificationInput.adminUserIds`.
2. **`GITHUB_SYNC_ADMIN_USER_IDS` env var**: Delimited by whitespace, commas, or semicolons (`[\s,;]+`), validated as UUIDs and deduplicated.
3. **Active MJ Admin Role Holders**: Two-step `RunView` (`ResultType: 'simple'`, `MaxRows: 100`):
   - Queries `MJ: User Roles` where `Role IN ('Administrator', 'Tasks Admin')` (`GITHUB_SYNC_ADMIN_ROLE_NAMES`).
   - Filters to active users via `MJ: Users` where `ID IN (...) AND IsActive = 1` (retaining validated role-holder UUIDs if `MJ: Users` cannot be read).
4. **Fallback**: `[contextUser.ID]` if `contextUser.ID` is a valid UUID (requires `contextUser` to be present; if `contextUser` is missing, `NotifySyncFailed` returns `0` cleanly).

### 3.3 Payload & Explorer Navigation Details

Each `NotificationEngine.SendNotification` call carries `ExtendedSendNotificationParams`:

```ts
{
    userId,
    typeNameOrId: 'Tasks GitHub: Sync Failed',
    title,                                           // Category + optional "(owner/repo)"
    message,                                         // Actionable summary (error truncated to 500 chars)
    priority: 'High',
    needsAction: true,
    resourceEntityName: 'MJ_BizApps_Tasks_GitHub: Git Hub Repositories',
    resourceRecordId: resolvedRepoId ?? undefined,   // Repository UUID when known
    sourceApplicationId: '22541055-8ED4-4850-8ACD-E5EE1887B15B', // Tasks OpenApp ID
    resourceConfiguration: {
        type: 'Custom',
        driverClass: 'GitHubTasksAdminResource',     // Opens Tasks -> GitHub Sync console
        failureCategory,                             // 'vault_auth' | 'webhook_verification' | 'sync_failed'
        repositoryId,
        repositoryFullName,
        credentialId,
        eventName,
        deliveryId,
    },
    templateData: {
        failureCategory,
        repositoryId,
        repositoryFullName,
        credentialId,
        eventName,
        deliveryId,
        errorMessage,                                // Whitespace-collapsed, max 500 chars
    },
}
```

- Because `GitHubTasksAdminResource` is mounted as a custom nav item inside the **Tasks** application (`metadata/tasks-nav-items/.tasks-github-sync-nav-item.json`, `DriverClass: "GitHubTasksAdminResource"`), setting `sourceApplicationId` to `TASKS_APPLICATION_ID` groups sync failure alerts under **Tasks** in Unified Inbox and routes directly to the **GitHub Sync** administration console.

---

## 4. Deduplication Rules & Internal vs. External Boundary

### Deduplication & Cooldown Behavior

| Mechanism | Scope | Behavior | Code Location |
| --- | --- | --- | --- |
| **Error-instance propagation dedup (`WeakSet<Error>`)** | Nested catch blocks within a single call stack | `MarkGitHubSyncFailureNotified(err)` / `IsGitHubSyncFailureNotified(err)` records reported `Error` instances in a module-level `WeakSet<Error>`. When an inner failure (e.g., `ResolveGitHubVaultAuth`, `DefaultGitHubRestRepositoryFetcher`, or `SyncSingleItem`) emits a notification and re-throws, outer wrappers (`SyncRepositories`, `GitHubWebhookService.HandleWebhook`, `webhookMiddleware`, `webhookBootstrap`) detect `IsGitHubSyncFailureNotified(err) === true` and skip emitting a duplicate notification. | `packages/Core/src/GitHubSyncNotificationService.ts` |
| **Recipient UUID deduplication** | Multi-role / env overlap | `deduplicateValidUserIds()` normalizes UUIDs via `NormalizeUUID()` so an admin holding both `Administrator` and `Tasks Admin` roles (or listed twice in `GITHUB_SYNC_ADMIN_USER_IDS`) receives exactly one notification per failure. | `packages/Core/src/GitHubSyncNotificationService.ts` |
| **Verified webhook delivery ID dedup** | Repeated GitHub webhook deliveries | `GitHubWebhookService._processedDeliveries` suppresses duplicate `X-GitHub-Delivery` replays once a delivery has been verified and processed. | `packages/Core/src/GitHubWebhookService.ts` |
| **Explicitly excluded non-failure lookup** | `SyncRepositories` | Passing an unknown `repositoryId` (`GitHubRepository '...' not found`) does **not** emit a `sync_failed` alert. | `packages/Core/src/GitHubTaskSyncService.ts` |
| **Cooldown / rate-limit note** | Repeated distinct failures | `GitHubSyncNotificationService` currently implements **per-error-instance and per-recipient deduplication only** — there is **no time-based cooldown window** throttling repeated distinct failures (for example, repeated invalid-signature `401` webhook probes or repeated failing scheduled sync runs will each emit a notification). If high-frequency external webhook probes are exposed publicly, protect the webhook endpoint with WAF/rate-limiting or add a cooldown guard. | `packages/Core/src/GitHubSyncNotificationService.ts` |

### Internal (`NotificationEngine`) vs. External (`CommunicationEngine`) Boundary

- **Internal MJ Users Only (`NotificationEngine`)**: `bizapps-tasks-github` sends **100%** of its notifications through `@memberjunction/notifications` (`NotificationEngine`) to internal MJ repository administrators.
- **No External `CommunicationEngine` Usage**: This app does **not** import or call `@memberjunction/communication-engine`. Email delivery for `Tasks GitHub: Sync Failed` is handled entirely by `NotificationEngine` according to `DefaultEmail: true` and each admin user's MJ Notification Preferences.

---

## 5. Testing & Verification in MJ Explorer

### 5.1 Sync & Verify Notification Metadata

```bash
# Push the Tasks GitHub notification type metadata
mj sync push --dir=metadata --include=notification-types
```

In MJ Explorer, open **Admin → User Notification Types** and verify:
- **`Tasks GitHub: Sync Failed`** (`ID: D2DA7B81-6A37-4DCF-90E8-7B7A56AC35AC`) is present with `DefaultInApp = true`, `DefaultEmail = true`, `DefaultSMS = false`, `AllowUserPreference = true`, `DefaultPriority = 'High'`, `DefaultNeedsAction = true`, `Icon = 'fa-brands fa-github'`, `Color = '#D32F2F'`, `AutoExpireDays = 30`, and `WrapInBrandKit = true`.

### 5.2 Verify in Unified Inbox UI

1. **Trigger a `vault_auth` failure**: Point a tracked repository sync (`TasksGitHub.SyncRepositoryTasks`) at an inactive/missing Vault credential (with no `GITHUB_TOKEN` fallback), or invoke `ResolveGitHubVaultAuth` against a disallowed repository.
2. **Trigger a `webhook_verification` failure**: `POST` a test JSON payload containing `{ "repository": { "full_name": "owner/repo" } }` with an invalid `X-Hub-Signature-256: sha256=0000...` header to `POST /webhooks/github/tasks` (or `POST /webhooks/github` if mounted via `MountGitHubWebhookEndpoint`). Confirm HTTP `401` is returned.
3. **Inspect Unified Inbox**: Sign in as an active `Administrator` or `Tasks Admin` user (or a user listed in `GITHUB_SYNC_ADMIN_USER_IDS`) and open `/app/inbox?view=notifications&app=Tasks`.
   - Confirm **`Tasks GitHub: Sync Failed`** appears under **Needs you** with high priority, the GitHub icon (`fa-brands fa-github`), repository label, and sanitized failure details.
   - Click the notification to verify navigation opens the **GitHub Sync** admin console (`GitHubTasksAdminResource`).

### 5.3 Local Unit Test Commands

Run the notification and webhook failure test suites from the repository root:

```bash
# Core notification service, Vault auth, Sync service & Webhook service notification tests
pnpm --filter @mj-biz-apps/tasks-github-core exec vitest run src/__tests__/GitHubSyncNotifications.test.ts

# Server webhook middleware & bootstrap notification tests
pnpm --filter @mj-biz-apps/tasks-github-server exec vitest run \
  src/__tests__/webhookMiddleware.test.ts \
  src/__tests__/webhookBootstrap.test.ts

# Full workspace test suite
pnpm run test
```
