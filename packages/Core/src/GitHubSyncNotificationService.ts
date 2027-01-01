import {
    LogError,
    Metadata,
    RunView,
    type IMetadataProvider,
    type IRunViewProvider,
    type UserInfo,
} from '@memberjunction/core';
import type { MJUserEntityType, MJUserRoleEntityType } from '@memberjunction/core-entities';
import { BaseSingleton, GetGlobalObjectStore, IsValidUUID, NormalizeUUID } from '@memberjunction/global';
import { NotificationEngine, type SendNotificationParams } from '@memberjunction/notifications';
import {
    GITHUB_REPOSITORIES_ENTITY_NAME,
    GitHubTasksEngineBase,
} from '@mj-biz-apps/tasks-github-entities';
import { AssertValidUUID } from './sql-safety.js';

/** `MJ: User Notification Types` record shipped in `metadata/notification-types/`. */
export const TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE = 'Tasks GitHub: Sync Failed';

/** Seeded `MJ: Applications` ID for the Tasks OpenApp where `GitHubTasksAdminResource` is mounted. */
export const TASKS_APPLICATION_ID = '22541055-8ED4-4850-8ACD-E5EE1887B15B';

/** Custom Explorer resource driver class for the GitHub Sync admin console. */
export const GITHUB_SYNC_ADMIN_RESOURCE_DRIVER = 'GitHubTasksAdminResource';

/** Optional comma-separated list of `MJ: Users.ID` UUIDs pinned as GitHub sync failure recipients. */
export const GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR = 'GITHUB_SYNC_ADMIN_USER_IDS';

/** MJ Roles treated as Tasks GitHub repository administrators when no explicit recipient override is set. */
export const GITHUB_SYNC_ADMIN_ROLE_NAMES = ['Administrator', 'Tasks Admin'] as const;

const ADMIN_ROLE_QUERY_MAX_ROWS = 100;
const ERROR_SUMMARY_MAX_CHARS = 500;

export type GitHubSyncFailureCategory = 'vault_auth' | 'webhook_verification' | 'sync_failed';

/** Semantic priority levels aligned with MJ 6.3.0-edge.10+ `UserNotification.Priority`. */
export type GitHubSyncNotificationPriority = 'Low' | 'Normal' | 'High';

export type GitHubSyncNotificationTemplateValue = string | number | boolean | null;
export type GitHubSyncNotificationTemplateData = Record<string, GitHubSyncNotificationTemplateValue>;

export type GitHubSyncResourceConfigValue = string | number | boolean | null | undefined;
export type GitHubSyncResourceConfiguration = Record<string, GitHubSyncResourceConfigValue>;

/**
 * Forward-compatible notification params surface carrying MJ 6.3.0-edge.10+ Unified Inbox fields
 * (`priority`, `needsAction`, `resourceEntityName`, `sourceApplicationId`) while compiling cleanly
 * against installed `6.3.0-edge.x` `@memberjunction/notifications`.
 */
export interface ExtendedSendNotificationParams extends SendNotificationParams {
    priority?: GitHubSyncNotificationPriority;
    needsAction?: boolean;
    resourceEntityName?: string;
    sourceApplicationId?: string;
}

export interface ResolveGitHubSyncAdminUsersOptions {
    adminUserIds?: readonly string[];
    contextUser?: UserInfo;
    provider?: IMetadataProvider & IRunViewProvider;
    env?: NodeJS.ProcessEnv;
}

export interface GitHubSyncFailureNotificationInput {
    failureCategory: GitHubSyncFailureCategory;
    errorMessage: string;
    repositoryId?: string | null;
    repositoryFullName?: string | null;
    credentialId?: string | null;
    eventName?: string | null;
    deliveryId?: string | null;
    adminUserIds?: readonly string[];
    contextUser?: UserInfo;
    provider?: IMetadataProvider & IRunViewProvider;
    env?: NodeJS.ProcessEnv;
}

const notifiedErrors = new WeakSet<Error>();

/**
 * Marks an Error instance as already reported via `Tasks GitHub: Sync Failed` so outer catch blocks
 * re-throwing the same error do not emit duplicate notifications.
 */
export function MarkGitHubSyncFailureNotified(err: Error): void {
    notifiedErrors.add(err);
}

/**
 * Returns `true` if `err` was already reported via `Tasks GitHub: Sync Failed`.
 */
export function IsGitHubSyncFailureNotified(err: Error): boolean {
    return notifiedErrors.has(err);
}

