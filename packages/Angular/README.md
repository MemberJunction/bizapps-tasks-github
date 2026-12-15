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
- **`GitHubSyncHealthWidgetComponent`** (`@RegisterClass(BaseDashboardPart, 'TasksGitHubSyncHealthWidget')`) — Pluggable compiled Angular dashboard widget (`WidgetHostProps`, `WidgetDiscoveryMetadata`) displaying tracked repository coverage, `@memberjunction/connector-github` mirror vs. GitHub REST sync status, and webhook delivery health across `['home', 'dashboard', 'tray', 'desktop-widget']` surfaces using `<mj-surface>`, `<mj-card>`, `<mj-stat-tile>`, `<mj-row>`, `<mj-badge>`, and `<mj-icon>`.
- **`GitHubLinkedWorkWidgetComponent`** (`@RegisterClass(BaseDashboardPart, 'TasksGitHubLinkedWorkWidget')`) — Pluggable compiled Angular dashboard widget (`WidgetHostProps`, `WidgetDiscoveryMetadata`) displaying synced GitHub Pull Requests and Issues with state, CI check, and review badges across `['home', 'dashboard', 'mobile']` (`companion` in MJ core) surfaces using `<mj-surface>`, `<mj-card>`, `<mj-row>`, `<mj-badge>`, and `<mj-icon>`.
- **`LoadTasksGitHubWidgets()`** — Tree-shaking retention helper invoked automatically by `LoadBizAppsTasksGitHubClient()`.
- **`GitHubTasksFormPanelsModule`** — `BaseFormPanel` contributions (`GitHubIssueHeroPanel`, `GitHubPullRequestHeroPanel`, `GitHubRepositoryOverviewPanel`, `TaskGitHubLinksPanel`) rendered in generated entity form slots (`before-fields` / `after-fields`) using frameless `<mj-surface Level="bare" [Frameless]="true" Padding="none">` wrappers and MJ UI Primitives.
- Pure view-model builders and validators in `tasks-github-ui.models` and `tasks-github-ui.helpers`.

## Pluggable Dashboard Widgets (`@memberjunction/ng-dashboard-viewer`)

Both compiled widgets extend `BaseDashboardPart`, implement `WidgetHostProps` (derived from `CompiledWidgetComponentInstance['WidgetHostProps']` via `@memberjunction/ng-dashboard-viewer`), expose static `WidgetDiscoveryMetadata` (`Kind: 'compiled-angular'`), and are retained by `TasksGitHubAngularModule` and `LoadBizAppsTasksGitHubClient()` for `DiscoverCompiledWidgets(BaseDashboardPart)`:

| Component | ClassFactory Registration Key | Supported Surfaces | Primary Primitives |
| --- | --- | --- | --- |
| `GitHubSyncHealthWidgetComponent` | `TasksGitHubSyncHealthWidget` | `home`, `dashboard`, `tray`, `desktop-widget` | `<mj-surface>`, `<mj-card>`, `<mj-stat-tile>`, `<mj-badge>`, `<mj-row>` |
| `GitHubLinkedWorkWidgetComponent` | `TasksGitHubLinkedWorkWidget` | `home`, `dashboard`, `mobile` (`companion`) | `<mj-surface>`, `<mj-card>`, `<mj-row>`, `<mj-badge>`, `<mj-icon>` |

```typescript
import { BaseDashboardPart, DiscoverCompiledWidgets } from '@memberjunction/ng-dashboard-viewer';
import { LoadBizAppsTasksGitHubClient } from '@mj-biz-apps/tasks-github-ng';

LoadBizAppsTasksGitHubClient();
const widgets = DiscoverCompiledWidgets(BaseDashboardPart);
// Includes 'TasksGitHubSyncHealthWidget' and 'TasksGitHubLinkedWorkWidget'
```

## MJ UI Primitives Adoption & Peer Dependencies

The standalone UI components and `GitHubTasksFormPanelsModule` form-slot panels in `@mj-biz-apps/tasks-github-ng` compose `@memberjunction/ui-primitives-core/angular` primitives (`MJSurfaceComponent`, `MJCardComponent`, `MJStatTileComponent`, `MJMetricComponent`, `MJBadgeComponent`, `MJRowComponent`, `MJIconComponent`) and pure semantic `--mj-*` CSS design tokens with zero raw color literals:

- **Form Panels (`src/lib/form-panels/`)**: All four read-only overview/hero form panels wrap their root in `<mj-surface Level="bare" [Frameless]="true" Padding="none">` while preserving their `@RegisterClassEx(BaseFormPanel, ...)` entity, `slot`, and `sortKey` metadata:
  - `GitHubIssueHeroPanel` (`github-tasks:issue-hero-panel`, `before-fields`, `sortKey: 10`): `<mj-surface Level="base">`, `<mj-row>`, and `<mj-badge>` for issue state, repository link, author, milestone, labels, and linked tasks.
  - `GitHubPullRequestHeroPanel` (`github-tasks:pull-request-hero-panel`, `before-fields`, `sortKey: 10`): `<mj-surface Level="base">`, `<mj-row>`, and `<mj-badge>` for PR state, branch flow, head SHA, CI checks, review decision, and linked tasks.
  - `GitHubRepositoryOverviewPanel` (`github-tasks:repository-overview-panel`, `before-fields`, `sortKey: 10`): `<mj-surface Level="base">`, `<mj-row>`, `<mj-badge>`, and `<mj-metric>` for open PR count, open issue count, and default branch KPIs.
  - `TaskGitHubLinksPanel` (`github-tasks:task-github-links-panel`, `after-fields`, `sortKey: 20`): wraps `<mj-collapsible-panel>` with `<mj-row>` loading state, `<mj-surface Level="sunken">` empty state, and `<mj-card>` + non-interactive `<mj-row>` + `<mj-badge>` cards for linked PRs, issues, and repositories.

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
