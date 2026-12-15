import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    Input,
} from '@angular/core';
import { LogError, RunView, type RunViewParams } from '@memberjunction/core';
import { IsValidUUID, RegisterClass } from '@memberjunction/global';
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
    MJSurfaceBodyDirective,
    MJSurfaceComponent,
    MJSurfaceHeaderDirective,
} from '@memberjunction/ui-primitives-core/angular';
import {
    BuildGitHubWorkItemViewModels,
    FilterGitHubWorkItems,
} from '../../tasks-github-ui.helpers.js';
import {
    GITHUB_ISSUE_TASKS_ENTITY_NAME,
    GITHUB_PR_TASKS_ENTITY_NAME,
    type GitHubIssueWorkItemInput,
    type GitHubPullRequestWorkItemInput,
    type GitHubWorkItemTone,
    type GitHubWorkItemViewModel,
    type GitHubWorkPanelFilter,
} from '../../tasks-github-ui.models.js';
import {
    BaseTasksGitHubWidgetComponent,
    TASKS_GITHUB_SOURCE_APP,
    type TasksGitHubWidgetDiscoveryMetadata,
    type TasksGitHubWidgetHostProps,
    type TasksGitHubWidgetHostSurface,
    type TasksGitHubWidgetSurface,
    type TasksGitHubWidgetTone,
} from '../tasks-github-widget-base.js';

type WidgetHostProps = TasksGitHubWidgetHostProps;

/** Registered `BaseDashboardPart` ClassFactory key for {@link GitHubLinkedWorkWidgetComponent}. */
export const TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS = 'TasksGitHubLinkedWorkWidget';

const DEFAULT_MAX_LINKED_ITEMS = 8;
const MAX_LINKED_ITEMS_CAP = 25;
const LINKED_WORK_QUERY_LIMIT = 50;

/** Computed summary view model rendered by {@link GitHubLinkedWorkWidgetComponent}. */
export interface GitHubLinkedWorkSummary {
    AllItems: readonly GitHubWorkItemViewModel[];
    VisibleItems: readonly GitHubWorkItemViewModel[];
    PullRequestCount: number;
    IssueCount: number;
    OpenCount: number;
    TotalCount: number;
    FilteredCount: number;
}

const LINKED_WORK_MJ_SURFACES: readonly TasksGitHubWidgetHostSurface[] = ['home', 'dashboard', 'companion'];
const LINKED_WORK_SUPPORTED_SURFACES: readonly TasksGitHubWidgetSurface[] = [
    'home',
    'dashboard',
    'mobile',
];

const LINKED_WORK_SETTINGS_SCHEMA: TasksGitHubWidgetDiscoveryMetadata['SettingsSchema'] = {
    type: 'object',
    title: 'GitHub Linked Work Settings',
    properties: {
        maxItems: {
            type: 'integer',
            title: 'Maximum linked items shown',
            description: 'Caps the number of linked GitHub PR and Issue tasks rendered in the feed.',
            minimum: 1,
            maximum: MAX_LINKED_ITEMS_CAP,
            default: DEFAULT_MAX_LINKED_ITEMS,
        },
        kindFilter: {
            type: 'string',
            title: 'Default item filter',
            description: 'Filter linked work items to all items, pull requests only, or issues only.',
            enum: ['all', 'prs', 'issues'],
            default: 'all',
        },
        repositoryId: {
            type: 'string',
            title: 'Repository ID filter',
            description: 'Optional GitHubRepository UUID to scope linked PR and Issue tasks.',
        },
    },
    additionalProperties: false,
};

