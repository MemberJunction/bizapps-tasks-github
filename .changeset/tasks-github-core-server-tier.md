---
"@mj-biz-apps/tasks-github-core": patch
---

Move `@mj-biz-apps/tasks-github-core` from `packages.shared` to `packages.server` in `mj-app.json`. Core holds Node-only code (`node:crypto`, `node:fs`, and `@memberjunction/ai-prompts`), and no client package imports it, but as a `shared` package `mj app install` pinned it in the host's Explorer and added it to `dynamicPackages.client`, so the host's Explorer build failed with esbuild `Could not resolve` errors. Hosts now install core for MJAPI only; `mj app upgrade` from 7.0.0 removes its Explorer pin and its `dynamicPackages.client` entry.
