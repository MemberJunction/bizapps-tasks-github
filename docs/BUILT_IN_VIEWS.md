# Built-In Views — BizApps Tasks GitHub Extension

**BizApps Tasks — GitHub Extension** ships three curated, tenant-agnostic Layer 2 built-in `MJ: User Views` spanning synced GitHub Issue Tasks, GitHub Pull Request Tasks, and Tracked GitHub Repositories — combining Kanban triage, CI/Review operational consoles, visual repository cards, and live IS-A Form Contribution panels.

> For platform-wide architecture, ownership rules, three-layer security enforcement, and authoring standards, see the MemberJunction Core guide: **[`guides/BUILT_IN_VIEWS_GUIDE.md`](https://github.com/MemberJunction/MJ/blob/next/guides/BUILT_IN_VIEWS_GUIDE.md)**.

---

## Built-In Views Catalog

Declared in [`metadata/user-views/.builtin-views.json`](../metadata/user-views/.builtin-views.json) with paired `UI`-role read-only grants in [`metadata/resource-permissions/.builtin-views-permissions.json`](../metadata/resource-permissions/.builtin-views-permissions.json):

| # | Entity | View Name | Modality | Key Interactive Features | Business Workflow & Purpose | Stable View ID |
|---|---|---|---|---|---|---|
| 1 | `MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks` | **GitHub Issues — Triage & Planning Board** | `Kanban` | `Status` columns (`Open → InProgress → Blocked → Completed`), `Repository` swimlanes, `HoursEstimated` sums, due dates & progress bars, plus Master-Detail Grid (`issue-hero` form panel, linked Pull Requests via `LinkedIssueTaskID`, and `Task Assignments`) | Triage synced GitHub issues alongside Work-Bus planning estimates, track cross-repo backlog progress, and drill straight into linked PRs | `63F0EB4D-9765-48AB-AE37-017D02F8131B` |
| 2 | `MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks` | **GitHub Pull Requests — Review & CI Console** | `Grid` | Sticky diff totals (`ChangedFiles`, `Additions`, `Deletions`), `State` / `ReviewDecision` / `ChecksStatus` badges, Tabbed Master-Detail (`pull-request-hero` form panel, Branch & Diff Telemetry, `Task Assignments`, `Task Comments`), plus switchable Review Kanban | Monitor active PR reviews, isolate failing CI checks or requested changes immediately, and audit diff size and reviewer assignments | `FC062047-7771-468D-890B-75513F133AB0` |
| 3 | `MJ_BizApps_Tasks_GitHub: Git Hub Repositories` | **GitHub Repositories — Tracked Portfolio** | `Cards` | Owner-grouped magazine Cards of tracked repositories (`ImportRule` badges, `DefaultBranch`, `Organization`), plus switchable Master-Detail Grid (`repository-overview` form panel, child `Git Hub Issue Tasks`, and `Git Hub Pull Request Tasks`) | Browse actively synced GitHub repositories by owner, verify import rules, and expand into all synced issues and pull requests per repo | `73013964-47E3-4B69-B15B-AF254BE28174` |

---

## Stable Deep Links

Because every built-in view uses a deterministic UUID, you can bookmark or embed direct links in engineering runbooks, dashboards, and notifications:

- **GitHub Issues — Triage & Planning Board:**
  `/app/data-explorer/Data?entity=MJ_BizApps_Tasks_GitHub%3A%20Git%20Hub%20Issue%20Tasks&viewId=63F0EB4D-9765-48AB-AE37-017D02F8131B`
- **GitHub Pull Requests — Review & CI Console:**
  `/app/data-explorer/Data?entity=MJ_BizApps_Tasks_GitHub%3A%20Git%20Hub%20Pull%20Request%20Tasks&viewId=FC062047-7771-468D-890B-75513F133AB0`
- **GitHub Repositories — Tracked Portfolio:**
  `/app/data-explorer/Data?entity=MJ_BizApps_Tasks_GitHub%3A%20Git%20Hub%20Repositories&viewId=73013964-47E3-4B69-B15B-AF254BE28174`

---

## Administration, Customization & Security

All built-in views are owned by the platform `System` user (`not.set@nowhere.com`), ship with `IsDefault = false` (preserving each entity's default grid), and grant read-only `View` permission to the `UI` role. Entity-level permissions, Row-Level Security (RLS), and Field-Level Security (FLS) are always enforced for the active viewer.

- **Turn Off Globally:** Administrators (`User.Type = 'Owner'`) can open **Data Explorer → Configure View → Properties** and set **`IsShared = false`** to hide a built-in view from non-owner users without deleting its record.
- **Restrict by Role:** Open **Configure View → Sharing** (`MJ: Resource Permissions`), remove the `UI` role grant, and assign `View` access only to specific engineering or operational roles.
- **Customize Safely (`Save As`):** Open any built-in view and click **Save As** to create a team-owned copy with custom filters, columns, or Master-Detail tabs so future Open App metadata upgrades never overwrite your customizations.
