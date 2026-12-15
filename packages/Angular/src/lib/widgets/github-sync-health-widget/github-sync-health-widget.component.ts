import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    Input,
} from '@angular/core';
import { LogError, RunView, type RunViewParams } from '@memberjunction/core';
import { RegisterClass } from '@memberjunction/global';
import {
    BaseDashboardPart,
    BuildWidgetDiscoveryFromCompiledClass,
} from '@memberjunction/ng-dashboard-viewer';
import {
    MJBadgeComponent,
    MJCardBodyDirective,
    MJCardComponent,
    MJCardHeaderDirective,
    MJIconComponent,
    MJRowComponent,
    MJRowContentDirective,
    MJRowLeadingDirective,
    MJRowTrailingDirective,
    MJStatTileComponent,
    MJSurfaceBodyDirective,
    MJSurfaceComponent,
    MJSurfaceHeaderDirective,
} from '@memberjunction/ui-primitives-core/angular';
import { GitHubTasksEngineBase } from '@mj-biz-apps/tasks-github-entities';
import {
    BuildTrackedRepositoryCards,
    BuildWebhookDeliveryRows,
} from '../../tasks-github-ui.helpers.js';
import {
    ACTION_EXECUTION_LOGS_ENTITY_NAME,
    COMPANY_INTEGRATION_ENTITY_MAPS_ENTITY_NAME,
    COMPANY_INTEGRATIONS_ENTITY_NAME,
    GITHUB_ISSUE_TASKS_ENTITY_NAME,
    GITHUB_PR_TASKS_ENTITY_NAME,
    GITHUB_REPOSITORIES_ENTITY_NAME,
    GITHUB_WEBHOOK_DELIVERIES_ENTITY_CANDIDATES,
    HANDLE_GITHUB_TASKS_WEBHOOK_ACTION_ID,
    type CompanyIntegrationEntityMapSummaryInput,
    type CompanyIntegrationSummaryInput,
    type GitHubRepositoryCardInput,
    type RawWebhookDeliveryRecordInput,
    type TrackedRepositoryCardViewModel,
    type WebhookDeliveryRowViewModel,
} from '../../tasks-github-ui.models.js';
import {
    BaseTasksGitHubWidgetComponent,
    TASKS_GITHUB_SOURCE_APP,
    type TasksGitHubWidgetDiscoveryMetadata,
    type TasksGitHubWidgetHostProps,
    type TasksGitHubWidgetHostSurface,
    type TasksGitHubWidgetTone,
} from '../tasks-github-widget-base.js';

type WidgetHostProps = TasksGitHubWidgetHostProps;

/** Registered `BaseDashboardPart` ClassFactory key for {@link GitHubSyncHealthWidgetComponent}. */
export const TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS = 'TasksGitHubSyncHealthWidget';

const DEFAULT_MAX_REPOSITORIES = 5;
const MAX_REPOSITORIES_CAP = 20;
const SYNC_TIMESTAMP_SAMPLE_LIMIT = 250;
const WEBHOOK_DELIVERY_SAMPLE_LIMIT = 15;
const VISIBLE_DELIVERIES_LIMIT = 3;

interface RepositorySyncTimestampRow {
    RepositoryID?: string | null;
    LastSyncedAt?: Date | string | null;
}

/** Sync transport mode summary across tracked repositories. */
export type GitHubSyncModeSummary = 'Mirror + REST' | 'ConnectorMirror' | 'GitHubREST' | 'Unconfigured';

/** Webhook delivery health classification. */
export type GitHubWebhookHealthStatus = 'Healthy' | 'Degraded' | 'Error' | 'Idle';

/** Computed summary view model rendered by {@link GitHubSyncHealthWidgetComponent}. */
export interface GitHubSyncHealthSummary {
    TotalRepositoryCount: number;
    TrackedRepositoryCount: number;
    UntrackedRepositoryCount: number;
    ConnectorMirrorCount: number;
    GitHubRestCount: number;
    SyncModeSummary: GitHubSyncModeSummary;
    SyncModeTone: TasksGitHubWidgetTone;
    WebhookRecentCount: number;
    WebhookSuccessCount: number;
    WebhookWarningCount: number;
    WebhookFailureCount: number;
    WebhookHealthStatus: GitHubWebhookHealthStatus;
    WebhookHealthTone: TasksGitHubWidgetTone;
    OverallHealthLabel: string;
    OverallHealthTone: TasksGitHubWidgetTone;
    VisibleRepositories: readonly TrackedRepositoryCardViewModel[];
    RecentDeliveries: readonly WebhookDeliveryRowViewModel[];
}

