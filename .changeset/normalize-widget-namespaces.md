---
"@mj-biz-apps/tasks-github-ng": patch
---

Normalize the GitHub Tasks widget `Namespace` from `TasksGitHub/Widgets` to `Tasks/GitHub/Widgets` in `metadata/components/.tasks-github-components.json` (both `fields.Namespace` and `Specification.namespace`) and `metadata/components/.mj-sync.json`'s pull filter to match the `<App>/<SubApp>/Widgets` BizApps convention. Historical append-only SQL migrations are unchanged.
