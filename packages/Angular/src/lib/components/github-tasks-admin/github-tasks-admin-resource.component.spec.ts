import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injector, runInInjectionContext } from '@angular/core';
import { EMPTY } from 'rxjs';
import type {
    IMetadataProvider,
    IRunViewProvider,
    RunViewParams,
    RunViewResult,
    UserInfo,
} from '@memberjunction/core';
import { MJGlobal } from '@memberjunction/global';
import { BaseFormComponent } from '@memberjunction/ng-base-forms';
import { BaseResourceComponent, NavigationService } from '@memberjunction/ng-shared';
import { GitHubTasksEngineBase } from '@mj-biz-apps/tasks-github-entities';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    GITHUB_IDENTITIES_ENTITY_NAME,
    GITHUB_REPOSITORIES_ENTITY_NAME,
    GitHubTasksAdminResource,
    LoadBizAppsTasksGitHubClient,
    PEOPLE_ENTITY_NAME,
} from '../../../public-api.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

function createAdminMockEnvironment(): {
    provider: IMetadataProvider;
    runViewProvider: IRunViewProvider;
    seenQueries: RunViewParams[];
} {
    const seenQueries: RunViewParams[] = [];
    const currentUser = {
        ID: '99999999-9999-4999-8999-000000000011',
        Email: 'ada@example.com',
        Name: 'Ada Lovelace',
        FirstLast: 'Ada Lovelace',
    } as UserInfo;

    const resolveSingle = async (params: RunViewParams): Promise<RunViewResult> => {
        seenQueries.push(params);
        if (params.EntityName === GITHUB_REPOSITORIES_ENTITY_NAME) {
            return {
                Success: true,
                Results: [
                    {
                        ID: '20000000-0000-4000-8000-000000000001',
                        Owner: 'MemberJunction',
                        Name: 'bizapps-tasks-github',
                        DefaultBranch: 'next',
                        IsTracked: true,
                        ImportRule: 'AssignedOnly',
                    },
                    {
                        ID: '20000000-0000-4000-8000-000000000002',
                        Owner: 'MemberJunction',
                        Name: 'MJ',
                        DefaultBranch: 'next',
                        IsTracked: false,
                        ImportRule: 'All',
                    },
                ],
                RowCount: 2,
                TotalRowCount: 2,
                ExecutionTime: 1,
                ErrorMessage: '',
            };
        }
        if (params.EntityName === PEOPLE_ENTITY_NAME) {
            return {
                Success: true,
                Results: [
                    {
                        ID: '11111111-1111-4111-8111-111111111111',
                        FirstName: 'Ada',
                        LastName: 'Lovelace',
                        Email: 'ada@example.com',
                        LinkedUserID: currentUser.ID,
                        Status: 'Active',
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
        RunView: vi.fn(resolveSingle),
        RunViews: vi.fn(async (views: RunViewParams[]): Promise<RunViewResult[]> =>
            Promise.all(views.map((v) => resolveSingle(v))),
        ),
    };

    const provider: Partial<IMetadataProvider & IRunViewProvider> = {
        ...runViewProvider,
        CurrentUser: currentUser,
        Entities: [],
    };

    return {
        provider: provider as IMetadataProvider,
        runViewProvider: runViewProvider as IRunViewProvider,
        seenQueries,
    };
}

describe('GitHubTasksAdminResource MJ UI Primitives adoption', () => {
    beforeEach(() => {
        GitHubTasksEngineBase.Instance.ResetCaches();
    });

    afterEach(() => {
        GitHubTasksEngineBase.Instance.ResetCaches();
    });

    it('preserves ClassFactory BaseResourceComponent and BaseFormComponent registrations via LoadBizAppsTasksGitHubClient', () => {
        LoadBizAppsTasksGitHubClient();

        const adminReg = MJGlobal.Instance.ClassFactory.GetRegistration(
            BaseResourceComponent,
            'GitHubTasksAdminResource',
        );
        expect(adminReg).toBeDefined();
        expect(adminReg?.SubClass).toBe(GitHubTasksAdminResource);

        for (const entityName of [
            'MJ_BizApps_Tasks_GitHub: Git Hub Repositories',
            'MJ_BizApps_Tasks_GitHub: Git Hub Identities',
            'MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks',
            'MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks',
        ]) {
            expect(
                MJGlobal.Instance.ClassFactory.GetRegistration(BaseFormComponent, entityName),
            ).toBeDefined();
        }
    });

    it('composes <mj-surface>, <mj-card>, <mj-stat-tile>, <mj-badge>, <mj-row>, and <mj-icon> inside <mj-page-layout>', () => {
        const html = readFileSync(
            resolve(CURRENT_DIR, 'github-tasks-admin-resource.component.html'),
            'utf8',
        );
        const ts = readFileSync(
            resolve(CURRENT_DIR, 'github-tasks-admin-resource.component.ts'),
            'utf8',
        );

        expect(html).toContain('<mj-page-layout>');
        expect(html).toContain('<mj-page-header');
        expect(html).toContain('<mj-page-body>');

        expect(html).toContain('<mj-surface');
        expect(html).toContain('mjSurfaceHeader');
        expect(html).toContain('mjSurfaceBody');
        expect(html).toContain('mjSurfaceFooter');

        expect(html).toContain('<mj-card');
        expect(html).toContain('mjCardHeader');
        expect(html).toContain('mjCardBody');
        expect(html).toContain('mjCardFooter');

        expect(html).toContain('<mj-stat-tile');
        expect(html).toContain('<mj-badge');
        expect(html).toContain('<mj-row');
        expect(html).toContain('mjRowLeading');
        expect(html).toContain('mjRowContent');
        expect(html).toContain('mjRowTrailing');
        expect(html).toContain('<mj-icon');

        expect(ts).toContain("@memberjunction/ui-primitives-core/angular");
        expect(ts).toContain("@RegisterClass(BaseResourceComponent, 'GitHubTasksAdminResource')");
    });

    it('enforces pure --mj-* CSS tokens and strict zero-any TypeScript hygiene', () => {
        const css = readFileSync(
            resolve(CURRENT_DIR, 'github-tasks-admin-resource.component.css'),
            'utf8',
        );
        const ts = readFileSync(
            resolve(CURRENT_DIR, 'github-tasks-admin-resource.component.ts'),
            'utf8',
        );

        expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        expect(css).not.toMatch(/\brgba?\s*\(/i);
        expect(css).not.toMatch(/\bhsla?\s*\(/i);
        expect(css).toContain('var(--mj-');

        expect(ts).not.toMatch(/\bas\s+any\b|:\s*any\b/);
        expect(ts).not.toMatch(/\bas\s+unknown\b/);
        expect(ts).not.toContain('localStorage');
        expect(ts).not.toContain('window.print');
    });

    it('maps banner, identity, and webhook tones, switches tabs via stat tiles, and fires NotifyLoadComplete on ngOnInit', async () => {
        class TestableGitHubTasksAdminResource extends GitHubTasksAdminResource {
            public StartedCount = 0;
            public CompletedCount = 0;

            protected override NotifyLoadStarted(): void {
                this.StartedCount += 1;
                super.NotifyLoadStarted();
            }

            protected override NotifyLoadComplete(): void {
                this.CompletedCount += 1;
                super.NotifyLoadComplete();
            }
        }

        const env = createAdminMockEnvironment();
        const injector = Injector.create({
            providers: [
                {
                    provide: NavigationService,
                    useValue: {
                        SetAgentClientTools: vi.fn(),
                        SetAgentContext: vi.fn(),
                        UpdateActiveTabQueryParams: vi.fn(),
                        QueryParamChanged$: EMPTY,
                        IsTabShowingResource: vi.fn(() => true),
                    },
                },
            ],
        });

        const resource = runInInjectionContext(injector, () => new TestableGitHubTasksAdminResource());
        Object.defineProperty(resource, 'ProviderToUse', { get: () => env.provider });
        Object.defineProperty(resource, 'RunViewToUse', { get: () => env.runViewProvider });

        await resource.ngOnInit();

        expect(resource.StartedCount).toBe(1);
        expect(resource.CompletedCount).toBe(1);
        expect(resource.LoadComplete).toBe(true);
        expect(resource.TrackedRepositoryCount).toBe(1);
        expect(resource.RepositoryCards).toHaveLength(2);
        const nonEngineQueries = env.seenQueries.filter(
            (q) =>
                q.EntityName !== GITHUB_REPOSITORIES_ENTITY_NAME &&
                q.EntityName !== GITHUB_IDENTITIES_ENTITY_NAME,
        );
        expect(nonEngineQueries.length).toBeGreaterThan(0);
        expect(nonEngineQueries.every((q) => q.ResultType === 'simple')).toBe(true);

        expect(resource.GetBannerTone('success')).toBe('success');
        expect(resource.GetBannerTone('error')).toBe('error');
        expect(resource.GetBannerTone('info')).toBe('info');
        expect(resource.GetBannerIcon('success')).toBe('check');
        expect(resource.GetBannerIcon('error')).toBe('alert-triangle');
        expect(resource.GetBannerIcon('info')).toBe('info');

        expect(resource.GetIdentityLinkTone('Linked')).toBe('success');
        expect(resource.GetIdentityLinkTone('Unlinked')).toBe('warning');
        expect(resource.GetIdentityLinkTone('PersonNotFound')).toBe('error');

        expect(resource.GetWebhookStatusTone('success')).toBe('success');
        expect(resource.GetWebhookStatusTone('warning')).toBe('warning');
        expect(resource.GetWebhookStatusTone('error')).toBe('error');
        expect(resource.GetWebhookStatusTone('neutral')).toBe('neutral');

        resource.OnStatTileOpenIdentity();
        expect(resource.ActiveTab).toBe('identity');

        resource.OnStatTileFilterTracked();
        expect(resource.ActiveTab).toBe('repositories');
        expect(resource.TrackingFilter).toBe('tracked');

        resource.OnStatTileFilterTracked();
        expect(resource.TrackingFilter).toBe('all');

        resource.ngOnDestroy();
    });
});
