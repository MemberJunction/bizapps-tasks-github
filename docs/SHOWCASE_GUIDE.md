# BizApps Tasks — GitHub Extension Showcase Guide (More Cheese / ICF)

This guide walks through **BizApps Tasks — GitHub Extension (`mj-bizapps-tasks-github`)** using the self-contained **International Cheese Federation (ICF) / More Cheese** open-standards engineering dataset (`pnpm run seed:showcase`).

Every screen, GraphQL query, and Chief of Staff AI briefing below is reproducible locally against a standard MemberJunction host using only public-safe `@morecheese.org` personas.

---

## 1. Storyline & Personas

The International Cheese Federation maintains three public open-standards GitHub repositories under the `icf-standards` organization:

| Repository | Import Rule | Purpose |
| --- | --- | --- |
| **`icf-standards/raw-milk-specs`** | `All` | Raw-milk aging tables, `ICF-STD-202` cut-wedge tare calculator, moisture-loss compliance schemas |
| **`icf-standards/batch-passport-schema`** | `All` | GS1 QR batch passport JSON Schema, ISO-17025 lab signatures, EU veterinary certificate gateway |
| **`icf-standards/judging-calibration-kit`** | `AssignedOnly` | Blind-tasting rubric calibration bundles (`EN/FR/IT/JA`) and flavor-wheel scoring schemas |

### ICF Engineering & Governance Personas

| Person | Email | GitHub Login | Role in Showcase |
| --- | --- | --- | --- |
| **Claire Dubois** | `claire.dubois@morecheese.org` | `@claire-dubois-icf` | Managing Director — owns `batch-passport-schema#109` (`APPROVED`, `Passing`) and oversees `ICF-STD-202` WBS rollup |
| **Bianca Fonseca** | `bianca.fonseca@morecheese.org` | `@bianca-fonseca-icf` | Standards & Regulatory Chair — authored `raw-milk-specs#108` (`REVIEW_REQUIRED`, `Passing`) and triages blocked PRs |
| **Marco Bellini** | `marco.bellini@morecheese.org` | `@marco-bellini-icf` | Traceability Architect — working on `batch-passport-schema#110` (`CHANGES_REQUESTED`, `Failing` CI, `Blocked`) |
| **Haruto Yamamoto** | `haruto.yamamoto@morecheese.org` | `@haruto-yamamoto-icf` | Calibration & i18n Maintainer — merged `judging-calibration-kit#105` (`APPROVED`, `Passing`, `Completed`) |

---

## 2. End-to-End Functional Walkthrough

### Journey 1 — Repository Tracking & Sync Governance

Navigate to **Tasks -> `... More` -> GitHub Sync** (`Repositories` tab). Administrators see all tracked repositories, their active sync mode (`ConnectorMirror` zero-rate-limit SQL mirror vs. `GitHubREST`), default branch, last sync timestamp, and per-repository `ImportRule` (`All Issues & PRs`, `Assigned / Requested Only`, or `Labeled Only`).

![GitHub Sync Admin Console — Tracked ICF Repositories](./images/readme/01-github-sync-admin-repositories.png)

### Journey 2 — Self-Service Contributor Identity Mapping

Switch to the **My GitHub Identity** tab. Each MemberJunction user links their BizApps Common `Person` record to their GitHub username (`@claire-dubois-icf`) and optional MJ Vault OAuth credential. Once linked, assigned GitHub issues and pull request review requests automatically create strongly-typed `Primary` and `Reviewer` `TaskAssignment` rows inside BizApps Tasks.

![Self-Service GitHub Identity Mapping](./images/readme/02-github-identity-mappings.png)

### Journey 3 — Unified Work Bus (IS-A `Task` Inheritance)

Open **Tasks -> All Work** and filter by `icf-standards`. Because `GitHubIssueTask` and `GitHubPullRequestTask` inherit directly from `__mj_BizAppsTasks.Task` via shared primary keys (`AutoEnsureOnSave` IS-A), GitHub issues and PRs participate natively in every Tasks filter, Kanban board, Gantt timeline, dependency graph, and 15Five `WorkReport` alongside non-engineering deliverables.

![Unified Work Bus — GitHub Issues & PRs Alongside WBS Deliverables](./images/readme/03-unified-work-bus-github-tasks.png)

### Journey 4 — GitHub Pull Request IS-A Detail & Strict Field Ownership

Open **`[icf-standards/raw-milk-specs#108]`** (`feat(std-202): add cut-wedge tare calculator & 30-day moisture table`). GitHub owns pull-only engineering state (`HeadBranch`, `BaseBranch`, `HeadSHA`, `ReviewDecision`, `ChecksStatus`, `Additions`/`Deletions`), while BizApps Tasks owns human planning fields (`DueAt`, `Priority`, `HoursEstimated`, `ParentID`, `PercentComplete`) — guaranteeing re-syncs never clobber human schedules or WBS links.

![GitHub Pull Request Detail Panel](./images/readme/04-github-pull-request-hero-panel.png)