const SYNC_HEALTH_SUPPORTED_SURFACES: readonly TasksGitHubWidgetHostSurface[] = [
    'home',
    'dashboard',
    'tray',
    'desktop-widget',
];

const SYNC_HEALTH_SETTINGS_SCHEMA: TasksGitHubWidgetDiscoveryMetadata['SettingsSchema'] = {
    type: 'object',
    title: 'GitHub Sync Health Settings',
    properties: {
        maxItems: {
            type: 'integer',
            title: 'Maximum repositories shown',
            description: 'Caps the number of tracked GitHub repositories rendered in the health list.',
            minimum: 1,
            maximum: MAX_REPOSITORIES_CAP,
            default: DEFAULT_MAX_REPOSITORIES,
        },
    },
    additionalProperties: false,
};

const BASE_SYNC_HEALTH_DISCOVERY = BuildWidgetDiscoveryFromCompiledClass(
    TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS,
    {
        Name: 'GitHubSyncHealth',
        Title: 'GitHub Sync Health',
        Description:
            'Tracks GitHub repository coverage, @memberjunction/connector-github mirror vs. REST status, and recent webhook delivery health.',
        Icon: 'fa-brands fa-github',
        SupportedSurfaces: SYNC_HEALTH_SUPPORTED_SURFACES,
        DefaultSizeClass: 'md',
        DefaultColSpan: 6,
        DefaultRowSpan: 2,
        Properties: [
            {
                name: 'maxItems',
                type: 'number',
                required: false,
                defaultValue: DEFAULT_MAX_REPOSITORIES,
                description: 'Maximum number of tracked repositories shown.',
            },
        ],
        SettingsSchema: SYNC_HEALTH_SETTINGS_SCHEMA,
    },
);

/** Canonical discovery metadata for {@link GitHubSyncHealthWidgetComponent}. */
export const GITHUB_SYNC_HEALTH_WIDGET_METADATA: TasksGitHubWidgetDiscoveryMetadata = {
    ...BASE_SYNC_HEALTH_DISCOVERY,
    id: TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS,
    title: 'GitHub Sync Health',
    description:
        'Tracks GitHub repository coverage, @memberjunction/connector-github mirror vs. REST status, and recent webhook delivery health.',
    category: 'Tasks & GitHub',
    icon: 'fa-brands fa-github',
    kind: 'compiled-angular',
    classRegistrationKey: TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS,
    supportedSurfaces: SYNC_HEALTH_SUPPORTED_SURFACES,
    defaultSizeClass: 'md',
    defaultSpan: {
        colSpan: 6,
        rowSpan: 2,
    },
    sourceApp: TASKS_GITHUB_SOURCE_APP,
};

/**
 * Pure deterministic summary computation for {@link GitHubSyncHealthWidgetComponent}.
 */