/**
 * Best-effort extraction of `owner/name` from a raw GitHub webhook JSON payload.
 * Never throws on malformed or truncated JSON.
 */
export function ExtractRepositoryFullNameFromRawWebhookPayload(rawPayload: string | null | undefined): string | null {
    if (!rawPayload || rawPayload.trim().length === 0) {
        return null;
    }
    try {
        const parsed = JSON.parse(rawPayload) as {
            repository?: {
                full_name?: string;
                name?: string;
                owner?: { login?: string } | null;
            } | null;
        };
        if (!parsed || typeof parsed !== 'object' || !parsed.repository) {
            return null;
        }
        const fullName = typeof parsed.repository.full_name === 'string' ? parsed.repository.full_name.trim() : '';
        if (fullName.includes('/')) {
            return fullName;
        }
        const owner = typeof parsed.repository.owner?.login === 'string' ? parsed.repository.owner.login.trim() : '';
        const name = typeof parsed.repository.name === 'string' ? parsed.repository.name.trim() : '';
        return owner && name ? `${owner}/${name}` : null;
    } catch {
        return null;
    }
}

function deduplicateValidUserIds(rawIds: readonly (string | null | undefined)[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const raw of rawIds) {
        const trimmed = raw?.trim() ?? '';
        if (!trimmed || !IsValidUUID(trimmed)) {
            continue;
        }
        const normalized = NormalizeUUID(trimmed);
        if (seen.has(normalized)) {
            continue;
        }
        seen.add(normalized);
        result.push(trimmed);
    }
    return result;
}

function parseEnvAdminUserIds(env: NodeJS.ProcessEnv | undefined): string[] {
    const raw = env?.[GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR]?.trim();
    if (!raw) {
        return [];
    }
    return deduplicateValidUserIds(raw.split(/[\s,;]+/));
}

function sanitizeErrorSummary(rawMessage: string): string {
    const collapsed = rawMessage.replace(/\s+/g, ' ').trim();
    if (collapsed.length <= ERROR_SUMMARY_MAX_CHARS) {
        return collapsed || 'Unknown error';
    }
    return `${collapsed.slice(0, ERROR_SUMMARY_MAX_CHARS - 3)}...`;
}

function buildNotificationCopy(
    input: GitHubSyncFailureNotificationInput,
    repoLabel: string | null,
    sanitizedError: string,
): { title: string; message: string } {
    const cleanEvent = input.eventName?.trim() || null;
    const cleanDelivery = input.deliveryId?.trim() || null;
    const cleanCredential = input.credentialId?.trim() || null;

    if (input.failureCategory === 'vault_auth') {
        const title = repoLabel
            ? `GitHub vault authentication failed (${repoLabel})`
            : 'GitHub vault authentication failed';
        const parts: string[] = [
            repoLabel
                ? `Unable to authenticate with GitHub for repository ${repoLabel}.`
                : 'Unable to authenticate with GitHub using configured MJ Vault credentials.',
        ];
        if (cleanCredential) {
            parts.push(`Credential ID: ${cleanCredential}.`);
        }
        parts.push(`Details: ${sanitizedError}`);
        parts.push('Review the GitHub credentials in MJ Vault or the GitHub Sync console.');
        return { title, message: parts.join(' ') };
    }

    if (input.failureCategory === 'webhook_verification') {
        const title = repoLabel
            ? `GitHub webhook verification failed (${repoLabel})`
            : 'GitHub webhook verification failed';
        const parts: string[] = [
            repoLabel
                ? `Rejected an incoming GitHub webhook delivery for repository ${repoLabel}.`
                : 'Rejected an incoming GitHub webhook delivery because signature verification failed.',
        ];
        if (cleanEvent) {
            parts.push(`Event: ${cleanEvent}.`);
        }
        if (cleanDelivery) {
            parts.push(`Delivery ID: ${cleanDelivery}.`);
        }
        parts.push(`Reason: ${sanitizedError}`);
        parts.push('Verify that the GitHub webhook secret matches the MJ Vault or server configuration.');
        return { title, message: parts.join(' ') };
    }

    const title = repoLabel
        ? `GitHub repository sync failed (${repoLabel})`
        : 'GitHub repository sync failed';
    const parts: string[] = [
        repoLabel
            ? `Failed to synchronize GitHub issues and pull requests for repository ${repoLabel}.`
            : 'Failed to synchronize GitHub repository tasks.',
    ];
    if (cleanEvent) {
        parts.push(`Webhook event: ${cleanEvent}.`);
    }
    if (cleanDelivery) {
        parts.push(`Delivery ID: ${cleanDelivery}.`);
    }
    parts.push(`Details: ${sanitizedError}`);
    return { title, message: parts.join(' ') };
}

