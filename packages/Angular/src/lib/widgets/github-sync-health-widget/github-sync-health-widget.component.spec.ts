import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ChangeDetectorRef, Injector, runInInjectionContext } from '@angular/core';
import {
    EntityInfo,
    type IMetadataProvider,
    type IRunViewProvider,
    type RunViewParams,
    type RunViewResult,
    type UserInfo,
} from '@memberjunction/core';
import { MJGlobal } from '@memberjunction/global';
import { BaseDashboardPart, DiscoverCompiledWidgets } from '@memberjunction/ng-dashboard-viewer';
import { NavigationService } from '@memberjunction/ng-shared';
import { GitHubTasksEngineBase } from '@mj-biz-apps/tasks-github-entities';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ACTION_EXECUTION_LOGS_ENTITY_NAME,
    COMPANY_INTEGRATION_ENTITY_MAPS_ENTITY_NAME,
    COMPANY_INTEGRATIONS_ENTITY_NAME,
    ComputeGitHubSyncHealthSummary,
    GITHUB_ISSUE_TASKS_ENTITY_NAME,
    GITHUB_PR_TASKS_ENTITY_NAME,
    GITHUB_REPOSITORIES_ENTITY_NAME,
    GITHUB_SYNC_HEALTH_WIDGET_METADATA,
    GitHubSyncHealthWidgetComponent,
    LoadBizAppsTasksGitHubClient,
    LoadGitHubSyncHealthWidget,
    LoadTasksGitHubWidgets,
    TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS,
    TasksGitHubAngularModule,
    type TasksGitHubWidgetHostProps,
    type TasksGitHubWidgetOpenRecordRequest,
    type TrackedRepositoryCardViewModel,
    type WebhookDeliveryRowViewModel,
} from '../../../public-api.js';

type WidgetHostProps = TasksGitHubWidgetHostProps;
type WidgetOpenRecordRequest = TasksGitHubWidgetOpenRecordRequest;

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));
const ANGULAR_SRC_DIR = resolve(CURRENT_DIR, '../../..');

function readWidgetFile(fileName: string): string {
    return readFileSync(join(CURRENT_DIR, fileName), 'utf8');
}

function createMockCdr(): ChangeDetectorRef {
    return {
        markForCheck: vi.fn(),
        detach: vi.fn(),
        detectChanges: vi.fn(),
        checkNoChanges: vi.fn(),
        reattach: vi.fn(),
    };
}

function createSyncHealthWidget(): GitHubSyncHealthWidgetComponent {
    const injector = Injector.create({
        providers: [{ provide: NavigationService, useValue: { SwitchToApp: vi.fn(), OpenEntityRecord: vi.fn() } }],
    });
    return runInInjectionContext(
        injector,
        () => new GitHubSyncHealthWidgetComponent(createMockCdr()),
    );
}

function createWidgetHostProps(overrides: Partial<WidgetHostProps> = {}): WidgetHostProps {
    return {
        componentRole: 'widget',
        surface: 'dashboard',
        placementId: 'gh-sync-health-placement-1',
        sizeClass: 'md',
        hostContext: {
            applicationName: 'MJExplorer',
            isCompact: false,
        },
        userSettings: {},
        onOpenRecord: vi.fn(),
        onInvokeAction: vi.fn().mockResolvedValue({ success: true }),
        onNotify: vi.fn(),
        onSaveUserSettings: vi.fn(),
        ...overrides,
    };
}