const BASE_LINKED_WORK_DISCOVERY = BuildWidgetDiscoveryFromCompiledClass(
    TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS,
    {
        Name: 'GitHubLinkedWork',
        Title: 'GitHub Linked Work',
        Description:
            'Displays synced GitHub Pull Requests and Issues linked to BizApps Tasks with state, review, and CI check badges.',
        Icon: 'fa-solid fa-code-pull-request',
        SupportedSurfaces: LINKED_WORK_MJ_SURFACES,
        DefaultSizeClass: 'md',
        DefaultColSpan: 6,
        DefaultRowSpan: 2,
        Properties: [
            {
                name: 'maxItems',
                type: 'number',
                required: false,
                defaultValue: DEFAULT_MAX_LINKED_ITEMS,
                description: 'Maximum number of linked PR/Issue tasks shown.',
            },
            {
                name: 'kindFilter',
                type: 'string',
                required: false,
                defaultValue: 'all',
                description: 'Filter mode: all, prs, or issues.',
            },
            {
                name: 'repositoryId',
                type: 'string',
                required: false,
                description: 'Optional GitHubRepository UUID filter.',
            },
        ],
        SettingsSchema: LINKED_WORK_SETTINGS_SCHEMA,
    },
);

/** Canonical discovery metadata for {@link GitHubLinkedWorkWidgetComponent}. */
export const GITHUB_LINKED_WORK_WIDGET_METADATA: TasksGitHubWidgetDiscoveryMetadata = {
    ...BASE_LINKED_WORK_DISCOVERY,
    id: TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS,
    title: 'GitHub Linked Work',
    description:
        'Displays synced GitHub Pull Requests and Issues linked to BizApps Tasks with state, review, and CI check badges.',
    category: 'Tasks & GitHub',
    icon: 'fa-solid fa-code-pull-request',
    kind: 'compiled-angular',
    classRegistrationKey: TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS,
    supportedSurfaces: LINKED_WORK_SUPPORTED_SURFACES,
    defaultSizeClass: 'md',
    defaultSpan: {
        colSpan: 6,
        rowSpan: 2,
    },
    sourceApp: TASKS_GITHUB_SOURCE_APP,
};

/**
 * Parses a candidate filter token into a valid {@link GitHubWorkPanelFilter}.
 */
export function ParseLinkedWorkFilter(raw: string | null | undefined): GitHubWorkPanelFilter {
    const normalized = (raw ?? '').trim().toLowerCase();
    if (normalized === 'prs' || normalized === 'issues') {
        return normalized;
    }
    return 'all';
}

/**
 * Pure deterministic summary builder for {@link GitHubLinkedWorkWidgetComponent}.
 */
export function BuildLinkedWorkWidgetSummary(params: {
    pullRequests: readonly GitHubPullRequestWorkItemInput[];
    issues: readonly GitHubIssueWorkItemInput[];
    filter?: GitHubWorkPanelFilter;
    maxItems?: number;
}): GitHubLinkedWorkSummary {
    const allItems = BuildGitHubWorkItemViewModels({
        pullRequests: params.pullRequests,
        issues: params.issues,
    });
    const activeFilter = params.filter ?? 'all';
    const filtered = FilterGitHubWorkItems(allItems, activeFilter);
    const cappedMax = Math.max(
        1,
        Math.min(
            typeof params.maxItems === 'number' && Number.isFinite(params.maxItems)
                ? Math.floor(params.maxItems)
                : DEFAULT_MAX_LINKED_ITEMS,
            MAX_LINKED_ITEMS_CAP,
        ),
    );

    const pullRequestCount = allItems.filter((i) => i.Kind === 'PullRequest').length;
    const issueCount = allItems.filter((i) => i.Kind === 'Issue').length;
    const openCount = allItems.filter((i) => i.StateTone === 'success' || i.StateTone === 'neutral').length;

    return {
        AllItems: allItems,
        VisibleItems: filtered.slice(0, cappedMax),
        PullRequestCount: pullRequestCount,
        IssueCount: issueCount,
        OpenCount: openCount,
        TotalCount: allItems.length,
        FilteredCount: filtered.length,
    };
}

/**
 * Pluggable compiled Angular dashboard widget displaying linked GitHub Pull Requests and Issues
 * with state badges using `<mj-card>`, `<mj-row>`, and `<mj-badge>` across `home`, `dashboard`,
 * and `mobile` surfaces.
 */
