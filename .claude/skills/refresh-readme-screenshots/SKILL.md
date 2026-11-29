---
name: refresh-readme-screenshots
description: Deterministically seed the More Cheese ICF GitHub Tasks showcase dataset and refresh all 6 HiDPI README marketing screenshots in docs/images/readme/.
---

# Refresh README Screenshots (`bizapps-tasks-github`)

Use this skill whenever UI changes land in `@mj-biz-apps/tasks-github-ng`, the Tasks Work Bus, or the `GitHub Tasks & Pull Requests` Chief of Staff skill and you need to refresh the marketing screenshots embedded in `README.md` and `docs/SHOWCASE_GUIDE.md`.

## Procedure

1. **Verify host & presenter login**:
   - Confirm `MJAPI` (`http://localhost:4135` by default) and `MJExplorer` (`http://localhost:4205` by default) are running against a database with `bizapps-common`, `bizapps-tasks`, and `bizapps-tasks-github` installed.
   - Ensure dev-auth auto-login is configured to **`claire.dubois@morecheese.org`** (*Claire Dubois*, Managing Director, International Cheese Federation — avatar initials `CD`). Never capture screenshots signed in under a personal or proprietary email.

2. **Seed / refresh the showcase dataset**:
   ```bash
   pnpm run seed:showcase
   ```
   This script (`scripts/seed-more-cheese-tasks-github.mjs`) is 100% idempotent and seeds the 3 tracked `icf-standards/*` repositories, 4 GitHub contributor identities, 4 IS-A `GitHubIssueTask` records, and 4 IS-A `GitHubPullRequestTask` records wired into the `ICF-STD-202` WBS parent.

3. **Capture all 6 HiDPI screenshots**:
   ```bash
   pnpm run screenshots:refresh
   ```
   - Use `--only=3,4` to re-capture individual shots after targeted UI polish.
   - Use `--skip-chat-llm` if iterating offline without an active AI vendor key.
   - `scripts/capture-readme-screenshots.mjs` enforces `0` browser console errors and optimizes PNGs to stay under `500 KB`.

4. **Visually inspect every PNG**:
   - Open every generated PNG in `docs/images/readme/01-*.png` through `06-*.png` and verify clean alignment, zero `"undefined"` / raw UUID leaks, no stray popovers covering cards, and 100% public-safe More Cheese / ICF content.

5. **Run the live integration verification suite**:
   ```bash
   pnpm run test:integration:live
   ```
   Confirm `7 passed, 0 failed` across IS-A CRUD + ownership invariants, multi-persona GraphQL wire checks, and live-LLM Chief of Staff execution (`0` mutations).

See [`docs/README_SCREENSHOTS_PLAYBOOK.md`](../../../docs/README_SCREENSHOTS_PLAYBOOK.md) for the complete shot inventory and troubleshooting tips.