### Journey 5 — WBS Parent Alignment & Linked Issues

Expand the WBS deliverable **`ICF-STD-202 Global Labeling Rollout & Lab Harmonization`** in **All Work** and click **`[icf-standards/raw-milk-specs#41]`**. Notice how engineering GitHub Issues (`#41`, `#42`) and Pull Requests (`#108`) roll up under the exact same parent deliverable as non-code action items (`Distribute cut-wedge retail compliance kit to 42 national chapters`) and lab validation deliverables.

![GitHub Issue Task Detail & WBS Parent Alignment](./images/readme/05-github-issue-detail-panel.png)

### Journey 6 — Live-LLM Chief of Staff GitHub Copilot

Open **Chat (`/app/chat`)** and ask **Sage** (Chief of Staff equipped with the **`GitHub Tasks & Pull Requests`** skill):

> *"Using the GitHub Tasks & Pull Requests skill, list my open ICF pull requests and any pull requests waiting on my review (include their check statuses). Do not modify any records."*

Sage executes read-only Work Bus queries and synthesizes a live grounded engineering briefing highlighting blocked PR `#110` (`Changes requested`, `Failing` CI), ready-to-merge PR `#109` (`Approved`, `Passing`), and pending review PR `#108` (`Review required`, `Passing`) — with zero record mutations.

![Chief of Staff AI GitHub Copilot Briefing](./images/readme/06-chief-of-staff-github-copilot.png)

---

## 3. Security, Field Ownership & Isolation Model

- **Single-Source Field Ownership (`GitHubFieldOwnershipPolicy`)**:
  - *Pull-only (GitHub-owned)*: `Name`, `Description`, `HeadBranch`, `BaseBranch`, `HeadSHA`, `Additions`, `Deletions`, `State`, `ReviewDecision`, `ChecksStatus`, and synced `TaskAssignment` rows.
  - *Tasks-owned (never overwritten on sync)*: `ParentID`, `DueAt`, `Priority`, `HoursEstimated`, `HoursActual`, `PercentComplete`, `CategoryID`, `READY_FOR_FACTORY`.
  - *Ambient inference (`MJ: Field Suggestions`)*: Candidate planning values parsed from markdown bodies are proposed as reviewable suggestions on SHA-256 `BodyHash` delta — never silently overwriting human schedules.
- **Vault-First Auth (`GitHubVaultAuthResolver`)**: Resolves credentials in strict priority order (3LO OAuth / Repo Credential -> GitHub App RS256 installation JWT -> `MJ: Company Integrations` -> env fallback) without hardcoding tokens in metadata.
- **Webhook Integrity (`MountGitHubWebhookEndpoint`)**: Constant-time HMAC-SHA256 verification over raw UTF-8 request bodies with a 10 MiB payload ceiling.

---

## 4. Reproducible Live Integration Verification Matrix

Run the live verification harness against your local `MJAPI` (`:4135`) and SQL Server instance:

```bash
# 1. Seed (idempotent — safe to re-run repeatedly)
pnpm run seed:showcase

# 2. Run the 3-pillar live integration harness
pnpm run test:integration:live
```

| Check | Pillar | Assertion |
| --- | --- | --- |
| **`L1`** | IS-A CRUD & Shared PK | Creates a linked `GitHubIssueTask` + `GitHubPullRequestTask` and verifies both share exact primary keys in `__mj_BizAppsTasks.Task`. |
| **`L2`** | Field Ownership Invariant | Mutates Tasks-owned `Priority = 'Critical'` on the PR task and verifies pull-only `HeadBranch` and `ChecksStatus` remain untouched. |
| **`L3`** | Clean Teardown | Removes temporary smoke rows cleanly across child and base tables, leaving the showcase dataset spotless. |
| **`R1`** | GraphQL Wire (`Claire`) | Authenticates as `claire.dubois@morecheese.org` over `:4135` GraphQL and verifies tracked repos (`>=3`), identities (`>=4`), issues (`>=4`), and PRs (`>=4`). |
| **`R2`** | GraphQL Wire (`Bianca`) | Authenticates as `bianca.fonseca@morecheese.org` over GraphQL and queries open `REVIEW_REQUIRED` and `Failing` CI pull requests. |
| **`R3`** | Unified Work Bus Rollup | Verifies base `MJ_BizApps_Tasks: Tasks` GraphQL view natively returns all `8` IS-A `[icf-standards/*]` issues and PRs. |
| **`AI1`** | Live-LLM Chief of Staff | Executes `RunAIAgent` (`Chief of Staff` + `GitHub Tasks & Pull Requests` skill) as Claire and verifies grounded citations for PRs `#108`, `#109`, and `#110` with `0` database mutations. |

---

## 5. Refreshing Screenshots

To re-capture all 6 HiDPI screenshots in `docs/images/readme/`, follow [`README_SCREENSHOTS_PLAYBOOK.md`](./README_SCREENSHOTS_PLAYBOOK.md) or run:

```bash
pnpm run seed:showcase
pnpm run screenshots:refresh
```