/**
 * Best-effort Unified Inbox notification emitter for Tasks GitHub operational failures
 * (`vault_auth`, `webhook_verification`, and `sync_failed`).
 *
 * All notifications flow exclusively through `@memberjunction/notifications` (`NotificationEngine`)
 * with zero direct writes to `MJ: User Notifications`, and failures are always caught and logged so
 * callers' error returns and webhook HTTP responses are never disrupted.
 */
export class GitHubSyncNotificationService extends BaseSingleton<GitHubSyncNotificationService> {
    protected constructor() {
        super();
    }

    public static get Instance(): GitHubSyncNotificationService {
        const g = GetGlobalObjectStore();
        const key = '___SINGLETON__GitHubSyncNotificationService';
        if (g && g[key]) {
            return g[key] as GitHubSyncNotificationService;
        }
        return new GitHubSyncNotificationService();
    }

    /**
     * Resolves Tasks GitHub repository administrator user IDs in precedence order:
     * 1. Explicit `adminUserIds` passed by caller
     * 2. `GITHUB_SYNC_ADMIN_USER_IDS` environment variable override
     * 3. Active MJ users holding `Administrator` or `Tasks Admin` roles (two-step `RunView` over
     *    `MJ: User Roles` -> `MJ: Users`)
     * 4. Fallback to `contextUser.ID` when no role-based admins are resolved
     */
    public async ResolveRepositoryAdminUserIds(
        options: ResolveGitHubSyncAdminUsersOptions = {},
    ): Promise<string[]> {
        if (options.adminUserIds && options.adminUserIds.length > 0) {
            const explicit = deduplicateValidUserIds(options.adminUserIds);
            if (explicit.length > 0) {
                return explicit;
            }
        }

        const fromEnv = parseEnvAdminUserIds(options.env ?? process.env);
        if (fromEnv.length > 0) {
            return fromEnv;
        }

        const contextUser = options.contextUser;
        const activeProvider = options.provider ?? Metadata.Provider;
        if (contextUser && activeProvider) {
            try {
                const rv = options.provider ? RunView.FromMetadataProvider(options.provider) : new RunView();
                const roleListSql = GITHUB_SYNC_ADMIN_ROLE_NAMES.map((r) => `'${r}'`).join(', ');
                const userRolesRes = await rv.RunView<MJUserRoleEntityType>(
                    {
                        EntityName: 'MJ: User Roles',
                        ExtraFilter: `Role IN (${roleListSql})`,
                        MaxRows: ADMIN_ROLE_QUERY_MAX_ROWS,
                        ResultType: 'simple',
                    },
                    contextUser,
                );

                if (userRolesRes?.Success && userRolesRes.Results && userRolesRes.Results.length > 0) {
                    const candidateIds = deduplicateValidUserIds(userRolesRes.Results.map((r) => r.UserID));
                    if (candidateIds.length > 0) {
                        const safeIdsSql = candidateIds
                            .map((id) => `'${AssertValidUUID(id, 'AdminUserID')}'`)
                            .join(', ');
                        const usersRes = await rv.RunView<MJUserEntityType>(
                            {
                                EntityName: 'MJ: Users',
                                ExtraFilter: `ID IN (${safeIdsSql}) AND IsActive = 1`,
                                MaxRows: ADMIN_ROLE_QUERY_MAX_ROWS,
                                ResultType: 'simple',
                            },
                            contextUser,
                        );
                        if (usersRes?.Success && usersRes.Results && usersRes.Results.length > 0) {
                            const activeAdminIds = deduplicateValidUserIds(
                                usersRes.Results.filter((u) => u.IsActive !== false).map((u) => u.ID),
                            );
                            if (activeAdminIds.length > 0) {
                                return activeAdminIds;
                            }
                        } else if (!usersRes?.Success) {
                            // If MJ: Users query is unavailable/denied, retain validated role-holder UUIDs
                            return candidateIds;
                        }
                    }
                }
            } catch {
                // Fall through to contextUser fallback when MJ: User Roles / MJ: Users cannot be queried
            }
        }

        if (contextUser?.ID && IsValidUUID(contextUser.ID.trim())) {
            return [contextUser.ID.trim()];
        }

        return [];
    }

