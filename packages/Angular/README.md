# `@mj-biz-apps/tasks-github-ng`

Angular UI package for the **BizApps Tasks — GitHub Extension** Open App (`mj-bizapps-tasks-github`).

## Exports

- **`LoadBizAppsTasksGitHubClient()`** — Client startup hook registered in `mj-app.json` (`packages.client`) to preserve `@RegisterClass` registrations for `GitHubTasksAdminResource` and GitHub Tasks entity subclasses.
- **`TasksGitHubAngularModule`** — Angular convenience module importing and re-exporting standalone GitHub Tasks UI components.
- **`GitHubTasksAdminResource`** (`@RegisterClass(BaseResourceComponent, 'GitHubTasksAdminResource')`) — Tasks application "GitHub Sync" resource (`<mj-page-layout>`) with:
  - Interactive `<mj-stat-tile>` overview metrics (Tracked Repositories, Connector Mirrors, GitHub Identity)
  - Tracked repository & `@memberjunction/connector-github` mirror vs GitHub REST sync source console composed with `<mj-surface>`, `<mj-card>`, `<mj-row>`, and `<mj-badge>`
  - Self-service `MJ_BizApps_Common: People` → `MJ_BizApps_Tasks_GitHub: Git Hub Identities` handle mapping & MJ Vault 3LO OAuth status
  - Recent webhook delivery status viewer with semantic `<mj-badge>` status pills
- **`GitHubWorkPanelComponent`** (`<mj-github-work-panel>`) — Embeddable standalone PR & Issue work panel (`Mode="panel"`) and summary strip (`Mode="strip"`) composed with `<mj-surface>`, `<mj-card>`, `<mj-row>`, `<mj-badge>`, and `<mj-icon>`, supporting controlled inputs and scoped `RunViews` self-fetching with container-query responsiveness.
- **`GitHubTaskDetailBadgeComponent`** (`<mj-tasks-github-detail-badge>`) — Embeddable task detail badge composed with `<mj-surface>`, `<mj-badge>`, and `<mj-icon>` displaying GitHub Issue / Pull Request state chips, `+add / -del` diff stats, branch comparison, CI check & review badges, external GitHub link, and pull-owned field lock notice.
- Pure view-model builders and validators in `tasks-github-ui.models` and `tasks-github-ui.helpers`.

## MJ UI Primitives Adoption & Peer Dependencies

The standalone UI components in `@mj-biz-apps/tasks-github-ng` compose `@memberjunction/ui-primitives-core/angular` primitives (`MJSurfaceComponent`, `MJCardComponent`, `MJStatTileComponent`, `MJBadgeComponent`, `MJRowComponent`, `MJIconComponent`) and pure semantic `--mj-*` CSS design tokens with zero raw color literals:

- **`@memberjunction/ui-primitives-core`** (`^6.3.0-edge.1`) — Required peer dependency providing the standalone Angular 21 UI primitives (`@memberjunction/ui-primitives-core/angular`), pure state/tone computation helpers (`@memberjunction/ui-primitives-core/core`), and shared design-token stylesheets (`tokens.css`, `primitives.css`).
- **`@memberjunction/ng-dashboard-viewer`** (`^6.3.0-edge.1`) — Required peer dependency for MemberJunction Explorer dashboard viewer widget host integration.

Host applications consuming `@mj-biz-apps/tasks-github-ng` must provide a single shared copy of all `@memberjunction/*` and sibling `@mj-biz-apps/*` peer dependencies (so `MJGlobal.Instance.ClassFactory` registrations remain unified) and load the `@memberjunction/ui-primitives-core` token/primitive stylesheets.

## Build & Test

```bash
# Compile Angular library and strict templates (ngc)
pnpm --filter @mj-biz-apps/tasks-github-ng build

# Run Angular Vitest unit & component specs
pnpm --filter @mj-biz-apps/tasks-github-ng test
```
