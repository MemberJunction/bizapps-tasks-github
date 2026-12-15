# BizApps Tasks — GitHub Extension README Screenshot Refresh Playbook

This playbook describes how to deterministically regenerate all **6** HiDPI (`1440×900 @2x`) marketing screenshots in `docs/images/readme/` using the self-contained **More Cheese / International Cheese Federation (ICF)** open-standards showcase dataset.

---

## Prerequisites

1. A running MemberJunction host with `MJAPI` (default `http://localhost:4135`) and `MJExplorer` (default `http://localhost:4205`) connected to a database where `bizapps-common`, `bizapps-tasks`, and `bizapps-tasks-github` migrations and metadata have been applied.
2. Dev-auth presenter auto-login configured to **`claire.dubois@morecheese.org`** (*Claire Dubois*, Managing Director, International Cheese Federation — avatar initials `CD`).
3. `playwright-cli` available on `PATH` (or in `~/.nvm/versions/node/*/bin`) and an active AI vendor API key configured on `MJAPI` for shot `06` (live-LLM Chief of Staff GitHub copilot briefing).

---

## Two-Command Refresh Workflow

```bash
# 1. Seed (or idempotently refresh) the More Cheese ICF GitHub showcase dataset
pnpm run seed:showcase

# 2. Capture all 6 HiDPI screenshots (0 console errors enforced, PNG optimization included)
pnpm run screenshots:refresh
```

### Useful Options

```bash
# Capture only specific shot numbers (e.g., after a UI change)
node scripts/capture-readme-screenshots.mjs --only=3,4

# Skip the live-LLM chat capture (shot 06) when iterating offline
node scripts/capture-readme-screenshots.mjs --skip-chat-llm

# Override host URLs or Playwright session name
EXPLORER_URL=http://localhost:4205 PW_SESSION=my-session pnpm run screenshots:refresh
```

---

## Shot Inventory (`docs/images/readme/`)

| # | Filename | Surface | What to Verify |
| --- | --- | --- | --- |
| `01` | `01-github-sync-admin-repositories.png` | Tasks -> `... More` -> `GitHub Sync` (`Repositories`) | 3 tracked `icf-standards/*` repo cards (`batch-passport-schema`, `judging-calibration-kit`, `raw-milk-specs`), `@claire-dubois-icf` pill, import rules (`All Issues & PRs`, `Assigned / Requested Only`). |
| `02` | `02-github-identity-mappings.png` | `GitHub Sync` -> `My GitHub Identity` tab | Self-service identity link showing `Claire Dubois (claire.dubois@morecheese.org)` bound to `@claire-dubois-icf` + Vault/OAuth credential mode. |
| `03` | `03-unified-work-bus-github-tasks.png` | Tasks -> `All Work` filtered to `icf-standards` | Unified Work Bus showing `GITHUB PULL REQUEST` and `GITHUB ISSUE` rows side-by-side with priorities, assignees, completion bars, and clean KPI header (no stray search popovers). |
| `04` | `04-github-pull-request-hero-panel.png` | IS-A `GitHubPullRequestTask` record (`raw-milk-specs#108`) | Pull request form / detail view showing branch metadata, review decision, checks status, and IS-A lineage to base `Task`. |
| `05` | `05-github-issue-detail-panel.png` | Tasks -> `All Work` WBS parent `ICF-STD-202` + Task Inspector (`raw-milk-specs#41`) | WBS parent `ICF-STD-202 Global Labeling Rollout & Lab Harmonization` expanded with child `GITHUB ISSUE` / `GITHUB PULL REQUEST` tasks and open Task Inspector drawer. |
| `06` | `06-chief-of-staff-github-copilot.png` | `/app/chat` — Chief of Staff (`Sage`) | Live-LLM grounded summary listing PR `#110` (`Changes requested` / `Failing`), PR `#109` (`Approved` / `Passing`), and PR `#108` (`Review required` / `Passing`) with `0` mutations. |

---

## Mandatory Post-Capture Verification Checklist

1. **Visually inspect every PNG** — confirm zero `"undefined"`, zero raw UUIDs, zero overlapping dropdowns, zero broken avatars, and crisp HiDPI typography.
2. **File size budget** — confirm every PNG is `< 500 KB`.
3. **Public cleanliness** — confirm only `@morecheese.org` / International Cheese Federation personas appear in headers, emails, and chat responses.
4. **Live integration verification** — run `pnpm run test:integration:live` to verify IS-A CRUD, field ownership, multi-persona GraphQL wire queries, and Chief of Staff live-LLM execution all pass (`7/7`).
