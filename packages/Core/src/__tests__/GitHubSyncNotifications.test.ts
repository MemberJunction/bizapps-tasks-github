import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type {
    IMetadataProvider,
    IRunViewProvider,
    RunViewParams,
    RunViewResult,
    UserInfo,
} from '@memberjunction/core';
import type { MJCredentialEntity } from '@memberjunction/core-entities';
import { CredentialEngine } from '@memberjunction/credentials';
import { NotificationEngine, type NotificationResult } from '@memberjunction/notifications';
import {
    GITHUB_REPOSITORIES_ENTITY_NAME,
    GitHubTasksEngineBase,
    type mjBizAppsTasksGitHubGitHubRepositoryEntity,
} from '@mj-biz-apps/tasks-github-entities';
import {
    ClearGitHubInstallationTokenCache,
    DefaultGitHubRestRepositoryFetcher,
    GITHUB_SYNC_ADMIN_RESOURCE_DRIVER,
    GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR,
    GitHubRepoNotAllowedError,
    GitHubSyncNotificationService,
    GitHubTaskSyncService,
    GitHubWebhookService,
    ResolveGitHubVaultAuth,
    TASKS_APPLICATION_ID,
    TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE,
    type ExtendedSendNotificationParams,
} from '../index.js';

const { privateKey: TEST_RSA_PRIVATE_KEY } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

const SYSTEM_USER = {
    ID: '99999999-9999-4999-8999-000000000001',
    Name: 'System',
} as UserInfo;

const ADMIN_USER_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000001';
const ADMIN_USER_2 = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000002';
const INACTIVE_ADMIN_USER = 'aaaaaaaa-aaaa-4aaa-8aaa-000000000003';
const REPO_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-000000000001';
const CRED_ID = 'cccccccc-cccc-4ccc-8ccc-000000000001';

