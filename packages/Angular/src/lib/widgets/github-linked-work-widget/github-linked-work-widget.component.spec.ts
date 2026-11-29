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
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    BuildLinkedWorkWidgetSummary,
    GITHUB_ISSUE_TASKS_ENTITY_NAME,
    GITHUB_LINKED_WORK_WIDGET_METADATA,
    GITHUB_PR_TASKS_ENTITY_NAME,
    GitHubLinkedWorkWidgetComponent,
    LoadBizAppsTasksGitHubClient,
    LoadGitHubLinkedWorkWidget,
    LoadTasksGitHubWidgets,
    ParseLinkedWorkFilter,
    TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS,
    TasksGitHubAngularModule,
    type TasksGitHubWidgetHostProps,
    type TasksGitHubWidgetJsonObject,
    type TasksGitHubWidgetOpenRecordRequest,
} from '../../../public-api.js';

type WidgetHostProps = TasksGitHubWidgetHostProps;
type JsonObject = TasksGitHubWidgetJsonObject;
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

function createLinkedWorkWidget(): GitHubLinkedWorkWidgetComponent {
    const injector = Injector.create({
        providers: [{ provide: NavigationService, useValue: { OpenEntityRecord: vi.fn(), SwitchToApp: vi.fn() } }],
    });
    return runInInjectionContext(
        injector,
        () => new GitHubLinkedWorkWidgetComponent(createMockCdr()),
    );
}

