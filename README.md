<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://github.com/MemberJunction/MJ/raw/main/MJ_logo_dark.png">
    <source media="(prefers-color-scheme: light)" srcset="https://github.com/MemberJunction/MJ/raw/main/MJ_logo.webp">
    <img alt="MemberJunction" src="https://github.com/MemberJunction/MJ/raw/main/MJ_logo.webp" width="220">
  </picture>
</p>

<h1 align="center">BizApps Tasks &mdash; GitHub Extension</h1>

<p align="center">
  <strong>Strongly-typed GitHub Issues &amp; Pull Requests as first-class IS-A tasks on the <a href="https://github.com/MemberJunction/MJ">MemberJunction</a> Work Bus</strong>
</p>

<p align="center">
  <a href="#feature-tour">Feature Tour</a> &middot;
  <a href="./docs/SHOWCASE_GUIDE.md">Showcase Guide</a> &middot;
  <a href="#installation">Install</a> &middot;
  <a href="#architecture--data-flow">Architecture</a> &middot;
  <a href="#strict-field-ownership-model">Field Ownership</a> &middot;
  <a href="#pilot-webhook-bootstrap">Webhooks</a> &middot;
  <a href="#showcase-seeding-testing--screenshot-refresh">Testing &amp; Showcase</a>
</p>

<p align="center">
  <img alt="MJ Version" src="https://img.shields.io/badge/MemberJunction-6.3%2B-blue?style=flat-square" />
  <img alt="Angular" src="https://img.shields.io/badge/Angular-21-DD0031?style=flat-square&logo=angular&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.9-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="Databases" src="https://img.shields.io/badge/SQL_Server_%26_PostgreSQL-Dual_Dialect-336791?style=flat-square" />
  <a href="./LICENSE"><img alt="License: BUSL-1.1" src="https://img.shields.io/badge/License-BUSL--1.1-green?style=flat-square" /></a>
</p>

<p align="center">
  <img src="./docs/images/readme/01-github-sync-admin-repositories.png" alt="BizApps Tasks GitHub Extension — GitHub Sync Admin Console tracking ICF Open-Standards Repositories" width="100%" />
</p>

> **Explore the complete walkthrough:** Read the **[More Cheese / International Cheese Federation Showcase Guide](./docs/SHOWCASE_GUIDE.md)** for the end-to-end engineering & governance journeys, security & ownership model, Chief of Staff AI prompts, and live integration test matrix.

---

## Why BizApps Tasks — GitHub Extension?