function createAdminMockProvider(options?: {
    roleRows?: Array<{ UserID: string; Role: string }>;
    userRows?: Array<{ ID: string; IsActive: boolean }>;
    repos?: mjBizAppsTasksGitHubGitHubRepositoryEntity[];
    extraViewHandler?: (params: RunViewParams) => RunViewResult | null;
}): IMetadataProvider & IRunViewProvider {
    const roleRows = options?.roleRows ?? [
        { UserID: ADMIN_USER_1, Role: 'Administrator' },
        { UserID: ADMIN_USER_2, Role: 'Tasks Admin' },
        { UserID: INACTIVE_ADMIN_USER, Role: 'Administrator' },
    ];
    const userRows = options?.userRows ?? [
        { ID: ADMIN_USER_1, IsActive: true },
        { ID: ADMIN_USER_2, IsActive: true },
        { ID: INACTIVE_ADMIN_USER, IsActive: false },
    ];

    const runSingleView = async (params: RunViewParams): Promise<RunViewResult> => {
        const custom = options?.extraViewHandler?.(params);
        if (custom) {
            return custom;
        }
        if (params.EntityName === 'MJ: User Roles') {
            return { Success: true, Results: roleRows } as RunViewResult;
        }
        if (params.EntityName === 'MJ: Users') {
            return {
                Success: true,
                Results: userRows.filter((u) => u.IsActive),
            } as RunViewResult;
        }
        if (params.EntityName === GITHUB_REPOSITORIES_ENTITY_NAME) {
            return { Success: true, Results: options?.repos ?? [] } as RunViewResult;
        }
        if (params.EntityName === 'MJ_BizApps_Tasks_GitHub: Git Hub Identities') {
            return { Success: true, Results: [] } as RunViewResult;
        }
        if (params.EntityName === 'MJ_BizApps_Tasks: Task Types') {
            return {
                Success: true,
                Results: [
                    { ID: '10000000-0000-4000-8000-000000000001', Code: 'GITHUB_ISSUE' },
                    { ID: '10000000-0000-4000-8000-000000000002', Code: 'GITHUB_PR' },
                ],
            } as RunViewResult;
        }
        if (params.EntityName === 'MJ_BizApps_Tasks: Task Type Status') {
            return { Success: true, Results: [] } as RunViewResult;
        }
        if (params.EntityName === 'MJ_BizApps_Tasks: Task Roles') {
            return {
                Success: true,
                Results: [
                    { ID: '20000000-0000-4000-8000-000000000001', Name: 'Primary' },
                    { ID: '20000000-0000-4000-8000-000000000002', Name: 'Reviewer' },
                ],
            } as RunViewResult;
        }
        return { Success: true, Results: [] } as RunViewResult;
    };

    const allowAllPerms = () => ({ CanRead: true, CanCreate: true, CanUpdate: true, CanDelete: true });
    const entitiesList = [
        {
            ID: '30000000-0000-4000-8000-000000000001',
            Name: 'MJ_BizApps_Tasks: Tasks',
            Fields: [],
            PrimaryKeys: [{ Name: 'ID', IsUniqueIdentifier: true }],
            GetUserPermisions: allowAllPerms,
        },
        {
            ID: '30000000-0000-4000-8000-000000000002',
            Name: 'MJ_BizApps_Common: People',
            Fields: [],
            PrimaryKeys: [{ Name: 'ID', IsUniqueIdentifier: true }],
            GetUserPermisions: allowAllPerms,
        },
        {
            ID: '30000000-0000-4000-8000-000000000003',
            Name: GITHUB_REPOSITORIES_ENTITY_NAME,
            Fields: [],
            PrimaryKeys: [{ Name: 'ID', IsUniqueIdentifier: true }],
            GetUserPermisions: allowAllPerms,
        },
        {
            ID: '30000000-0000-4000-8000-000000000004',
            Name: 'MJ_BizApps_Tasks_GitHub: Git Hub Identities',
            Fields: [],
            PrimaryKeys: [{ Name: 'ID', IsUniqueIdentifier: true }],
            GetUserPermisions: allowAllPerms,
        },
    ] as IMetadataProvider['Entities'];

    const partialProvider: Partial<IMetadataProvider & IRunViewProvider> = {
        Entities: entitiesList,
        EntityByName: (name: string) => entitiesList.find((e) => e.Name === name),
        RunView: runSingleView as IRunViewProvider['RunView'],
        RunViews: (async (views: RunViewParams[]) => Promise.all(views.map((v) => runSingleView(v)))) as IRunViewProvider['RunViews'],
    };

    return partialProvider as IMetadataProvider & IRunViewProvider;
}

