// @vitest-environment jsdom
import '@angular/compiler';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    provideZonelessChangeDetection,
    ɵresolveComponentResources as resolveComponentResources,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BrowserDynamicTestingModule, platformBrowserDynamicTesting } from '@angular/platform-browser-dynamic/testing';
import { EntityInfo } from '@memberjunction/core';
import { MJGlobal } from '@memberjunction/global';
import { BaseFormPanel, type FormPanelRegistrationMetadata } from '@memberjunction/ng-base-forms';
import { mjBizAppsTasksGitHubGitHubIssueTaskEntity } from '@mj-biz-apps/tasks-github-entities';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitHubIssueHeroPanel } from './github-issue-hero.panel.js';
import { GitHubTasksFormPanelsModule } from './github-tasks-form-panels.module.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

class MockIssueTaskEntity extends mjBizAppsTasksGitHubGitHubIssueTaskEntity {
    private readonly _repositoryOverride: string | null;

    constructor(info: EntityInfo, repositoryOverride: string | null = null) {
        super(info);
        this._repositoryOverride = repositoryOverride;
    }

    public override get Repository(): string {
        return this._repositoryOverride ?? '';
    }
}

function createIssueEntity(
    values: Partial<{
        ID: string;
        Number: number | null;
        Name: string;
        State: mjBizAppsTasksGitHubGitHubIssueTaskEntity['State'];
        StateReason: mjBizAppsTasksGitHubGitHubIssueTaskEntity['StateReason'];
        Repository: string | null;
        RepositoryID: string | null;
        Labels: string | null;
        Milestone: string | null;
        AuthorLogin: string | null;
        HtmlURL: string | null;
    }>,
): mjBizAppsTasksGitHubGitHubIssueTaskEntity {
    const info = new EntityInfo({
        Name: 'MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks',
        Fields: [
            { Name: 'ID', IsPrimaryKey: true, Type: 'uniqueidentifier' },
            { Name: 'Number', IsPrimaryKey: false, Type: 'int' },
            { Name: 'Name', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'State', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'StateReason', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'Repository', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'RepositoryID', IsPrimaryKey: false, Type: 'uniqueidentifier' },
            { Name: 'Labels', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'Milestone', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'AuthorLogin', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'HtmlURL', IsPrimaryKey: false, Type: 'nvarchar' },
        ],
    });
    const entity = new MockIssueTaskEntity(info, values.Repository ?? null);
    if (values.ID !== undefined) entity.ID = values.ID;
    if (values.Number !== undefined) entity.Number = values.Number;
    if (values.Name !== undefined) entity.Name = values.Name;
    if (values.State !== undefined) entity.State = values.State;
    if (values.StateReason !== undefined) entity.StateReason = values.StateReason;
    if (values.RepositoryID !== undefined) entity.RepositoryID = values.RepositoryID;
    if (values.Labels !== undefined) entity.Labels = values.Labels;
    if (values.Milestone !== undefined) entity.Milestone = values.Milestone;
    if (values.AuthorLogin !== undefined) entity.AuthorLogin = values.AuthorLogin;
    if (values.HtmlURL !== undefined) entity.HtmlURL = values.HtmlURL;
    return entity;
}