    /**
     * Emits a high-priority, action-needed `Tasks GitHub: Sync Failed` notification to resolved
     * repository admin user(s) via `NotificationEngine`.
     *
     * Best-effort and never throws: returns the number of accepted recipient notifications.
     */
    public async NotifySyncFailed(input: GitHubSyncFailureNotificationInput): Promise<number> {
        const contextUser = input.contextUser;
        if (!contextUser) {
            return 0;
        }

        try {
            const recipientUserIds = await this.ResolveRepositoryAdminUserIds({
                adminUserIds: input.adminUserIds,
                contextUser,
                provider: input.provider,
                env: input.env,
            });
            if (recipientUserIds.length === 0) {
                return 0;
            }

            try {
                await NotificationEngine.Instance.Config(false, contextUser, input.provider);
            } catch (configErr) {
                const msg = configErr instanceof Error ? configErr.message : String(configErr);
                LogError(
                    `[BizAppsTasksGitHub] Could not configure NotificationEngine; no "${TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE}" notifications sent: ${msg}`,
                );
                return 0;
            }

            const repoLabel = input.repositoryFullName?.trim() || null;
            let resolvedRepoId =
                input.repositoryId && IsValidUUID(input.repositoryId.trim()) ? input.repositoryId.trim() : null;
            if (!resolvedRepoId && repoLabel && GitHubTasksEngineBase.Instance.Loaded) {
                const matchedRepo = GitHubTasksEngineBase.Instance.RepositoryByFullName(repoLabel);
                if (matchedRepo?.ID && IsValidUUID(matchedRepo.ID)) {
                    resolvedRepoId = matchedRepo.ID;
                }
            }

            const cleanCredentialId = input.credentialId?.trim() || null;
            const cleanEventName = input.eventName?.trim() || null;
            const cleanDeliveryId = input.deliveryId?.trim() || null;
            const sanitizedError = sanitizeErrorSummary(input.errorMessage);
            const { title, message } = buildNotificationCopy(input, repoLabel, sanitizedError);

            const resourceConfiguration: GitHubSyncResourceConfiguration = {
                type: 'Custom',
                driverClass: GITHUB_SYNC_ADMIN_RESOURCE_DRIVER,
                failureCategory: input.failureCategory,
                repositoryId: resolvedRepoId ?? undefined,
                repositoryFullName: repoLabel ?? undefined,
                credentialId: cleanCredentialId ?? undefined,
                eventName: cleanEventName ?? undefined,
                deliveryId: cleanDeliveryId ?? undefined,
            };

            const templateData: GitHubSyncNotificationTemplateData = {
                failureCategory: input.failureCategory,
                repositoryId: resolvedRepoId,
                repositoryFullName: repoLabel,
                credentialId: cleanCredentialId,
                eventName: cleanEventName,
                deliveryId: cleanDeliveryId,
                errorMessage: sanitizedError,
            };

            const results = await Promise.all(
                recipientUserIds.map(async (userId): Promise<boolean> => {
                    try {
                        const params: ExtendedSendNotificationParams = {
                            userId,
                            typeNameOrId: TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE,
                            title,
                            message,
                            templateData,
                            priority: 'High',
                            needsAction: true,
                            resourceEntityName: GITHUB_REPOSITORIES_ENTITY_NAME,
                            resourceRecordId: resolvedRepoId ?? undefined,
                            resourceConfiguration,
                            sourceApplicationId: TASKS_APPLICATION_ID,
                        };
                        const result = await NotificationEngine.Instance.SendNotification(params, contextUser);
                        if (!result?.success) {
                            const reason = (result?.errors ?? []).join('; ') || 'no reason given';
                            LogError(
                                `[BizAppsTasksGitHub] "${TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE}" notification to user ${userId} was not sent: ${reason}`,
                            );
                            return false;
                        }
                        return true;
                    } catch (sendErr) {
                        const msg = sendErr instanceof Error ? sendErr.message : String(sendErr);
                        LogError(
                            `[BizAppsTasksGitHub] "${TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE}" notification to user ${userId} failed: ${msg}`,
                        );
                        return false;
                    }
                }),
            );

            return results.filter(Boolean).length;
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            LogError(
                `[BizAppsTasksGitHub] Failed emitting "${TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE}" notification: ${msg}`,
            );
            return 0;
        }
    }
}
