---
"@mj-biz-apps/tasks-github-actions": patch
"@mj-biz-apps/tasks-github-core": patch
"@mj-biz-apps/tasks-github-ng": patch
"@mj-biz-apps/tasks-github-server": patch
---

Add intra-repo TypeScript path mappings (`tsconfig.json`) and Vitest module aliases (`vitest.config.ts`) across workspace packages so isolated worktree builds and unit tests resolve sibling `@mj-biz-apps/tasks-github-*` packages cleanly.