describe('GitHubIssueHeroPanel (ui-primitives-core)', () => {
    beforeAll(async () => {
        try {
            TestBed.initTestEnvironment(
                BrowserDynamicTestingModule,
                platformBrowserDynamicTesting(),
            );
        } catch {
            // Already initialized
        }
        await resolveComponentResources(async (url) => {
            const cleanUrl = url.replace(/^\.\//, '');
            return new Response(readFileSync(resolve(CURRENT_DIR, cleanUrl), 'utf8'));
        });
    });

    afterEach(() => {
        TestBed.resetTestingModule();
        vi.restoreAllMocks();
    });

    function mountPanel(record?: mjBizAppsTasksGitHubGitHubIssueTaskEntity) {
        TestBed.configureTestingModule({
            imports: [GitHubTasksFormPanelsModule],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(GitHubIssueHeroPanel);
        if (record) {
            fixture.componentInstance.Record = record;
        }
        fixture.changeDetectorRef.detectChanges();
        return fixture;
    }

    it('preserves BaseFormPanel ClassFactory registration, slot, and sortKey', () => {
        const reg = MJGlobal.Instance.ClassFactory.GetAllRegistrations(BaseFormPanel)
            .find((r) => r.Key === 'github-tasks:issue-hero-panel');
        expect(reg).toBeDefined();
        expect(reg?.SubClass).toBe(GitHubIssueHeroPanel);
        const meta = reg?.Metadata as FormPanelRegistrationMetadata;
        expect(meta.entity).toBe('MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks');
        expect(meta.slot).toBe('before-fields');
        expect(meta.sortKey).toBe(10);
        expect(meta.contributionKey).toBe('issue-hero');
    });

    it('renders root bare frameless mj-surface with mj-row, mj-badge primitives and zero bespoke chip selectors (happy path)', () => {
        const record = createIssueEntity({
            ID: '11111111-1111-4111-8111-111111111111',
            Number: 108,
            Name: 'Fix left-rail section order',
            State: 'open',
            Repository: 'MemberJunction/MJ',
            RepositoryID: '22222222-2222-4222-8222-222222222222',
            AuthorLogin: 'octocat',
            Milestone: 'v6.3-Sprint-4',
            Labels: '["bug","ui"]',
            HtmlURL: 'https://github.com/MemberJunction/MJ/issues/108',
        });

        const fixture = mountPanel(record);
        fixture.componentInstance.LinkedTasks = [
            { TaskID: '33333333-3333-4333-8333-333333333333', TaskName: 'Align Explorer Forms' },
        ];
        fixture.changeDetectorRef.detectChanges();

        const rootEl = fixture.nativeElement as HTMLElement;
        const rootSurface = rootEl.firstElementChild;
        expect(rootSurface?.tagName.toLowerCase()).toBe('mj-surface');
        expect(rootSurface?.classList.contains('mj-surface-bare')).toBe(true);
        expect(rootSurface?.classList.contains('mj-surface-frameless')).toBe(true);

        expect(rootEl.querySelector('mj-surface.gh-hero')).not.toBeNull();
        expect(rootEl.querySelector('mj-row.gh-hero__header')).not.toBeNull();
        expect(rootEl.querySelectorAll('mj-badge').length).toBe(7);
        expect(rootEl.querySelector('.gh-chip')).toBeNull();
        expect(rootEl.querySelector('mj-card')).toBeNull();

        const title = rootEl.querySelector('.gh-hero__title')?.textContent?.trim();
        expect(title).toBe('#108: Fix left-rail section order');

        const badgeTexts = Array.from(rootEl.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(badgeTexts).toEqual([
            'Open',
            'MemberJunction/MJ',
            '@octocat',
            'Milestone: v6.3-Sprint-4',
            'bug',
            'ui',
            'Task: Align Explorer Forms',
        ]);

        expect(rootEl.querySelector('.gh-btn-external')?.textContent).toContain('View Issue on GitHub');

        const structureSummary = {
            rootTag: rootSurface?.tagName.toLowerCase(),
            rootClasses: Array.from(rootSurface?.classList ?? []).sort(),
            heroTag: rootEl.querySelector('.gh-hero')?.tagName.toLowerCase(),
            headerTag: rootEl.querySelector('.gh-hero__header')?.tagName.toLowerCase(),
            title,
            badgeTexts,
            hasExternalButton: Boolean(rootEl.querySelector('.gh-btn-external')),
        };
        expect(structureSummary).toMatchInlineSnapshot(`
          {
            "badgeTexts": [
              "Open",
              "MemberJunction/MJ",
              "@octocat",
              "Milestone: v6.3-Sprint-4",
              "bug",
              "ui",
              "Task: Align Explorer Forms",
            ],
            "hasExternalButton": true,
            "headerTag": "mj-row",
            "heroTag": "mj-surface",
            "rootClasses": [
              "mj-surface",
              "mj-surface-bare",
              "mj-surface-frameless",
            ],
            "rootTag": "mj-surface",
            "title": "#108: Fix left-rail section order",
          }
        `);
    });

    it('handles null and empty Record values gracefully without crashing', () => {
        const emptyFixture = mountPanel();
        const emptyRoot = emptyFixture.nativeElement as HTMLElement;
        expect(emptyRoot.querySelector('.gh-hero__title')?.textContent?.trim()).toBe('Issue: Issue');
        expect(emptyRoot.querySelectorAll('mj-badge').length).toBe(2);
        expect(emptyRoot.querySelector('.gh-btn-external')).toBeNull();

        const closedEmpty = createIssueEntity({
            State: 'closed',
            StateReason: 'not_planned',
            Repository: '',
            RepositoryID: null,
            AuthorLogin: null,
            Milestone: '',
            Labels: null,
            HtmlURL: null,
        });
        emptyFixture.componentInstance.Record = closedEmpty;
        emptyFixture.changeDetectorRef.detectChanges();
        const badgeTexts = Array.from(emptyRoot.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(badgeTexts).toEqual(['Closed (Not Planned)', 'GitHub Repository']);
    });

    it('enforces hygiene: no any, no unknown casts, no .Get()/.Set(), no localStorage, FA6 solid icons, and semantic --mj-* tokens', () => {
        const ts = readFileSync(resolve(CURRENT_DIR, 'github-issue-hero.panel.ts'), 'utf8');
        const html = readFileSync(resolve(CURRENT_DIR, 'github-issue-hero.panel.html'), 'utf8');
        const css = readFileSync(resolve(CURRENT_DIR, 'github-form-panels.css'), 'utf8');

        expect(ts).not.toMatch(/\bas\s+any\b|:\s*any\b/);
        expect(ts).not.toMatch(/\bas\s+unknown\b/);
        expect(ts).not.toMatch(/\.(?:Get|Set)\s*\(/);
        expect(ts).not.toContain('localStorage');

        expect(html).not.toMatch(/\bfa-(?:regular|light|duotone|thin|sharp|kit)\b/);
        expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        expect(css).not.toMatch(/\brgba?\s*\(/i);
        expect(css).not.toMatch(/\bhsla?\s*\(/i);
        expect(css).not.toMatch(/\bborder-left\s*:/i);
        expect(css).toContain('var(--mj-');
    });
});