@RegisterClass(BaseDashboardPart, TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS)
@Component({
    standalone: true,
    selector: 'mj-tasks-github-linked-work-widget',
    imports: [
        MJSurfaceComponent,
        MJSurfaceHeaderDirective,
        MJSurfaceBodyDirective,
        MJCardComponent,
        MJCardHeaderDirective,
        MJCardBodyDirective,
        MJRowComponent,
        MJRowLeadingDirective,
        MJRowContentDirective,
        MJRowTrailingDirective,
        MJBadgeComponent,
        MJIconComponent,
    ],
    templateUrl: './github-linked-work-widget.component.html',
    styleUrls: ['./github-linked-work-widget.component.css'],
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GitHubLinkedWorkWidgetComponent
    extends BaseTasksGitHubWidgetComponent
    implements WidgetHostProps
{
    /** Canonical discovery descriptor consumed by `DiscoverCompiledWidgets` and catalog pickers. */
    public static readonly WidgetDiscoveryMetadata: TasksGitHubWidgetDiscoveryMetadata =
        GITHUB_LINKED_WORK_WIDGET_METADATA;

    @Input() public MaxItems: number = DEFAULT_MAX_LINKED_ITEMS;
    @Input() public RepositoryID: string | null = null;

    public ActiveFilter: GitHubWorkPanelFilter = 'all';
    public Summary: GitHubLinkedWorkSummary = BuildLinkedWorkWidgetSummary({
        pullRequests: [],
        issues: [],
        filter: 'all',
        maxItems: DEFAULT_MAX_LINKED_ITEMS,
    });

    private loadedPullRequests: GitHubPullRequestWorkItemInput[] = [];
    private loadedIssues: GitHubIssueWorkItemInput[] = [];

    constructor(cdr: ChangeDetectorRef) {
        super(cdr);
    }

    public get EffectiveMaxItems(): number {
        return this.resolveMaxItems(DEFAULT_MAX_LINKED_ITEMS, this.MaxItems, MAX_LINKED_ITEMS_CAP);
    }

    public get EffectiveRepositoryID(): string | null {
        const raw = this.readSettingString('repositoryId') ?? this.RepositoryID?.trim() ?? null;
        return raw && IsValidUUID(raw) ? raw : null;
    }

    public override async loadContent(): Promise<void> {
        this.ErrorMessage = null;
        this.syncFilterFromSettings();

        const provider = this.ProviderToUse;
        if (!provider) {
            this.loadedPullRequests = [];
            this.loadedIssues = [];
            this.rebuildSummary();
            return;
        }

        const currentUser = provider.CurrentUser;
        const canReadPrs = this.canReadEntity(provider, GITHUB_PR_TASKS_ENTITY_NAME, currentUser);
        const canReadIssues = this.canReadEntity(provider, GITHUB_ISSUE_TASKS_ENTITY_NAME, currentUser);

        if (!canReadPrs && !canReadIssues) {
            this.loadedPullRequests = [];
            this.loadedIssues = [];
            this.rebuildSummary();
            return;
        }

        this.IsLoading = true;
        this.cdr.markForCheck();

        try {
            const rv = RunView.FromMetadataProvider(provider);
            const repoId = this.EffectiveRepositoryID;
            const extraFilter = repoId ? `RepositoryID = '${repoId}'` : undefined;

            const batchQueries: RunViewParams[] = [];
            let prIdx = -1;
            let issueIdx = -1;

            if (canReadPrs) {
                prIdx = batchQueries.length;
                batchQueries.push({
                    EntityName: GITHUB_PR_TASKS_ENTITY_NAME,
                    ExtraFilter: extraFilter,
                    OrderBy: '__mj_UpdatedAt DESC',
                    MaxRows: LINKED_WORK_QUERY_LIMIT,
                    ResultType: 'simple',
                });
            }

            if (canReadIssues) {
                issueIdx = batchQueries.length;
                batchQueries.push({
                    EntityName: GITHUB_ISSUE_TASKS_ENTITY_NAME,
                    ExtraFilter: extraFilter,
                    OrderBy: '__mj_UpdatedAt DESC',
                    MaxRows: LINKED_WORK_QUERY_LIMIT,
                    ResultType: 'simple',
                });
            }

            const results = await rv.RunViews(batchQueries, currentUser);
            if (this.isDestroyed) {
                return;
            }

            const prRes = prIdx >= 0 ? results[prIdx] : undefined;
            const issueRes = issueIdx >= 0 ? results[issueIdx] : undefined;

            if ((prIdx >= 0 && prRes && !prRes.Success) && (issueIdx >= 0 && issueRes && !issueRes.Success)) {
                throw new Error(
                    prRes.ErrorMessage ||
                        issueRes.ErrorMessage ||
                        'Unable to load linked GitHub pull requests and issues.',
                );
            }

            this.loadedPullRequests =
                prRes?.Success && Array.isArray(prRes.Results)
                    ? (prRes.Results as GitHubPullRequestWorkItemInput[])
                    : [];
            this.loadedIssues =
                issueRes?.Success && Array.isArray(issueRes.Results)
                    ? (issueRes.Results as GitHubIssueWorkItemInput[])
                    : [];

            this.rebuildSummary();
        } catch (err) {
            if (this.isDestroyed) {
                return;
            }
            const msg = err instanceof Error ? err.message : 'Unable to load GitHub Linked Work.';
            LogError(`GitHubLinkedWorkWidgetComponent.loadContent failed: ${msg}`);
            this.ErrorMessage = msg;
            this.loadedPullRequests = [];
            this.loadedIssues = [];
            this.rebuildSummary();
        } finally {
            if (!this.isDestroyed) {
                this.IsLoading = false;
                this.cdr.markForCheck();
            }
        }
    }

    public SetFilter(filter: GitHubWorkPanelFilter): void {
        if (this.ActiveFilter === filter) {
            return;
        }
        this.ActiveFilter = filter;
        this.persistWidgetSettings({ kindFilter: filter });
        this.rebuildSummary();
    }

    public OnOpenWorkItem(item: GitHubWorkItemViewModel): void {
        const entityName =
            item.Kind === 'PullRequest' ? GITHUB_PR_TASKS_ENTITY_NAME : GITHUB_ISSUE_TASKS_ENTITY_NAME;
        this.openEntityRecord(entityName, item.TaskID);
    }

    public MapWorkItemTone(tone: GitHubWorkItemTone | null | undefined): TasksGitHubWidgetTone {
        return tone ?? 'neutral';
    }

    public GetItemLeadingIcon(item: GitHubWorkItemViewModel): string {
        if (item.StateTone === 'error') {
            return 'alert-triangle';
        }
        if (item.StateTone === 'merged' || item.StateTone === 'success') {
            return 'check';
        }
        return 'activity';
    }

    public GetActiveEmptyMessage(): string {
        if (this.Summary.TotalCount > 0 && this.Summary.VisibleItems.length === 0) {
            if (this.ActiveFilter === 'prs') {
                return 'No linked pull requests match this filter.';
            }
            if (this.ActiveFilter === 'issues') {
                return 'No linked issues match this filter.';
            }
        }
        return 'No synced GitHub pull requests or issues found.';
    }

    private syncFilterFromSettings(): void {
        const settingFilter = this.readSettingString('kindFilter');
        if (settingFilter) {
            this.ActiveFilter = ParseLinkedWorkFilter(settingFilter);
        }
    }

    private rebuildSummary(): void {
        this.Summary = BuildLinkedWorkWidgetSummary({
            pullRequests: this.loadedPullRequests,
            issues: this.loadedIssues,
            filter: this.ActiveFilter,
            maxItems: this.EffectiveMaxItems,
        });
        this.cdr.markForCheck();
    }
}

/**
 * Tree-shaking retention helper so `@RegisterClass(BaseDashboardPart, 'TasksGitHubLinkedWorkWidget')`
 * survives production ESBuild dead-code elimination.
 */
export function LoadGitHubLinkedWorkWidget(): void {
    void GitHubLinkedWorkWidgetComponent;
}
