---
"@mj-biz-apps/tasks-github-ng": patch
---

Convert all four read-only `BaseFormPanel` overview/hero contributions (`GitHubIssueHeroPanel`, `GitHubPullRequestHeroPanel`, `GitHubRepositoryOverviewPanel`, and `TaskGitHubLinksPanel`) to `@memberjunction/ui-primitives-core/angular` (`<mj-surface Level="bare" [Frameless]="true" Padding="none">` roots, `<mj-row>`, `<mj-badge>`, `<mj-metric>`, `<mj-card>`, and `<mj-icon>`) with zero layout drift, remove redundant bespoke chip/stat/card CSS, and add JSDOM component specs with regression snapshots. `TaskGitHubLinksPanel` was classified as read-only (zero add/remove/edit mutations — record navigation and external link actions only) and converted alongside the three hero/overview panels.