export function ComputeGitHubSyncHealthSummary(params: {
    repositoryCards: readonly TrackedRepositoryCardViewModel[];
    webhookDeliveries: readonly WebhookDeliveryRowViewModel[];
    maxItems?: number;
}): GitHubSyncHealthSummary {
    const cards = params.repositoryCards;
    const deliveries = params.webhookDeliveries;
    const cappedMax = Math.max(
        1,
        Math.min(
            typeof params.maxItems === 'number' && Number.isFinite(params.maxItems)
                ? Math.floor(params.maxItems)
                : DEFAULT_MAX_REPOSITORIES,
            MAX_REPOSITORIES_CAP,
        ),
    );

    const trackedCards = cards.filter((c) => c.IsTracked);
    const activeScope = trackedCards.length > 0 ? trackedCards : cards;
    const connectorMirrorCount = activeScope.filter((c) => c.SyncSourceBadge === 'ConnectorMirror').length;
    const githubRestCount = activeScope.filter((c) => c.SyncSourceBadge === 'GitHubREST').length;

    let syncModeSummary: GitHubSyncModeSummary;
    let syncModeTone: TasksGitHubWidgetTone;
    if (trackedCards.length === 0) {
        syncModeSummary = 'Unconfigured';
        syncModeTone = 'neutral';
    } else if (connectorMirrorCount > 0 && githubRestCount > 0) {
        syncModeSummary = 'Mirror + REST';
        syncModeTone = 'info';
    } else if (connectorMirrorCount > 0) {
        syncModeSummary = 'ConnectorMirror';
        syncModeTone = 'success';
    } else {
        syncModeSummary = 'GitHubREST';
        syncModeTone = 'info';
    }

    const webhookSuccessCount = deliveries.filter((d) => d.StatusTone === 'success').length;
    const webhookWarningCount = deliveries.filter((d) => d.StatusTone === 'warning').length;
    const webhookFailureCount = deliveries.filter((d) => d.StatusTone === 'error').length;

    let webhookHealthStatus: GitHubWebhookHealthStatus;
    let webhookHealthTone: TasksGitHubWidgetTone;
    if (deliveries.length === 0) {
        webhookHealthStatus = 'Idle';
        webhookHealthTone = 'neutral';
    } else if (webhookFailureCount > 0 && webhookSuccessCount === 0) {
        webhookHealthStatus = 'Error';
        webhookHealthTone = 'error';
    } else if (webhookFailureCount > 0 || webhookWarningCount > 0) {
        webhookHealthStatus = 'Degraded';
        webhookHealthTone = 'warning';
    } else {
        webhookHealthStatus = 'Healthy';
        webhookHealthTone = 'success';
    }

    let overallHealthLabel: string;
    let overallHealthTone: TasksGitHubWidgetTone;
    if (trackedCards.length === 0 && deliveries.length === 0) {
        overallHealthLabel = 'Idle';
        overallHealthTone = 'neutral';
    } else if (webhookHealthStatus === 'Error') {
        overallHealthLabel = 'Webhook Error';
        overallHealthTone = 'error';
    } else if (webhookHealthStatus === 'Degraded' || trackedCards.length === 0) {
        overallHealthLabel = 'Attention';
        overallHealthTone = 'warning';
    } else {
        overallHealthLabel = 'Healthy';
        overallHealthTone = 'success';
    }

    return {
        TotalRepositoryCount: cards.length,
        TrackedRepositoryCount: trackedCards.length,
        UntrackedRepositoryCount: Math.max(0, cards.length - trackedCards.length),
        ConnectorMirrorCount: connectorMirrorCount,
        GitHubRestCount: githubRestCount,
        SyncModeSummary: syncModeSummary,
        SyncModeTone: syncModeTone,
        WebhookRecentCount: deliveries.length,
        WebhookSuccessCount: webhookSuccessCount,
        WebhookWarningCount: webhookWarningCount,
        WebhookFailureCount: webhookFailureCount,
        WebhookHealthStatus: webhookHealthStatus,
        WebhookHealthTone: webhookHealthTone,
        OverallHealthLabel: overallHealthLabel,
        OverallHealthTone: overallHealthTone,
        VisibleRepositories: activeScope.slice(0, cappedMax),
        RecentDeliveries: deliveries.slice(0, VISIBLE_DELIVERIES_LIMIT),
    };
}

/**
 * Pluggable compiled Angular dashboard widget displaying GitHub Sync Health:
 * tracked repositories, `@memberjunction/connector-github` mirror vs. REST sync status,
 * and recent webhook delivery health across `home`, `dashboard`, `tray`, and `desktop-widget` surfaces.
 */