Engineering work lives in GitHub Issues and Pull Requests, while cross-functional planning, WBS rollups, OKRs, effort estimates, due dates, 15Five status reporting, and autonomous agent orchestration live in [**BizApps Tasks**](https://github.com/MemberJunction/bizapps-tasks). Traditional two-way sync bridges fail because GitHub webhooks overwrite human planning fields or stale database edits clobber live PR titles, reviews, and CI check states.

**BizApps Tasks — GitHub Extension (`mj-bizapps-tasks-github`)** solves this cleanly as a **MemberJunction Open App**:

1. **True IS-A `Task` Subtypes (`AutoEnsureOnSave`)** — `GitHubIssueTask` and `GitHubPullRequestTask` extend `__mj_BizAppsTasks.Task` directly via MemberJunction's declarative `SubtypeSelector`, sharing primary keys and participating natively in every Tasks dashboard, Kanban board, Gantt chart, dependency graph, and 15Five `WorkReport`.
2. **Conflict-Free Field Ownership** — GitHub owns code/review state (pull-only); BizApps Tasks owns human planning state (`DueAt`, `HoursEstimated`, `ParentID`, `Priority`, `CategoryID`, `READY_FOR_FACTORY`) and never loses data on re-sync.
3. **Human-Verified Ambient Planning Inference** — When an issue or PR body changes, candidate planning values are proposed as `MJ: Field Suggestions` chips rather than silently mutating human schedules.
4. **Zero-Rate-Limit Local Mirror + Live Webhooks** — Seamlessly reads from `@memberjunction/connector-github` local database mirrors (`ConnectorMirror`) when configured, falls back to authenticated GitHub REST (`GitHubREST` — GitHub.com and GitHub Enterprise Server), and processes real-time HMAC-SHA256 webhooks via a 1-line Express bootstrap.
5. **AI Chief of Staff GitHub Copilot** — Ships the **`GitHub Tasks & Pull Requests`** skill so your Chief of Staff summarizes open PRs, failing checks, and review queues directly from the unified Work Bus without mutating records.

---

## Feature Tour

All screenshots below are captured directly from a live MemberJunction host seeded with the public-safe **International Cheese Federation (ICF) / More Cheese** open-standards dataset (`pnpm run seed:showcase`).

### 1. Repository Sync Console & Import Governance

Track repositories across GitHub.com or GitHub Enterprise Server, inspect `ConnectorMirror` vs. `GitHubREST` source badges, configure per-repo import rules (`All Issues & PRs`, `Assigned / Requested Only`, `Labeled Only`), and trigger on-demand reconciliations.

![GitHub Sync Admin Console — Tracked ICF Repositories](./docs/images/readme/01-github-sync-admin-repositories.png)

### 2. Self-Service Contributor Identity Mapping

Users map their own `MJ_BizApps_Common: People` record to their GitHub username (`@claire-dubois-icf`) and MJ Vault / OAuth credential mode so assigned issues and PR review requests automatically generate `Primary` and `Reviewer` `TaskAssignment` rows.

![Self-Service GitHub Identity Mapping](./docs/images/readme/02-github-identity-mappings.png)

### 3. Unified Work Bus — GitHub Issues & PRs Alongside WBS Deliverables

Because GitHub Issues and Pull Requests are true IS-A `Task` children, they appear natively in **All Work**, **My Work**, Kanban boards, Gantt timelines, and 15Five work reports with full priority, completion, assignee, and due-date rollups.

![Unified Work Bus — GitHub Issues & Pull Requests](./docs/images/readme/03-unified-work-bus-github-tasks.png)

### 4. IS-A GitHub Pull Request Record & Branch / CI / Review Telemetry

Inspect Pull Request branch lineage, `+Additions / -Deletions` diff stats, `ReviewDecision`, `ChecksStatus`, external GitHub deep links, and base `Task` planning fields in a single shared-PK record view.

![GitHub Pull Request Detail Panel](./docs/images/readme/04-github-pull-request-hero-panel.png)

### 5. WBS Parent Alignment & Linked Issue Inspector

Nest GitHub Issues and Pull Requests directly beneath executive WBS deliverables (such as `ICF-STD-202 Global Labeling Rollout & Lab Harmonization`) alongside regulatory action items and lab validation workstreams.

![GitHub Issue Task Detail & WBS Parent Alignment](./docs/images/readme/05-github-issue-detail-panel.png)

### 6. Live-LLM Chief of Staff GitHub Copilot

Ask **Sage** (Chief of Staff equipped with the **`GitHub Tasks & Pull Requests`** skill) for a morning engineering review briefing — grounded in live PR review states, CI check statuses, and priorities with zero unintended mutations.

![Chief of Staff AI GitHub Copilot Briefing](./docs/images/readme/06-chief-of-staff-github-copilot.png)

---

## Installation

Install into any MemberJunction environment using the [MJ CLI](https://github.com/MemberJunction/MJ/tree/main/packages/MJCLI):

```bash
mj app install https://github.com/MemberJunction/bizapps-tasks-github
```

This single command:

1. Reads [`mj-app.json`](./mj-app.json) and verifies platform compatibility
2. Ensures upstream Open App dependencies ([`mj-bizapps-common`](https://github.com/MemberJunction/bizapps-common) and [`mj-bizapps-tasks`](https://github.com/MemberJunction/bizapps-tasks)) are installed
3. Creates the `__mj_BizAppsTasksGitHub` schema (SQL Server or PostgreSQL) and runs Skyway migrations
4. Syncs `GITHUB_ISSUE` / `GITHUB_PR` `TaskType` definitions, lifecycle statuses, actions, Chief of Staff skills, and the **GitHub Sync** navigation item
5. Registers `@mj-biz-apps/tasks-github-server` (`LoadBizAppsTasksGitHubServer`) in MJAPI and `@mj-biz-apps/tasks-github-ng` (`LoadBizAppsTasksGitHubClient`) in MJExplorer

### App Lifecycle Commands

```bash
mj app list                              # List installed Open Apps
mj app info mj-bizapps-tasks-github      # Inspect version, schema, and packages
mj app upgrade mj-bizapps-tasks-github   # Upgrade to the latest release
mj app disable mj-bizapps-tasks-github   # Temporarily disable server & UI hooks
mj app enable mj-bizapps-tasks-github    # Re-enable
mj app remove mj-bizapps-tasks-github    # Uninstall cleanly via teardown scripts
```

---

## Architecture & Data Flow

### End-to-End Ingestion, Vault Auth & Field Suggestion Pipeline

```mermaid
flowchart LR
    subgraph GitHub["GitHub.com / GitHub Enterprise Server"]
        WH["Real-Time Webhooks (Issues, PRs, Reviews, Check Suites)"]
        API["GitHub REST API v3 (RFC 5988 Paginated)"]
    end

    subgraph Mirror["Optional MJ Connector Mirror"]
        CG["@memberjunction/connector-github Local SQL Mirror"]
    end

    subgraph Vault["MJ Credential Engine (Vault)"]
        CRED["GitHub App RS256 JWT -> 3LO OAuth -> CompanyIntegration -> PAT"]
    end

    subgraph Core["@mj-biz-apps/tasks-github-core & -server"]
        BOOT["MountGitHubWebhookEndpoint (HMAC-SHA256 + Raw Stream Guard)"]
        SYNC["GitHubTaskSyncService (SourceMode: Auto | ConnectorMirror | GitHubREST)"]
        OWN["GitHubFieldOwnershipPolicy (Pull-Only vs Tasks-Owned Guard)"]
        INF["GitHubTaskInferenceService (SHA-256 BodyHash Delta)"]
    end

    subgraph Data["MemberJunction Work Bus"]
        TASK["__mj_BizAppsTasks.Task (Base IS-A Parent)"]
        ISS["__mj_BizAppsTasksGitHub.GitHubIssueTask"]
        PR["__mj_BizAppsTasksGitHub.GitHubPullRequestTask"]
        FS["MJ: Field Suggestions (Outcome: Pending / Superseded)"]
    end

    WH --> BOOT --> SYNC
    CG --> SYNC
    API --> SYNC
    CRED --> SYNC
    SYNC --> OWN --> TASK
    TASK --> ISS
    TASK --> PR
    SYNC --> INF --> FS
```

### IS-A Entity & Identity Model (`__mj_BizAppsTasksGitHub`)

```mermaid
flowchart TD
    P["__mj_BizAppsCommon.Person"] -->|"1 : N"| IDN["GitHubIdentity (GitHubLogin, GitHubUserID, OAuthTokenCredentialID)"]
    CI["__mj.CompanyIntegration"] -->|"0..1 : N"| REPO["GitHubRepository (Owner, Name, ImportRule, IsTracked, ApiBaseUrl)"]
    BT["__mj_BizAppsTasks.Task (TypeID: GITHUB_ISSUE | GITHUB_PR)"]
    BT ===|"IS-A Shared PK (ID)"| GIT_ISS["GitHubIssueTask (#IssueNumber, IssueState, MilestoneDueAt, HtmlUrl)"]
    BT ===|"IS-A Shared PK (ID)"| GIT_PR["GitHubPullRequestTask (#PRNumber, PRState, IsDraft, ReviewDecision, ChecksStatus, HeadSHA)"]
    REPO -->|"1 : N"| GIT_ISS
    REPO -->|"1 : N"| GIT_PR
    IDN -.->|"Resolves Assignees & Reviewers"| BT
```

---

## Strict Field Ownership Model

Instead of fragile bidirectional conflict resolution, every field has a single authoritative owner enforced by `GitHubFieldOwnershipPolicy`:

| Ownership Tier | Fields | Sync & Mutation Behavior |
| --- | --- | --- |
| **GitHub-Owned (Pull-Only)** | `Task.Name` (title), `Task.Description` (body), GitHub lifecycle status (`OPEN`, `IN_PROGRESS`, `COMPLETED`, `NOT_PLANNED`, `DRAFT`, `REVIEW_REQUIRED`, `CHANGES_REQUESTED`, `APPROVED`, `MERGED`, `CLOSED`), labels, branches, `HeadSHA`, `Additions` / `Deletions`, and `TaskAssignment` (`Primary` / `Reviewer` mapped via `GitHubIdentity`) | Updated deterministically from GitHub webhooks and repository sync runs. Locked against silent local drift. |
| **Advisory UI Projections** | `GitHubPullRequestTask.ChecksStatus`, `GitHubPullRequestTask.ReviewDecision` | Refreshed on `check_suite`, `check_run`, and `pull_request_review` events via GitHub REST (with a bounded 5,000-entry offline LRU fallback). Designed for fast dashboard filtering — downstream merge gates (`bizapps-software-factory`) always re-verify live GitHub check runs and reviews at merge time. |
| **Tasks-Owned (Human & Factory Planning)** | `DueAt`, `HoursEstimated`, `HoursActual`, `ParentID` (OKR / parent initiative), `Priority`, `CategoryID`, `PercentComplete`, and `READY_FOR_FACTORY` | **Never overwritten** when GitHub re-syncs an Issue or PR. |
| **Ambient `MJ: Field Suggestions`** | Candidate `DueAt`, `HoursEstimated`, `ParentID`, `Priority`, `CategoryID` parsed from Issue/PR markdown | Emitted only when `BodyHash` (SHA-256) changes. Humans accept or dismiss suggestions in one click inside Tasks. Authoritative GitHub `MilestoneDueAt` automatically marks pending `DueAt` suggestions as `Outcome = 'Superseded'`. |

---

## Dual-Mode Sync & MJ Vault Authentication

### `ConnectorMirror` + `GitHubREST` Auto-Selection

`GitHubTaskSyncService` supports three `SourceMode` strategies:

- **`Auto` (Default)** — Inspects `GitHubRepository.CompanyIntegrationID` for active `@memberjunction/connector-github` `MJ: Company Integration Entity Maps`. When present, issues/PRs are reconciled directly from the local SQL mirror with **zero GitHub API rate-limit consumption**; otherwise, seamlessly falls back to `GitHubREST`.
- **`ConnectorMirror`** — Forces local database mirror reads via `ConnectorGitHubMirrorRepositoryFetcher`.
- **`GitHubREST`** — Queries GitHub.com or GitHub Enterprise Server (`ApiBaseUrl`) directly with RFC 5988 `Link` header pagination and transient `429`/`5xx` retry backoff.

### MJ Vault Credential Resolution Chain

`GitHubVaultAuthResolver` resolves tokens securely through `@memberjunction/credentials` (`CredentialEngine`) without hardcoding environment secrets:

1. **Explicit Repository / Identity Credential** (`OAuthTokenCredentialID` 3LO token or repository-scoped Vault credential)
2. **GitHub App Installation Token** (RS256 JWT signing + in-memory installation token cache with automatic pre-expiry refresh)
3. **`MJ: Company Integrations` Linked Credential**
4. **Environment Fallback** (`GITHUB_TOKEN` / `GH_TOKEN`) for local development and CI

---

## Package Topology

| Package | NPM Name | Role & Key Exports |
| --- | --- | --- |
| **Entities** | `@mj-biz-apps/tasks-github-entities` | CodeGen-generated entity subclasses, Zod schemas, and `GitHubTasksEngineBase` (`BaseEngine` cache) |
| **Core** | `@mj-biz-apps/tasks-github-core` | `GitHubFieldOwnershipPolicy`, `GitHubTaskSyncService`, `ConnectorGitHubMirrorRepositoryFetcher`, `GitHubVaultAuthResolver`, `GitHubTaskInferenceService`, `GitHubWebhookService` |
| **Actions** | `@mj-biz-apps/tasks-github-actions` | `TasksGitHub.SyncRepositoryTasks`, `TasksGitHub.HandleWebhook`, `TasksGitHub.InferTaskFields`, and Chief of Staff GitHub actions |
| **Server** | `@mj-biz-apps/tasks-github-server` | TypeGraphQL resolvers, `LoadBizAppsTasksGitHubServer()`, `createGitHubTasksWebhookHandler()`, and 1-line `MountGitHubWebhookEndpoint()` |
| **Angular** | `@mj-biz-apps/tasks-github-ng` | `LoadBizAppsTasksGitHubClient()`, `TasksGitHubAngularModule`, `GitHubTasksAdminResource`, `GitHubWorkPanelComponent`, `GitHubTaskDetailBadgeComponent`, pluggable widgets (`GitHubSyncHealthWidgetComponent`, `GitHubLinkedWorkWidgetComponent`), and generated IS-A form panels |
| **Integration Tests** | `@mj-biz-apps/tasks-github-integration-tests` | Live-DB verification suite (`github-tasks-extension`: `GH1`–`GH3`) |

### Pluggable Dashboard Widgets

`@mj-biz-apps/tasks-github-ng` also exports two compiled Angular dashboard widgets registered with `@RegisterClass(BaseDashboardPart, ...)` and retained in `LoadBizAppsTasksGitHubClient()` for `@memberjunction/ng-dashboard-viewer` (`DiscoverCompiledWidgets(BaseDashboardPart)`):

| Widget Component | Registration Key | Supported Surfaces | Highlights |
| --- | --- | --- | --- |
| `GitHubSyncHealthWidgetComponent` | `TasksGitHubSyncHealthWidget` | `home`, `dashboard`, `tray`, `desktop-widget` | Tracked repository counts, `ConnectorMirror` vs. `GitHubREST` transport status, and webhook health using `<mj-surface>`, `<mj-card>`, `<mj-stat-tile>`, and `<mj-badge>` |
| `GitHubLinkedWorkWidgetComponent` | `TasksGitHubLinkedWorkWidget` | `home`, `dashboard`, `mobile` | Filterable PR & Issue task feed with state, CI check, and review badges using `<mj-card>`, `<mj-row>`, and `<mj-badge>` |

---

## Pilot Webhook Bootstrap

Mount real-time GitHub webhook ingestion into any Express-compatible MJAPI host in a single line — no custom raw-body middleware required:

```typescript
import express from 'express';
import { MountGitHubWebhookEndpoint } from '@mj-biz-apps/tasks-github-server';

const app = express();

// Exposes:
//   POST /webhooks/github        (raw UTF-8 stream/buffer assembly + 10 MiB guard + HMAC-SHA256 verification)
//   GET  /webhooks/github/health (readiness probe: { status: 'ok', endpoint, secretConfigured })
MountGitHubWebhookEndpoint(app, {
    path: '/webhooks/github',
    autoProcessDelivery: true,
});
```

---

## Showcase Seeding, Testing & Screenshot Refresh

This repository ships a self-contained **More Cheese / International Cheese Federation** dataset, live 3-pillar integration harness, and deterministic Playwright HiDPI screenshot pipeline:

```bash
# Install dependencies & build all 6 workspace packages
pnpm install --frozen-lockfile
pnpm run build:packages

# Run all Vitest unit test suites across all 6 packages
pnpm run test

# Seed (or idempotently refresh) the More Cheese ICF showcase dataset
pnpm run seed:showcase

# Execute the 3-pillar live integration suite (IS-A CRUD + GraphQL wire + live-LLM Chief of Staff)
pnpm run test:integration:live

# Deterministically regenerate all 6 HiDPI README screenshots
pnpm run screenshots:refresh
```

### Further Documentation

- **[Notifications & Unified Inbox Guide](./docs/NOTIFICATIONS.md)** — `Tasks GitHub: Sync Failed` metadata, Vault/sync/webhook failure triggers, admin recipient resolution, deduplication rules, and Unified Inbox verification
- **[Built-In Views Guide](./docs/BUILT_IN_VIEWS.md)** — Catalog of 3 out-of-the-box Kanban, Review/CI Console, and Repository Portfolio views with stable deep links & admin governance
- **[More Cheese / ICF Showcase Guide](./docs/SHOWCASE_GUIDE.md)** — Full functional walkthrough, personas, security/ownership model, and live test matrix
- **[README Screenshot Refresh Playbook](./docs/README_SCREENSHOTS_PLAYBOOK.md)** — Deterministic capture checklist & reusable agent skill (`.claude/skills/refresh-readme-screenshots/SKILL.md`)
- **[GitHub Tasks Sync, Webhooks & Field Ownership Guide](./guides/GITHUB_TASKS_SYNC_AND_OWNERSHIP_GUIDE.md)** — Deep-dive sync and webhook reference

---

## License

Business Source License 1.1 — see [LICENSE](./LICENSE) for details.

---

<p align="center">
  Built on <a href="https://github.com/MemberJunction/MJ">MemberJunction</a> &mdash; the metadata-driven AI &amp; application platform.
</p>