describe('Tasks GitHub Sync Failed Notifications (Wave 4A Unified Inbox)', () => {
    const prevAdminEnv = process.env[GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR];

    beforeEach(() => {
        delete process.env[GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR];
        ClearGitHubInstallationTokenCache();
        GitHubTaskSyncService.Instance.ClearRepositoryFetcher();
        GitHubWebhookService.Instance.ClearProcessedDeliveries();
        GitHubTasksEngineBase.Instance.ResetCaches();
        vi.restoreAllMocks();
    });

    afterEach(() => {
        if (prevAdminEnv === undefined) {
            delete process.env[GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR];
        } else {
            process.env[GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR] = prevAdminEnv;
        }
        ClearGitHubInstallationTokenCache();
        GitHubTaskSyncService.Instance.ClearRepositoryFetcher();
        GitHubWebhookService.Instance.ClearProcessedDeliveries();
        GitHubTasksEngineBase.Instance.ResetCaches();
        vi.restoreAllMocks();
    });

    it('ships valid notification-types metadata matching MJ Unified Inbox conventions and directoryOrder', () => {
        const repoRoot = resolve(import.meta.dirname, '../../../..');
        const rootSync = JSON.parse(
            readFileSync(resolve(repoRoot, 'metadata/.mj-sync.json'), 'utf8'),
        ) as { directoryOrder: string[] };
        expect(rootSync.directoryOrder).toContain('notification-types');

        const folderSync = JSON.parse(
            readFileSync(resolve(repoRoot, 'metadata/notification-types/.mj-sync.json'), 'utf8'),
        ) as { entity: string; filePattern: string };
        expect(folderSync.entity).toBe('MJ: User Notification Types');
        expect(folderSync.filePattern).toBe('**/.*.json');

        const records = JSON.parse(
            readFileSync(resolve(repoRoot, 'metadata/notification-types/.tasks-github-notification-types.json'), 'utf8'),
        ) as Array<{
            primaryKey: { ID: string };
            fields: Record<string, string | number | boolean | null>;
        }>;
        expect(records).toHaveLength(1);
        expect(records[0].fields).toMatchObject({
            Name: TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE,
            Description:
                'Sent to Tasks GitHub repository admins when GitHub vault authentication fails, webhook verification fails, or repository sync fails.',
            DefaultInApp: true,
            DefaultEmail: true,
            DefaultSMS: false,
            AllowUserPreference: true,
            Icon: 'fa-brands fa-github',
            Color: '#D32F2F',
            AutoExpireDays: 30,
            Priority: 10,
            DefaultPriority: 'High',
            DefaultNeedsAction: true,
            WrapInBrandKit: true,
        });
    });

    it('resolves active repository admin user IDs from MJ: User Roles -> MJ: Users, env override, explicit list, or contextUser fallback', async () => {
        const provider = createAdminMockProvider();

        // 1. Two-step RunView resolves only active Administrator / Tasks Admin users
        const roleAdmins = await GitHubSyncNotificationService.Instance.ResolveRepositoryAdminUserIds({
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(roleAdmins).toEqual([ADMIN_USER_1, ADMIN_USER_2]);

        // 2. Env override takes precedence over role lookup
        const envAdmins = await GitHubSyncNotificationService.Instance.ResolveRepositoryAdminUserIds({
            contextUser: SYSTEM_USER,
            provider,
            env: {
                [GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR]: `${ADMIN_USER_2}, ${ADMIN_USER_2.toUpperCase()}, not-a-uuid`,
            },
        });
        expect(envAdmins).toEqual([ADMIN_USER_2]);

        // 3. Explicit adminUserIds takes highest precedence
        const explicitAdmins = await GitHubSyncNotificationService.Instance.ResolveRepositoryAdminUserIds({
            adminUserIds: [ADMIN_USER_1],
            contextUser: SYSTEM_USER,
            provider,
            env: { [GITHUB_SYNC_ADMIN_USER_IDS_ENV_VAR]: ADMIN_USER_2 },
        });
        expect(explicitAdmins).toEqual([ADMIN_USER_1]);

        // 4. Fallback to contextUser.ID when no admin role holders exist
        const emptyProvider = createAdminMockProvider({ roleRows: [], userRows: [] });
        const fallbackAdmins = await GitHubSyncNotificationService.Instance.ResolveRepositoryAdminUserIds({
            contextUser: SYSTEM_USER,
            provider: emptyProvider,
        });
        expect(fallbackAdmins).toEqual([SYSTEM_USER.ID]);
    });

    it('emits Tasks GitHub: Sync Failed when GitHub vault authentication / token minting fails', async () => {
        const provider = createAdminMockProvider();
        const configSpy = vi.spyOn(NotificationEngine.Instance, 'Config').mockResolvedValue();
        const sentParams: ExtendedSendNotificationParams[] = [];
        const sendSpy = vi
            .spyOn(NotificationEngine.Instance, 'SendNotification')
            .mockImplementation(async (params) => {
                sentParams.push(params as ExtendedSendNotificationParams);
                return {
                    success: true,
                    inAppNotificationId: 'notif-vault-1',
                    deliveryChannels: { inApp: true, email: true, sms: false },
                } satisfies NotificationResult;
            });

        vi.spyOn(CredentialEngine.Instance, 'Config').mockResolvedValue();
        vi.spyOn(CredentialEngine.Instance, 'GetCredentialById').mockReturnValue({
            ID: CRED_ID,
            Name: 'Org GitHub App',
            IsActive: true,
        } as MJCredentialEntity);
        vi.spyOn(CredentialEngine.Instance, 'getCredential').mockResolvedValue({
            credential: { ID: CRED_ID } as MJCredentialEntity,
            source: 'database',
            expirationStatus: 'valid',
            values: {
                appId: '98765',
                installationId: '54321',
                privateKey: TEST_RSA_PRIVATE_KEY,
            },
        });

        const failingFetch = (async (): Promise<Response> =>
            new Response(JSON.stringify({ message: 'Bad credentials' }), {
                status: 401,
                headers: { 'content-type': 'application/json' },
            })) as typeof fetch;

        await expect(
            ResolveGitHubVaultAuth({
                credentialId: CRED_ID,
                targetRepository: { owner: 'MemberJunction', repo: 'MJ' },
                contextUser: SYSTEM_USER,
                provider,
                fetchImpl: failingFetch,
            }),
        ).rejects.toThrow(/HTTP 401: Bad credentials/);

        expect(configSpy).toHaveBeenCalledTimes(1);
        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(sentParams.map((p) => p.userId)).toEqual([ADMIN_USER_1, ADMIN_USER_2]);
        expect(sentParams[0]).toMatchObject({
            typeNameOrId: TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE,
            priority: 'High',
            needsAction: true,
            resourceEntityName: GITHUB_REPOSITORIES_ENTITY_NAME,
            sourceApplicationId: TASKS_APPLICATION_ID,
            resourceConfiguration: {
                type: 'Custom',
                driverClass: GITHUB_SYNC_ADMIN_RESOURCE_DRIVER,
                failureCategory: 'vault_auth',
                repositoryFullName: 'MemberJunction/MJ',
                credentialId: CRED_ID,
            },
        });
        expect(sentParams[0].title).toContain('GitHub vault authentication failed');
        expect(sentParams[0].message).toContain('HTTP 401: Bad credentials');
    });

    it('emits Tasks GitHub: Sync Failed when explicit vault credential is inactive and no fallback resolves', async () => {
        const provider = createAdminMockProvider();
        vi.spyOn(NotificationEngine.Instance, 'Config').mockResolvedValue();
        const sendSpy = vi.spyOn(NotificationEngine.Instance, 'SendNotification').mockResolvedValue({
            success: true,
            deliveryChannels: { inApp: true, email: true, sms: false },
        });

        vi.spyOn(CredentialEngine.Instance, 'Config').mockResolvedValue();
        vi.spyOn(CredentialEngine.Instance, 'GetCredentialById').mockReturnValue({
            ID: CRED_ID,
            Name: 'Disabled GitHub App',
            IsActive: false,
        } as MJCredentialEntity);
        vi.spyOn(CredentialEngine.Instance, 'GetDefaultCredentialForType').mockReturnValue(undefined);

        const resolved = await ResolveGitHubVaultAuth({
            credentialId: CRED_ID,
            targetRepository: { owner: 'MemberJunction', repo: 'bizapps-tasks-github' },
            contextUser: SYSTEM_USER,
            provider,
            env: {},
        });

        expect(resolved).toBeNull();
        expect(sendSpy).toHaveBeenCalledTimes(2);
        const firstCall = sendSpy.mock.calls[0]?.[0] as ExtendedSendNotificationParams;
        expect(firstCall.typeNameOrId).toBe(TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE);
        expect(firstCall.priority).toBe('High');
        expect(firstCall.needsAction).toBe(true);
        expect(firstCall.message).toContain('inactive');
    });

    it('emits Tasks GitHub: Sync Failed when webhook signature verification fails or secret is missing', async () => {
        const trackedRepo = {
            ID: REPO_ID,
            Owner: 'MemberJunction',
            Name: 'bizapps-tasks-github',
            IsTracked: true,
            ImportRule: 'AssignedOnly',
        } as mjBizAppsTasksGitHubGitHubRepositoryEntity;
        const provider = createAdminMockProvider({ repos: [trackedRepo] });
        await GitHubTasksEngineBase.Instance.Config(true, SYSTEM_USER, provider);

        vi.spyOn(NotificationEngine.Instance, 'Config').mockResolvedValue();
        const sentParams: ExtendedSendNotificationParams[] = [];
        vi.spyOn(NotificationEngine.Instance, 'SendNotification').mockImplementation(async (params) => {
            sentParams.push(params as ExtendedSendNotificationParams);
            return {
                success: true,
                deliveryChannels: { inApp: true, email: true, sms: false },
            };
        });

        const rawPayload = JSON.stringify({
            action: 'opened',
            repository: { owner: { login: 'MemberJunction' }, name: 'bizapps-tasks-github' },
        });

        // 1. Bad HMAC signature
        const badSigRes = await GitHubWebhookService.Instance.HandleWebhook({
            eventName: 'issues',
            deliveryId: 'delivery-bad-sig-1',
            signatureHeader: 'sha256=' + '0'.repeat(64),
            rawPayload,
            webhookSecret: 'real-webhook-secret',
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(badSigRes.status).toBe('invalid_signature');
        expect(sentParams).toHaveLength(2);
        expect(sentParams[0]).toMatchObject({
            userId: ADMIN_USER_1,
            typeNameOrId: TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE,
            priority: 'High',
            needsAction: true,
            resourceEntityName: GITHUB_REPOSITORIES_ENTITY_NAME,
            resourceRecordId: REPO_ID,
            resourceConfiguration: {
                type: 'Custom',
                driverClass: GITHUB_SYNC_ADMIN_RESOURCE_DRIVER,
                failureCategory: 'webhook_verification',
                repositoryId: REPO_ID,
                repositoryFullName: 'MemberJunction/bizapps-tasks-github',
                eventName: 'issues',
                deliveryId: 'delivery-bad-sig-1',
            },
        });
        // Never leak the secret itself into notification messages
        expect(sentParams[0].message).not.toContain('real-webhook-secret');

        // 2. Missing webhook secret (fail-closed)
        sentParams.length = 0;
        const missingSecretRes = await GitHubWebhookService.Instance.HandleWebhook({
            eventName: 'pull_request',
            deliveryId: 'delivery-missing-secret-2',
            signatureHeader: 'sha256=' + 'a'.repeat(64),
            rawPayload,
            webhookSecret: '',
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(missingSecretRes.status).toBe('invalid_signature');
        expect(sentParams).toHaveLength(2);
        expect(sentParams[0].message).toContain('Webhook secret is not configured');
    });

    it('emits Tasks GitHub: Sync Failed on repository sync failure and deduplicates nested vault auth errors', async () => {
        const trackedRepo = {
            ID: REPO_ID,
            Owner: 'MemberJunction',
            Name: 'bizapps-tasks-github',
            IsTracked: true,
            ImportRule: 'All',
        } as mjBizAppsTasksGitHubGitHubRepositoryEntity;
        const provider = createAdminMockProvider({ repos: [trackedRepo] });

        vi.spyOn(NotificationEngine.Instance, 'Config').mockResolvedValue();
        const sentParams: ExtendedSendNotificationParams[] = [];
        const sendSpy = vi
            .spyOn(NotificationEngine.Instance, 'SendNotification')
            .mockImplementation(async (params) => {
                sentParams.push(params as ExtendedSendNotificationParams);
                return {
                    success: true,
                    deliveryChannels: { inApp: true, email: true, sms: false },
                };
            });

        // 1. Repository fetcher failure -> emits sync_failed with repositoryId & full name
        GitHubTaskSyncService.Instance.SetRepositoryFetcher({
            FetchRepositoryItems: async () => {
                throw new Error('GitHub REST API error fetching MemberJunction/bizapps-tasks-github issues (page 1): HTTP 500');
            },
        });

        await expect(
            GitHubTaskSyncService.Instance.SyncRepositories({
                repositoryId: REPO_ID,
                contextUser: SYSTEM_USER,
                provider,
            }),
        ).rejects.toThrow(/HTTP 500/);

        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(sentParams[0]).toMatchObject({
            typeNameOrId: TASKS_GITHUB_SYNC_FAILED_NOTIFICATION_TYPE,
            priority: 'High',
            needsAction: true,
            resourceEntityName: GITHUB_REPOSITORIES_ENTITY_NAME,
            resourceRecordId: REPO_ID,
            resourceConfiguration: {
                type: 'Custom',
                driverClass: GITHUB_SYNC_ADMIN_RESOURCE_DRIVER,
                failureCategory: 'sync_failed',
                repositoryId: REPO_ID,
                repositoryFullName: 'MemberJunction/bizapps-tasks-github',
            },
        });

        // 2. Vault auth allowlist failure inside SyncRepositories -> notified ONCE (not duplicated)
        sendSpy.mockClear();
        sentParams.length = 0;
        vi.spyOn(CredentialEngine.Instance, 'Config').mockResolvedValue();
        vi.spyOn(CredentialEngine.Instance, 'GetCredentialById').mockReturnValue({
            ID: CRED_ID,
            Name: 'Scoped PAT',
            IsActive: true,
        } as MJCredentialEntity);
        vi.spyOn(CredentialEngine.Instance, 'getCredential').mockResolvedValue({
            credential: { ID: CRED_ID } as MJCredentialEntity,
            source: 'database',
            expirationStatus: 'valid',
            values: {
                token: 'ghp_test_token',
                allowedRepositories: 'OtherOrg/*',
            },
        });

        GitHubTaskSyncService.Instance.SetRepositoryFetcher(
            new DefaultGitHubRestRepositoryFetcher({ credentialId: CRED_ID }),
        );

        await expect(
            GitHubTaskSyncService.Instance.SyncRepositories({
                repositoryId: REPO_ID,
                credentialId: CRED_ID,
                contextUser: SYSTEM_USER,
                provider,
            }),
        ).rejects.toThrow(GitHubRepoNotAllowedError);

        // Exactly 2 calls total (1 per admin user, NOT 4 from double-emission)
        expect(sendSpy).toHaveBeenCalledTimes(2);
        expect(sentParams[0].resourceConfiguration).toMatchObject({
            failureCategory: 'vault_auth',
            credentialId: CRED_ID,
        });
    });

    it('degrades gracefully when NotificationEngine.Config or SendNotification fails', async () => {
        const provider = createAdminMockProvider();

        // 1. NotificationEngine.Config throws -> NotifySyncFailed returns 0 and never throws
        vi.spyOn(NotificationEngine.Instance, 'Config').mockRejectedValue(
            new Error('Notification engine metadata unavailable'),
        );
        const configFailCount = await GitHubSyncNotificationService.Instance.NotifySyncFailed({
            failureCategory: 'sync_failed',
            errorMessage: 'Upstream timeout',
            repositoryId: REPO_ID,
            repositoryFullName: 'MemberJunction/MJ',
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(configFailCount).toBe(0);

        // Webhook still returns invalid_signature even when NotificationEngine.Config fails
        const whOutcome = await GitHubWebhookService.Instance.HandleWebhook({
            eventName: 'issues',
            deliveryId: 'delivery-degraded-1',
            signatureHeader: 'sha256=' + 'f'.repeat(64),
            rawPayload: '{"repository":{"full_name":"MemberJunction/MJ"}}',
            webhookSecret: 'secret-abc',
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(whOutcome.status).toBe('invalid_signature');

        // 2. Partial recipient failure (first throws, second returns success: false) -> never throws
        vi.spyOn(NotificationEngine.Instance, 'Config').mockResolvedValue();
        vi.spyOn(NotificationEngine.Instance, 'SendNotification')
            .mockRejectedValueOnce(new Error('SMTP provider timeout'))
            .mockResolvedValueOnce({
                success: false,
                errors: ['Notification type not seeded yet'],
                deliveryChannels: { inApp: false, email: false, sms: false },
            });
        const zeroAccepted = await GitHubSyncNotificationService.Instance.NotifySyncFailed({
            failureCategory: 'vault_auth',
            errorMessage: 'Token revoked',
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(zeroAccepted).toBe(0);

        // 3. Partial success (first fails, second succeeds) -> returns 1
        vi.spyOn(NotificationEngine.Instance, 'SendNotification')
            .mockRejectedValueOnce(new Error('Transient failure for admin 1'))
            .mockResolvedValueOnce({
                success: true,
                inAppNotificationId: 'notif-admin-2',
                deliveryChannels: { inApp: true, email: true, sms: false },
            });
        const partialCount = await GitHubSyncNotificationService.Instance.NotifySyncFailed({
            failureCategory: 'sync_failed',
            errorMessage: 'Rate limit exceeded',
            contextUser: SYSTEM_USER,
            provider,
        });
        expect(partialCount).toBe(1);
    });
});