@RegisterClass(BaseDashboardPart, TASKS_GITHUB_SYNC_HEALTH_WIDGET_CLASS)
@Component({
    standalone: true,
    selector: 'mj-tasks-github-sync-health-widget',
    imports: [
        MJSurfaceComponent,
        MJSurfaceHeaderDirective,
        MJSurfaceBodyDirective,
        MJCardComponent,
        MJCardHeaderDirective,
        MJCardBodyDirective,
        MJStatTileComponent,
        MJBadgeComponent,
        MJRowComponent,
        MJRowLeadingDirective,
        MJRowContentDirective,
        MJRowTrailingDirective,
        MJIconComponent,
    ],
    templateUrl: './github-sync-health-widget.component.html',
    styleUrls: ['./github-sync-health-widget.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitHubSyncHealthWidgetComponent
    extends BaseTasksGitHubWidgetComponent
    implements WidgetHostProps
{
    /** Canonical discovery descriptor consumed by `DiscoverCompiledWidgets` and catalog pickers. */
    public static readonly WidgetDiscoveryMetadata: TasksGitHubWidgetDiscoveryMetadata =
        GITHUB_SYNC_HEALTH_WIDGET_METADATA;

    @Input() public MaxItems: number = DEFAULT_MAX_REPOSITORIES;

    public Summary: GitHubSyncHealthSummary = ComputeGitHubSyncHealthSummary({
        repositoryCards: [],
        webhookDeliveries: [],
        maxItems: DEFAULT_MAX_REPOSITORIES,
    });

    constructor(cdr: ChangeDetectorRef) {
        super(cdr);
    }

    public get EffectiveMaxItems(): number {
        return this.resolveMaxItems(DEFAULT_MAX_REPOSITORIES, this.MaxItems, MAX_REPOSITORIES_CAP);
    }

    public override async loadContent(): Promise<void> {
        this.ErrorMessage = null;
        const provider = this.ProviderToUse;
        if (!provider) {
            this.applySummary(
                ComputeGitHubSyncHealthSummary({
                    repositoryCards: [],
                    webhookDeliveries: [],
                    maxItems: this.EffectiveMaxItems,
                }),
            );
            return;
        }

        this.IsLoading = true;
        this.cdr.markForCheck();

        try {
            const currentUser = provider.CurrentUser;
            const rv = RunView.FromMetadataProvider(provider);
            const engine = GitHubTasksEngineBase.Instance;

            const batchQueries: RunViewParams[] = [];
            const indices: {
                entityMaps?: number;
                companyIntegrations?: number;
                issueSyncTimestamps?: number;
                prSyncTimestamps?: number;
                webhookDeliveries?: number;
            } = {};

            if (this.canReadEntity(provider, COMPANY_INTEGRATION_ENTITY_MAPS_ENTITY_NAME, currentUser)) {
                indices.entityMaps = batchQueries.length;
                batchQueries.push({
                    EntityName: COMPANY_INTEGRATION_ENTITY_MAPS_ENTITY_NAME,
                    ExtraFilter: "ExternalObjectName IN ('issues', 'pull_requests', 'repositories', 'commits')",
                    MaxRows: 100,
                    ResultType: 'simple',
                });
            }

            if (this.canReadEntity(provider, COMPANY_INTEGRATIONS_ENTITY_NAME, currentUser)) {
                indices.companyIntegrations = batchQueries.length;
                batchQueries.push({
                    EntityName: COMPANY_INTEGRATIONS_ENTITY_NAME,
                    ExtraFilter: "Integration = 'GitHub'",
                    MaxRows: 50,
                    ResultType: 'simple',
                });
            }

            if (this.canReadEntity(provider, GITHUB_ISSUE_TASKS_ENTITY_NAME, currentUser)) {
                indices.issueSyncTimestamps = batchQueries.length;
                batchQueries.push({
                    EntityName: GITHUB_ISSUE_TASKS_ENTITY_NAME,
                    ExtraFilter: 'RepositoryID IS NOT NULL AND LastSyncedAt IS NOT NULL',
                    Fields: ['RepositoryID', 'LastSyncedAt'],
                    OrderBy: 'LastSyncedAt DESC',
                    MaxRows: SYNC_TIMESTAMP_SAMPLE_LIMIT,
                    ResultType: 'simple',
                });
            }

            if (this.canReadEntity(provider, GITHUB_PR_TASKS_ENTITY_NAME, currentUser)) {
                indices.prSyncTimestamps = batchQueries.length;
                batchQueries.push({
                    EntityName: GITHUB_PR_TASKS_ENTITY_NAME,
                    ExtraFilter: 'RepositoryID IS NOT NULL AND LastSyncedAt IS NOT NULL',
                    Fields: ['RepositoryID', 'LastSyncedAt'],
                    OrderBy: 'LastSyncedAt DESC',
                    MaxRows: SYNC_TIMESTAMP_SAMPLE_LIMIT,
                    ResultType: 'simple',
                });
            }

            const webhookEntityName = this.resolveWebhookEntityName();
            if (webhookEntityName && this.canReadEntity(provider, webhookEntityName, currentUser)) {
                indices.webhookDeliveries = batchQueries.length;
                batchQueries.push(
                    webhookEntityName === ACTION_EXECUTION_LOGS_ENTITY_NAME
                        ? {
                              EntityName: ACTION_EXECUTION_LOGS_ENTITY_NAME,
                              ExtraFilter: `ActionID = '${HANDLE_GITHUB_TASKS_WEBHOOK_ACTION_ID}'`,
                              OrderBy: 'StartedAt DESC',
                              MaxRows: WEBHOOK_DELIVERY_SAMPLE_LIMIT,
                              ResultType: 'simple',
                          }
                        : {
                              EntityName: webhookEntityName,
                              OrderBy: '__mj_CreatedAt DESC',
                              MaxRows: WEBHOOK_DELIVERY_SAMPLE_LIMIT,
                              ResultType: 'simple',
                          },
                );
            }

            const canReadRepos = this.canReadEntity(provider, GITHUB_REPOSITORIES_ENTITY_NAME, currentUser);
            const [, batchResults] = await Promise.all([
                canReadRepos ? engine.EnsureLoaded(currentUser, provider) : Promise.resolve(),
                batchQueries.length > 0 ? rv.RunViews(batchQueries, currentUser) : Promise.resolve([]),
            ]);

            if (this.isDestroyed) {
                return;
            }

            const failedBatch = batchResults.find((res) => res && res.Success === false);
            if (failedBatch && batchResults.every((res) => !res?.Success)) {
                throw new Error(failedBatch.ErrorMessage || 'Unable to query GitHub sync health telemetry.');
            }

            const repoRows: readonly GitHubRepositoryCardInput[] = canReadRepos ? engine.Repositories : [];
            const entityMapRows =
                indices.entityMaps !== undefined && batchResults[indices.entityMaps]?.Success
                    ? ((batchResults[indices.entityMaps].Results as
                          | CompanyIntegrationEntityMapSummaryInput[]
                          | undefined) ?? [])
                    : [];
            const companyIntegrationRows =
                indices.companyIntegrations !== undefined && batchResults[indices.companyIntegrations]?.Success
                    ? ((batchResults[indices.companyIntegrations].Results as
                          | CompanyIntegrationSummaryInput[]
                          | undefined) ?? [])
                    : [];
            const issueTsRows =
                indices.issueSyncTimestamps !== undefined && batchResults[indices.issueSyncTimestamps]?.Success
                    ? ((batchResults[indices.issueSyncTimestamps].Results as
                          | RepositorySyncTimestampRow[]
                          | undefined) ?? [])
                    : [];
            const prTsRows =
                indices.prSyncTimestamps !== undefined && batchResults[indices.prSyncTimestamps]?.Success
                    ? ((batchResults[indices.prSyncTimestamps].Results as
                          | RepositorySyncTimestampRow[]
                          | undefined) ?? [])
                    : [];
            const rawDeliveryRows =
                indices.webhookDeliveries !== undefined && batchResults[indices.webhookDeliveries]?.Success
                    ? ((batchResults[indices.webhookDeliveries].Results as
                          | RawWebhookDeliveryRecordInput[]
                          | undefined) ?? [])
                    : [];

            const lastSyncedMap = this.aggregateRepositoryLastSynced([...issueTsRows, ...prTsRows]);
            const repositoryCards = BuildTrackedRepositoryCards({
                repositories: repoRows,
                entityMaps: entityMapRows,
                companyIntegrations: companyIntegrationRows,
                lastSyncedByRepositoryID: lastSyncedMap,
            });
            const webhookDeliveries = BuildWebhookDeliveryRows(rawDeliveryRows);

            this.applySummary(
                ComputeGitHubSyncHealthSummary({
                    repositoryCards,
                    webhookDeliveries,
                    maxItems: this.EffectiveMaxItems,
                }),
            );
        } catch (err) {
            if (this.isDestroyed) {
                return;
            }
            const msg = err instanceof Error ? err.message : 'Unable to load GitHub Sync Health.';
            LogError(`GitHubSyncHealthWidgetComponent.loadContent failed: ${msg}`);
            this.ErrorMessage = msg;
            this.applySummary(
                ComputeGitHubSyncHealthSummary({
                    repositoryCards: [],
                    webhookDeliveries: [],
                    maxItems: this.EffectiveMaxItems,
                }),
            );
        } finally {
            if (!this.isDestroyed) {
                this.IsLoading = false;
                this.cdr.markForCheck();
            }
        }
    }

    public OnOpenRepository(repo: TrackedRepositoryCardViewModel): void {
        this.openEntityRecord(GITHUB_REPOSITORIES_ENTITY_NAME, repo.ID);
    }

    public OnOpenSyncConsole(tab: 'repositories' | 'webhooks' = 'repositories'): void {
        this.openGitHubSyncConsole(tab);
    }

    public GetSyncSourceTone(badge: TrackedRepositoryCardViewModel['SyncSourceBadge']): TasksGitHubWidgetTone {
        return badge === 'ConnectorMirror' ? 'success' : 'info';
    }

    public GetSyncSourceShortLabel(badge: TrackedRepositoryCardViewModel['SyncSourceBadge']): string {
        return badge === 'ConnectorMirror' ? 'ConnectorMirror' : 'GitHubREST';
    }

    public GetWebhookIconName(status: GitHubWebhookHealthStatus): string {
        switch (status) {
            case 'Healthy':
                return 'check';
            case 'Error':
                return 'alert-triangle';
            case 'Degraded':
                return 'activity';
            default:
                return 'info';
        }
    }

    private resolveWebhookEntityName(): string | null {
        const entities = Array.isArray(this.ProviderToUse?.Entities) ? this.ProviderToUse.Entities : [];
        if (entities.length === 0) {
            return ACTION_EXECUTION_LOGS_ENTITY_NAME;
        }
        for (const candidate of GITHUB_WEBHOOK_DELIVERIES_ENTITY_CANDIDATES) {
            if (entities.some((e) => e.Name === candidate)) {
                return candidate;
            }
        }
        if (entities.some((e) => e.Name === ACTION_EXECUTION_LOGS_ENTITY_NAME)) {
            return ACTION_EXECUTION_LOGS_ENTITY_NAME;
        }
        return null;
    }

    private aggregateRepositoryLastSynced(rows: readonly RepositorySyncTimestampRow[]): Map<string, string> {
        const latestByRepo = new Map<string, string>();
        for (const row of rows) {
            const repoId = row.RepositoryID?.trim();
            if (!repoId || row.LastSyncedAt == null) {
                continue;
            }
            const parsed = row.LastSyncedAt instanceof Date ? row.LastSyncedAt : new Date(row.LastSyncedAt);
            if (Number.isNaN(parsed.getTime())) {
                continue;
            }
            const iso = parsed.toISOString();
            const key = repoId.toLowerCase();
            const existing = latestByRepo.get(key);
            if (!existing || iso > existing) {
                latestByRepo.set(key, iso);
            }
        }
        return latestByRepo;
    }

    private applySummary(summary: GitHubSyncHealthSummary): void {
        this.Summary = summary;
        this.cdr.markForCheck();
    }
}

/**
 * Tree-shaking retention helper so `@RegisterClass(BaseDashboardPart, 'TasksGitHubSyncHealthWidget')`
 * survives production ESBuild dead-code elimination.
 */
export function LoadGitHubSyncHealthWidget(): void {
    void GitHubSyncHealthWidgetComponent;
}