function createWidgetHostProps(overrides: Partial<WidgetHostProps> = {}): WidgetHostProps {
    return {
        componentRole: 'widget',
        surface: 'dashboard',
        placementId: 'gh-linked-work-placement-1',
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

describe('GitHubLinkedWorkWidgetComponent', () => {
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('registers under BaseDashboardPart as TasksGitHubLinkedWorkWidget and appears in DiscoverCompiledWidgets', () => {
        expect(TasksGitHubAngularModule).toBeDefined();
        LoadGitHubLinkedWorkWidget();
        LoadTasksGitHubWidgets();
        LoadBizAppsTasksGitHubClient();

        const registration = MJGlobal.Instance.ClassFactory.GetRegistration(
            BaseDashboardPart,
            TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS,
        );
        expect(registration).toBeDefined();
        expect(registration?.SubClass).toBe(GitHubLinkedWorkWidgetComponent);

        const discovered = DiscoverCompiledWidgets(BaseDashboardPart);
        const match = discovered.find(
            (w) => w.CompiledWidgetClassName === TASKS_GITHUB_LINKED_WORK_WIDGET_CLASS,
        );
        expect(match).toBeDefined();
        expect(match?.Kind).toBe('compiled-angular');
        expect(match?.Title).toBe('GitHub Linked Work');
        expect(match?.SupportedSurfaces).toEqual(['home', 'dashboard', 'companion']);
    });

    it('exposes complete WidgetDiscoveryMetadata with supportedSurfaces including home, dashboard, and mobile', () => {
        const meta = GitHubLinkedWorkWidgetComponent.WidgetDiscoveryMetadata;
        expect(meta).toEqual(GITHUB_LINKED_WORK_WIDGET_METADATA);
        expect(meta.id).toBe('TasksGitHubLinkedWorkWidget');
        expect(meta.WidgetId).toBe('TasksGitHubLinkedWorkWidget');
        expect(meta.title).toBe('GitHub Linked Work');
        expect(meta.Title).toBe('GitHub Linked Work');
        expect(meta.category).toBe('Tasks & GitHub');
        expect(meta.icon).toBe('fa-solid fa-code-pull-request');
        expect(meta.kind).toBe('compiled-angular');
        expect(meta.Kind).toBe('compiled-angular');
        expect(meta.classRegistrationKey).toBe('TasksGitHubLinkedWorkWidget');
        expect(meta.CompiledWidgetClassName).toBe('TasksGitHubLinkedWorkWidget');
        expect(meta.supportedSurfaces).toEqual(['home', 'dashboard', 'mobile']);
        expect(meta.defaultSpan).toEqual({ colSpan: 6, rowSpan: 2 });
        expect(meta.sourceApp).toBe('mj-bizapps-tasks-github');
        expect(meta.SettingsSchema?.properties['kindFilter']).toBeDefined();
        expect(meta.SettingsSchema?.properties['maxItems']).toBeDefined();
    });

    it('implements WidgetHostProps, persists kindFilter without localStorage, and opens PR/Issue records on selection', () => {
        const widget = createLinkedWorkWidget();
        const asHostProps: WidgetHostProps = widget;
        expect(asHostProps.componentRole).toBe('widget');

        const onOpenRecord = vi.fn();
        const onSaveUserSettings = vi.fn();
        const savedEvents: JsonObject[] = [];
        widget.UserSettingsChanged.subscribe((s) => savedEvents.push(s));

        widget.WidgetHostProps = createWidgetHostProps({
            surface: 'companion',
            sizeClass: 'sm',
            userSettings: { maxItems: 4, kindFilter: 'prs' },
            hostContext: { isCompact: true },
            onOpenRecord,
            onSaveUserSettings,
        });
        expect(widget.EffectiveMaxItems).toBe(4);
        expect(widget.IsCompactSurface).toBe(true);

        widget.SetFilter('issues');
        expect(widget.ActiveFilter).toBe('issues');
        expect(onSaveUserSettings).toHaveBeenCalledWith(expect.objectContaining({ kindFilter: 'issues' }));
        expect(savedEvents).toContainEqual(expect.objectContaining({ kindFilter: 'issues' }));

        widget.OnOpenWorkItem({
            TaskID: '11111111-1111-4111-8111-111111111111',
            Kind: 'PullRequest',
            Number: 42,
            NumberLabel: 'PR #42',
            Title: 'Add pluggable widget catalog',
            StateLabel: 'Open',
            StateTone: 'success',
            HtmlURL: 'https://github.com/MemberJunction/bizapps-tasks-github/pull/42',
            RepositoryFullName: 'MemberJunction/bizapps-tasks-github',
            Labels: [],
        });

        expect(onOpenRecord).toHaveBeenCalledTimes(1);
        const prOpenArg = onOpenRecord.mock.calls[0]?.[0] as WidgetOpenRecordRequest;
        expect(prOpenArg.entityName).toBe(GITHUB_PR_TASKS_ENTITY_NAME);
        expect(prOpenArg.primaryKey).toEqual([{ fieldName: 'ID', value: '11111111-1111-4111-8111-111111111111' }]);

        widget.OnOpenWorkItem({
            TaskID: '22222222-2222-4222-8222-222222222222',
            Kind: 'Issue',
            Number: 17,
            NumberLabel: 'Issue #17',
            Title: 'Document widget surfaces',
            StateLabel: 'Open',
            StateTone: 'success',
            HtmlURL: 'https://github.com/MemberJunction/bizapps-tasks-github/issues/17',
            RepositoryFullName: 'MemberJunction/bizapps-tasks-github',
            Labels: [],
        });

        expect(onOpenRecord).toHaveBeenCalledTimes(2);
        const issueOpenArg = onOpenRecord.mock.calls[1]?.[0] as WidgetOpenRecordRequest;
        expect(issueOpenArg.entityName).toBe(GITHUB_ISSUE_TASKS_ENTITY_NAME);
        expect(issueOpenArg.primaryKey).toEqual([{ fieldName: 'ID', value: '22222222-2222-4222-8222-222222222222' }]);
    });

    it('builds linked PR/Issue summary view models with state tones, filtering, and empty-filter messages', () => {
        expect(ParseLinkedWorkFilter('PRS')).toBe('prs');
        expect(ParseLinkedWorkFilter('issues')).toBe('issues');
        expect(ParseLinkedWorkFilter('unknown-value')).toBe('all');

        const summary = BuildLinkedWorkWidgetSummary({
            pullRequests: [
                {
                    ID: 'pr-1',
                    Number: 12,
                    Name: 'Implement widgets',
                    State: 'open',
                    IsDraft: false,
                    ChecksStatus: 'Passing',
                    ReviewDecision: 'APPROVED',
                    HeadBranch: 'feat/widgets',
                    BaseBranch: 'next',
                    __mj_UpdatedAt: '2026-11-29T10:00:00.000Z',
                },
                {
                    ID: 'pr-2',
                    Number: 10,
                    Name: 'Merged cleanup',
                    State: 'merged',
                    IsDraft: false,
                    __mj_UpdatedAt: '2026-11-28T10:00:00.000Z',
                },
            ],
            issues: [
                {
                    ID: 'iss-1',
                    Number: 5,
                    Name: 'Track sync telemetry',
                    State: 'open',
                    __mj_UpdatedAt: '2026-11-29T11:00:00.000Z',
                },
            ],
            filter: 'all',
            maxItems: 2,
        });

        expect(summary.TotalCount).toBe(3);
        expect(summary.PullRequestCount).toBe(2);
        expect(summary.IssueCount).toBe(1);
        expect(summary.FilteredCount).toBe(3);
        expect(summary.VisibleItems).toHaveLength(2);
        expect(summary.VisibleItems[0]?.NumberLabel).toBe('Issue #5');
        expect(summary.VisibleItems[1]?.ChecksTone).toBe('success');

        const prsOnly = BuildLinkedWorkWidgetSummary({
            pullRequests: [{ ID: 'pr-1', Number: 12, Name: 'PR 12', State: 'open', IsDraft: false }],
            issues: [{ ID: 'iss-1', Number: 5, Name: 'Issue 5', State: 'open' }],
            filter: 'prs',
        });
        expect(prsOnly.VisibleItems).toHaveLength(1);
        expect(prsOnly.VisibleItems[0]?.Kind).toBe('PullRequest');
    });

    it('batches PR and Issue RunViews (ResultType: simple), validates RepositoryID UUIDs, and handles errors', async () => {
        const widget = createLinkedWorkWidget();
        const currentUser = {
            ID: '99999999-9999-4999-8999-000000000031',
            Email: 'dev@example.com',
            Name: 'Dev User',
        } as UserInfo;

        const batchCalls: RunViewParams[][] = [];
        const singleCalls: RunViewParams[] = [];

        const validRepoId = '20000000-0000-4000-8000-000000000001';
        const runViewProvider: Partial<IRunViewProvider> = {
            RunView: vi.fn(async (params: RunViewParams): Promise<RunViewResult> => {
                singleCalls.push(params);
                return {
                    Success: true,
                    Results: [],
                    RowCount: 0,
                    TotalRowCount: 0,
                    ExecutionTime: 1,
                    ErrorMessage: '',
                };
            }),
            RunViews: vi.fn(async (views: RunViewParams[]): Promise<RunViewResult[]> => {
                batchCalls.push(views);
                return views.map((v) => {
                    if (v.EntityName === GITHUB_PR_TASKS_ENTITY_NAME) {
                        return {
                            Success: true,
                            Results: [
                                {
                                    ID: 'pr-101',
                                    Number: 101,
                                    Name: 'Widget PR',
                                    State: 'open',
                                    IsDraft: false,
                                    ChecksStatus: 'Passing',
                                    HtmlURL: 'https://github.com/MemberJunction/bizapps-tasks-github/pull/101',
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
                        Results: [
                            {
                                ID: 'iss-202',
                                Number: 202,
                                Name: 'Widget Issue',
                                State: 'closed',
                                StateReason: 'completed',
                                HtmlURL: 'https://github.com/MemberJunction/bizapps-tasks-github/issues/202',
                            },
                        ],
                        RowCount: 1,
                        TotalRowCount: 1,
                        ExecutionTime: 1,
                        ErrorMessage: '',
                    };
                });
            }),
        };

        const provider: Partial<IMetadataProvider & IRunViewProvider> = {
            ...runViewProvider,
            CurrentUser: currentUser,
            Entities: [],
        };

        widget.Provider = provider as IMetadataProvider;
        widget.RepositoryID = validRepoId;
        await widget.loadContent();

        expect(singleCalls).toHaveLength(0);
        expect(batchCalls).toHaveLength(1);
        expect(batchCalls[0]).toHaveLength(2);
        expect(batchCalls[0]?.every((q) => q.ResultType === 'simple')).toBe(true);
        expect(batchCalls[0]?.every((q) => q.ExtraFilter === `RepositoryID = '${validRepoId}'`)).toBe(true);
        expect(widget.Summary.TotalCount).toBe(2);
        expect(widget.Summary.PullRequestCount).toBe(1);
        expect(widget.Summary.IssueCount).toBe(1);

        // Reject invalid SQL-injection RepositoryID before building ExtraFilter
        batchCalls.length = 0;
        widget.RepositoryID = "bad' OR 1=1 --";
        expect(widget.EffectiveRepositoryID).toBeNull();
        await widget.loadContent();
        expect(batchCalls[0]?.every((q) => q.ExtraFilter === undefined)).toBe(true);

        // Verify CanRead gating when entity read permission is denied
        const prEntity = new EntityInfo({ ID: 'e-pr', Name: GITHUB_PR_TASKS_ENTITY_NAME });
        vi.spyOn(prEntity, 'GetUserPermisions').mockReturnValue({
            CanRead: false,
            CanCreate: false,
            CanUpdate: false,
            CanDelete: false,
        } as ReturnType<EntityInfo['GetUserPermisions']>);
        const issueEntity = new EntityInfo({ ID: 'e-issue', Name: GITHUB_ISSUE_TASKS_ENTITY_NAME });
        vi.spyOn(issueEntity, 'GetUserPermisions').mockReturnValue({
            CanRead: true,
            CanCreate: false,
            CanUpdate: false,
            CanDelete: false,
        } as ReturnType<EntityInfo['GetUserPermisions']>);

        batchCalls.length = 0;
        widget.Provider = {
            ...runViewProvider,
            CurrentUser: currentUser,
            Entities: [prEntity, issueEntity],
            EntityByName: (name: string) => [prEntity, issueEntity].find((e) => e.Name === name),
        } as IMetadataProvider;
        await widget.loadContent();
        expect(batchCalls[0]?.map((q) => q.EntityName)).toEqual([GITHUB_ISSUE_TASKS_ENTITY_NAME]);
        expect(widget.Summary.PullRequestCount).toBe(0);
        expect(widget.Summary.IssueCount).toBe(1);
    });

    it('composes <mj-card>, <mj-row>, <mj-badge> without nested interactive conflicts and passes pure --mj-* token & hygiene checks', () => {
        const html = readWidgetFile('github-linked-work-widget.component.html');
        const css = readWidgetFile('github-linked-work-widget.component.css');
        const ts = readWidgetFile('github-linked-work-widget.component.ts');
        const publicApi = readFileSync(join(ANGULAR_SRC_DIR, 'public-api.ts'), 'utf8');

        expect(html).toContain('<mj-surface');
        expect(html).toContain('<mj-card');
        expect(html).toContain('<mj-row');
        expect(html).toContain('mjRowLeading');
        expect(html).toContain('mjRowContent');
        expect(html).toContain('mjRowTrailing');
        expect(html).toContain('<mj-badge');
        expect(html).toContain('<mj-icon');

        // Interactive <mj-row> must not wrap nested <button> or <a> (WCAG 4.1.2)
        expect(html).not.toMatch(/<mj-row[^>]*\[Interactive\]="true"[^>]*>[\s\S]*?<(button|a)\b/);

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
