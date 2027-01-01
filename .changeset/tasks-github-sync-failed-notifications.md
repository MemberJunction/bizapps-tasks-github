---
"@mj-biz-apps/tasks-github-core": minor
"@mj-biz-apps/tasks-github-server": minor
---

Add the `Tasks GitHub: Sync Failed` Unified Inbox notification type (`metadata/notification-types/`) and emit high-priority, action-needed admin notifications via `@memberjunction/notifications` (`NotificationEngine`) on GitHub vault authentication failures, webhook signature/secret verification failures, and repository sync failures with graceful degradation and forward-compatible Edge 10 fields.