describe('GitHubSyncHealthWidgetComponent', () => {
    beforeEach(() => {
        GitHubTasksEngineBase.Instance.ResetCaches();
    });

    afterEach(() => {
        GitHubTasksEngineBase.Instance.ResetCaches();
        vi.restoreAllMocks();
    });

    it('registers under BaseDashboardPart as TasksGitHubSyncHealthWidget and appears in DiscoverCompiledWidgets', () => {
        expect(TasksGitHubAngularModule).toBeDefined();
        LoadGitHubSyncHealthWidget();
        LoadTasksGitHubWidgets();
        LoadBizAppsTasksGitHubClient();

        const registration = MJGlobal.Instance.ClassFactory.GetRegistration(
            BaseDashboardPart,
            TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS,
        );
        expect(registration).toBeDefined();
        expect(registration?.SubClass).toBe(GitHubSyncHealthWidgetComponent);

        const discovered = DiscoverCompiledWidgets(BaseDashboardPart);
        const match = discovered.find(
            (w) => w.CompiledWidgetClassName === TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS,
        );
        expect(match).toBeDefined();
        expect(match?.Kind).toBe('compiled-angular');
        expect(match?.Title).toBe('GitHub Sync Health');
        expect(match?.SupportedSurfaces).toEqual(['home', 'dashboard', 'tray', 'desktop-widget']);
    });

    it('exposes complete WidgetDiscoveryMetadata across all required surfaces', () => {
        const meta = GitHubSyncHealthWidgetComponent.WidgetDiscoveryMetadata;
        expect(meta).toEqual(GITHUB_SYNC_HEALTH_WIDGET_METADATA);
        expect(meta.id).toBe('TasksGitHubSyncHealthWidget');
        expect(meta.WidgetId).toBe('TasksGitHubSyncHealthWidget');
        expect(meta.title).toBe('GitHub Sync Health');
        expect(meta.Title).toBe('GitHub Sync Health');
        expect(meta.category).toBe('Tasks & GitHub');
        expect(meta.icon).toBe('fa-brands fa-github');
        expect(meta.kind).toBe('compiled-angular');
        expect(meta.Kind).toBe('compiled-angular');
        expect(meta.classRegistrationKey).toBe('TasksGitHubSyncHealthWidget');
        expect(meta.CompiledWidgetClassName).toBe('TasksGitHubSyncHealthWidget');
        expect(meta.supportedSurfaces).toEqual(['home', 'dashboard', 'tray', 'desktop-widget']);
        expect(meta.SupportedSurfaces).toEqual(['home', 'dashboard', 'tray', 'desktop-widget']);
        expect(meta.defaultSpan).toEqual({ colSpan: 6, rowSpan: 2 });
        expect(meta.sourceApp).toBe('mj-bizapps-tasks-github');
        expect(meta.SettingsSchema?.properties['maxItems']).toBeDefined();
    });

    it('implements WidgetHostProps and routes record and console navigation intents across tray and desktop-widget surfaces', () => {
        const widget = createSyncHealthWidget();
        const asHostProps: WidgetHostProps = widget;
        expect(asHostProps.componentRole).toBe('widget');
        expect(widget.IsCompactSurface).toBe(false);

        const onOpenRecord = vi.fn();
        widget.WidgetHostProps = createWidgetHostProps({
            surface: 'tray',
            sizeClass: 'sm',
            userSettings: { maxItems: 3 },
            hostContext: { isCompact: true },
            onOpenRecord,
        });
        expect(widget.surface).toBe('tray');
        expect(widget.IsCompactSurface).toBe(true);
        expect(widget.EffectiveMaxItems).toBe(3);

        widget.WidgetHostProps = createWidgetHostProps({
            surface: 'desktop-widget',
            sizeClass: 'md',
            hostContext: { isCompact: false },
            onOpenRecord,
        });
        expect(widget.surface).toBe('desktop-widget');
        expect(widget.IsCompactSurface).toBe(true);

        const navEvents: string[] = [];
        widget.Panel = {
            id: 'panel-sync-1',
            title: 'GitHub Sync Health',
            partTypeId: 'pt-component',
            config: { type: 'Component', compiledWidgetClassName: 'TasksGitHubSyncHealthWidget' },
        };
        const navSub = widget.NavigationRequested.subscribe((ev) => {
            navEvents.push(ev.request.type);
        });

        widget.OnOpenSyncConsole('webhooks');
        expect(navEvents).toEqual(['OpenNavItem']);
        navSub.unsubscribe();

        widget.Panel = null;
        widget.OnOpenRepository({
            ID: '20000000-0000-4000-8000-000000000001',
            Owner: 'MemberJunction',
            Name: 'bizapps-tasks-github',
            FullName: 'MemberJunction/bizapps-tasks-github',
            DefaultBranch: 'next',
            IsTracked: true,
            ImportRule: 'AssignedOnly',
            ImportRuleLabel: 'Assigned / Requested Only',
            DefaultProjectID: null,
            CompanyIntegrationID: null,
            InstallationID: null,
            OrganizationName: null,
            LastSyncedAt: null,
            LastSyncedDisplay: 'Never synced',
            SyncSourceBadge: 'ConnectorMirror',
            SyncSourceLabel: 'Connector Mirror (@memberjunction/connector-github)',
            GitHubUrl: 'https://github.com/MemberJunction/bizapps-tasks-github',
        });

        expect(onOpenRecord).toHaveBeenCalledTimes(1);
        const openArg = onOpenRecord.mock.calls[0]?.[0] as WidgetOpenRecordRequest;
        expect(openArg.entityName).toBe(GITHUB_REPOSITORIES_ENTITY_NAME);
        expect(openArg.primaryKey).toEqual([{ fieldName: 'ID', value: '20000000-0000-4000-8000-000000000001' }]);
    });

    it('computes ConnectorMirror vs GitHubREST counts, webhook health bands, and empty/error states accurately', () => {
        const makeRepoCard = (
            id: string,
            name: string,
            isTracked: boolean,
            source: 'ConnectorMirror' | 'GitHubREST',
        ): TrackedRepositoryCardViewModel => ({
            ID: id,
            Owner: 'MemberJunction',
            Name: name,
            FullName: `MemberJunction/${name}`,
            DefaultBranch: 'next',
            IsTracked: isTracked,
            ImportRule: 'All',
            ImportRuleLabel: 'All Issues & Pull Requests',
            DefaultProjectID: null,
            CompanyIntegrationID: null,
            InstallationID: null,
            OrganizationName: null,
            LastSyncedAt: '2026-11-29T10:00:00.000Z',
            LastSyncedDisplay: '2026-11-29 10:00 UTC',
            SyncSourceBadge: source,
            SyncSourceLabel: source,
            GitHubUrl: `https://github.com/MemberJunction/${name}`,
        });

        const makeDelivery = (
            id: string,
            tone: WebhookDeliveryRowViewModel['StatusTone'],
        ): WebhookDeliveryRowViewModel => ({
            ID: id,
            DeliveryID: id,
            EventName: 'pull_request',
            RepositoryFullName: 'MemberJunction/bizapps-tasks-github',
            StatusLabel: tone === 'success' ? 'synced' : tone === 'warning' ? 'ignored' : 'error',
            StatusTone: tone,
            Message: null,
            ReceivedAtIso: '2026-11-29T10:00:00.000Z',
            ReceivedAtDisplay: '2026-11-29 10:00 UTC',
        });

        const healthyMixed = ComputeGitHubSyncHealthSummary({
            repositoryCards: [
                makeRepoCard('1', 'bizapps-tasks-github', true, 'ConnectorMirror'),
                makeRepoCard('2', 'MJ', true, 'GitHubREST'),
                makeRepoCard('3', 'archived-repo', false, 'GitHubREST'),
            ],
            webhookDeliveries: [makeDelivery('d1', 'success'), makeDelivery('d2', 'success')],
            maxItems: 2,
        });
        expect(healthyMixed.TrackedRepositoryCount).toBe(2);
        expect(healthyMixed.UntrackedRepositoryCount).toBe(1);
        expect(healthyMixed.ConnectorMirrorCount).toBe(1);
        expect(healthyMixed.GitHubRestCount).toBe(1);
        expect(healthyMixed.SyncModeSummary).toBe('Mirror + REST');
        expect(healthyMixed.WebhookHealthStatus).toBe('Healthy');
        expect(healthyMixed.OverallHealthLabel).toBe('Healthy');
        expect(healthyMixed.OverallHealthTone).toBe('success');
        expect(healthyMixed.VisibleRepositories).toHaveLength(2);

        const degraded = ComputeGitHubSyncHealthSummary({
            repositoryCards: [makeRepoCard('1', 'bizapps-tasks-github', true, 'ConnectorMirror')],
            webhookDeliveries: [makeDelivery('d1', 'success'), makeDelivery('d2', 'error')],
        });
        expect(degraded.SyncModeSummary).toBe('ConnectorMirror');
        expect(degraded.WebhookHealthStatus).toBe('Degraded');
        expect(degraded.OverallHealthLabel).toBe('Attention');
        expect(degraded.OverallHealthTone).toBe('warning');

        const errored = ComputeGitHubSyncHealthSummary({
            repositoryCards: [makeRepoCard('1', 'MJ', true, 'GitHubREST')],
            webhookDeliveries: [makeDelivery('d1', 'error')],
        });
        expect(errored.SyncModeSummary).toBe('GitHubREST');
        expect(errored.WebhookHealthStatus).toBe('Error');
        expect(errored.OverallHealthLabel).toBe('Webhook Error');
        expect(errored.OverallHealthTone).toBe('error');

        const idle = ComputeGitHubSyncHealthSummary({
            repositoryCards: [],
            webhookDeliveries: [],
        });
        expect(idle.SyncModeSummary).toBe('Unconfigured');
        expect(idle.WebhookHealthStatus).toBe('Idle');
        expect(idle.OverallHealthLabel).toBe('Idle');
        expect(idle.OverallHealthTone).toBe('neutral');
    });

    it('loads live telemetry via GitHubTasksEngineBase and batched RunViews (ResultType: simple) and honors CanRead permissions', async () => {
        const widget = createSyncHealthWidget();
        const currentUser = {
            ID: '99999999-9999-4999-8999-000000000021',
            Email: 'admin@example.com',
            Name: 'Admin User',
        } as UserInfo;

        const batchCalls: RunViewParams[][] = [];
        const singleCalls: RunViewParams[] = [];

        const ciMirrorId = '10000000-0000-4000-8000-000000000001';
        const repoMirrorId = '20000000-0000-4000-8000-000000000001';
        const repoRestId = '20000000-0000-4000-8000-000000000002';

        const resolveQuery = async (params: RunViewParams): Promise<RunViewResult> => {
            if (params.EntityName === GITHUB_REPOSITORIES_ENTITY_NAME) {
                return {
                    Success: true,
                    Results: [
                        {
                            ID: repoMirrorId,
                            Owner: 'MemberJunction',
                            Name: 'bizapps-tasks-github',
                            DefaultBranch: 'next',
                            IsTracked: true,
                            ImportRule: 'AssignedOnly',
                            CompanyIntegrationID: ciMirrorId,
                        },
                        {
                            ID: repoRestId,
                            Owner: 'AcmeCorp',
                            Name: 'portal',
                            DefaultBranch: 'main',
                            IsTracked: true,
                            ImportRule: 'All',
                        },
                    ],
                    RowCount: 2,
                    TotalRowCount: 2,
                    ExecutionTime: 1,
                    ErrorMessage: '',
                };
            }
            if (params.EntityName === COMPANY_INTEGRATIONS_ENTITY_NAME) {
                return {
                    Success: true,
                    Results: [
                        {
                            ID: ciMirrorId,
                            Integration: 'GitHub',
                            IsActive: true,
                            Configuration: JSON.stringify({ owner: 'MemberJunction' }),
                        },
                    ],
                    RowCount: 1,
                    TotalRowCount: 1,
                    ExecutionTime: 1,
                    ErrorMessage: '',
                };
            }
            if (params.EntityName === COMPANY_INTEGRATION_ENTITY_MAPS_ENTITY_NAME) {
                return {
                    Success: true,
                    Results: [
                        {
                            ID: '30000000-0000-4000-8000-000000000001',
                            CompanyIntegrationID: ciMirrorId,
                            ExternalObjectName: 'pull_requests',
                            SyncEnabled: true,
                            Status: 'Active',
                        },
                    ],
                    RowCount: 1,
                    TotalRowCount: 1,
                    ExecutionTime: 1,
                    ErrorMessage: '',
                };
            }
            if (params.EntityName === GITHUB_PR_TASKS_ENTITY_NAME) {
                return {
                    Success: true,
                    Results: [{ RepositoryID: repoMirrorId, LastSyncedAt: '2026-11-29T12:00:00.000Z' }],
                    RowCount: 1,
                    TotalRowCount: 1,
                    ExecutionTime: 1,
                    ErrorMessage: '',
                };
            }
            if (params.EntityName === ACTION_EXECUTION_LOGS_ENTITY_NAME) {
                return {
                    Success: true,
                    Results: [
                        {
                            ID: '40000000-0000-4000-8000-000000000001',
                            ResultCode: 'SUCCESS',
                            StartedAt: '2026-11-29T12:05:00.000Z',
                        },
                    ],
                    RowCount: 1,
                    TotalRowCount: 1,
                    ExecutionTime: 1,
                    ErrorMessage: '',
                };
            }
            return {
                Success: true,
                Results: [],
                RowCount: 0,
                TotalRowCount: 0,
                ExecutionTime: 1,
                ErrorMessage: '',
            };
        };

        const runViewProvider: Partial<IRunViewProvider> = {
            RunView: vi.fn(async (params: RunViewParams): Promise<RunViewResult> => {
                singleCalls.push(params);
                return resolveQuery(params);
            }),
            RunViews: vi.fn(async (views: RunViewParams[]): Promise<RunViewResult[]> => {
                batchCalls.push(views);
                return Promise.all(views.map((v) => resolveQuery(v)));
            }),
        };

        const fakeProvider: Partial<IMetadataProvider & IRunViewProvider> = {
            ...runViewProvider,
            CurrentUser: currentUser,
            Entities: [],
        };

        widget.Provider = fakeProvider as IMetadataProvider;
        await widget.loadContent();

        expect(widget.ErrorMessage).toBeNull();
        expect(singleCalls).toHaveLength(0);
        // 1 batch from GitHubTasksEngineBase.EnsureLoaded + 1 batch from widget telemetry
        expect(batchCalls).toHaveLength(2);
        const telemetryBatches = batchCalls.filter((b) =>
            b.some((q) => q.EntityName === COMPANY_INTEGRATION_ENTITY_MAPS_ENTITY_NAME),
        );
        expect(telemetryBatches).toHaveLength(1);
        expect(telemetryBatches[0]?.every((q) => q.ResultType === 'simple')).toBe(true);
        expect(widget.Summary.TrackedRepositoryCount).toBe(2);
        expect(widget.Summary.ConnectorMirrorCount).toBe(1);
        expect(widget.Summary.GitHubRestCount).toBe(1);
        expect(widget.Summary.SyncModeSummary).toBe('Mirror + REST');
        expect(widget.Summary.WebhookHealthStatus).toBe('Healthy');

        // Second reload reuses warm GitHubTasksEngineBase cache (zero repeat Git Hub Repositories queries)
        batchCalls.length = 0;
        await widget.loadContent();
        expect(batchCalls).toHaveLength(1);
        expect(batchCalls[0]?.some((q) => q.EntityName === GITHUB_REPOSITORIES_ENTITY_NAME)).toBe(false);

        // Verify CanRead permission gating skips unreadable entities
        const deniedRepoEntity = new EntityInfo({ ID: 'e-repo', Name: GITHUB_REPOSITORIES_ENTITY_NAME });
        vi.spyOn(deniedRepoEntity, 'GetUserPermisions').mockReturnValue({
            CanRead: false,
            CanCreate: false,
            CanUpdate: false,
            CanDelete: false,
        } as ReturnType<EntityInfo['GetUserPermisions']>);
        const allowedIssueEntity = new EntityInfo({ ID: 'e-issue', Name: GITHUB_ISSUE_TASKS_ENTITY_NAME });
        vi.spyOn(allowedIssueEntity, 'GetUserPermisions').mockReturnValue({
            CanRead: true,
            CanCreate: false,
            CanUpdate: false,
            CanDelete: false,
        } as ReturnType<EntityInfo['GetUserPermisions']>);

        batchCalls.length = 0;
        singleCalls.length = 0;
        const gatedProvider: Partial<IMetadataProvider & IRunViewProvider> = {
            ...runViewProvider,
            CurrentUser: currentUser,
            Entities: [deniedRepoEntity, allowedIssueEntity],
            EntityByName: (name: string) =>
                [deniedRepoEntity, allowedIssueEntity].find((e) => e.Name === name),
        };
        GitHubTasksEngineBase.Instance.ResetCaches();
        widget.Provider = gatedProvider as IMetadataProvider;
        await widget.loadContent();

        expect(singleCalls.filter((q) => q.EntityName === GITHUB_REPOSITORIES_ENTITY_NAME)).toHaveLength(0);
        expect(batchCalls.flat().some((q) => q.EntityName === GITHUB_REPOSITORIES_ENTITY_NAME)).toBe(false);
        expect(batchCalls[0]?.map((q) => q.EntityName)).toEqual([GITHUB_ISSUE_TASKS_ENTITY_NAME]);
    });

    it('composes MJ UI Primitives, enforces pure --mj-* tokens, zero any/unknown/localStorage, and clean public-api', () => {
        const html = readWidgetFile('github-sync-health-widget.component.html');
        const css = readWidgetFile('github-sync-health-widget.component.css');
        const ts = readWidgetFile('github-sync-health-widget.component.ts');
        const publicApi = readFileSync(join(ANGULAR_SRC_DIR, 'public-api.ts'), 'utf8');

        expect(html).toContain('<mj-surface');
        expect(html).toContain('<mj-card');
        expect(html).toContain('<mj-stat-tile');
        expect(html).toContain('<mj-badge');
        expect(html).toContain('<mj-row');
        expect(html).toContain('<mj-icon');

        expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        expect(css).not.toMatch(/\brgba?\s*\(/i);
        expect(css).not.toMatch(/\bhsla?\s*\(/i);
        expect(css).toContain('var(--mj-');

        expect(ts).not.toMatch(/\bas\s+any\b|:\s*any\b/);
        expect(ts).not.toMatch(/\bas\s+unknown\b/);
        expect(ts).not.toContain('.Get(');
        expect(ts).not.toContain('.Set(');
        expect(ts).not.toContain('localStorage');
        expect(ts).not.toContain('window.print');

        expect(publicApi).not.toContain('@memberjunction/ui-primitives-core');
        expect(publicApi).not.toContain('@memberjunction/ng-dashboard-viewer');
    });
});
