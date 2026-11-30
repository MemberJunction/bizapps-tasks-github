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
import { mjBizAppsTasksGitHubGitHubPullRequestTaskEntity } from '@mj-biz-apps/tasks-github-entities';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitHubPullRequestHeroPanel } from './github-pull-request-hero.panel.js';
import { GitHubTasksFormPanelsModule } from './github-tasks-form-panels.module.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

function createPullRequestEntity(
    values: Partial<{
        ID: string;
        Number: number | null;
        Name: string;
        State: mjBizAppsTasksGitHubGitHubPullRequestTaskEntity['State'];
        IsDraft: boolean;
        HeadBranch: string | null;
        BaseBranch: string | null;
        HeadSha: string | null;
        Additions: number | null;
        Deletions: number | null;
        ChangedFiles: number | null;
        ChecksStatus: mjBizAppsTasksGitHubGitHubPullRequestTaskEntity['ChecksStatus'];
        ReviewDecision: mjBizAppsTasksGitHubGitHubPullRequestTaskEntity['ReviewDecision'];
        HtmlURL: string | null;
    }>,
): mjBizAppsTasksGitHubGitHubPullRequestTaskEntity {
    const info = new EntityInfo({
        Name: 'MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks',
        Fields: [
            { Name: 'ID', IsPrimaryKey: true, Type: 'uniqueidentifier' },
            { Name: 'Number', IsPrimaryKey: false, Type: 'int' },
            { Name: 'Name', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'State', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'IsDraft', IsPrimaryKey: false, Type: 'bit' },
            { Name: 'HeadBranch', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'BaseBranch', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'HeadSha', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'Additions', IsPrimaryKey: false, Type: 'int' },
            { Name: 'Deletions', IsPrimaryKey: false, Type: 'int' },
            { Name: 'ChangedFiles', IsPrimaryKey: false, Type: 'int' },
            { Name: 'ChecksStatus', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'ReviewDecision', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'HtmlURL', IsPrimaryKey: false, Type: 'nvarchar' },
        ],
    });
    const entity = new mjBizAppsTasksGitHubGitHubPullRequestTaskEntity(info);
    if (values.ID !== undefined) entity.ID = values.ID;
    if (values.Number !== undefined) entity.Number = values.Number;
    if (values.Name !== undefined) entity.Name = values.Name;
    if (values.State !== undefined) entity.State = values.State;
    if (values.IsDraft !== undefined) entity.IsDraft = values.IsDraft;
    if (values.HeadBranch !== undefined) entity.HeadBranch = values.HeadBranch;
    if (values.BaseBranch !== undefined) entity.BaseBranch = values.BaseBranch;
    if (values.HeadSha !== undefined) entity.HeadSha = values.HeadSha;
    if (values.Additions !== undefined) entity.Additions = values.Additions;
    if (values.Deletions !== undefined) entity.Deletions = values.Deletions;
    if (values.ChangedFiles !== undefined) entity.ChangedFiles = values.ChangedFiles;
    if (values.ChecksStatus !== undefined) entity.ChecksStatus = values.ChecksStatus;
    if (values.ReviewDecision !== undefined) entity.ReviewDecision = values.ReviewDecision;
    if (values.HtmlURL !== undefined) entity.HtmlURL = values.HtmlURL;
    return entity;
}

describe('GitHubPullRequestHeroPanel (ui-primitives-core)', () => {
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

    function mountPanel(record?: mjBizAppsTasksGitHubGitHubPullRequestTaskEntity) {
        TestBed.configureTestingModule({
            imports: [GitHubTasksFormPanelsModule],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(GitHubPullRequestHeroPanel);
        if (record) {
            fixture.componentInstance.Record = record;
        }
        fixture.changeDetectorRef.detectChanges();
        return fixture;
    }

    it('preserves BaseFormPanel ClassFactory registration, slot, and sortKey', () => {
        const reg = MJGlobal.Instance.ClassFactory.GetAllRegistrations(BaseFormPanel)
            .find((r) => r.Key === 'github-tasks:pull-request-hero-panel');
        expect(reg).toBeDefined();
        expect(reg?.SubClass).toBe(GitHubPullRequestHeroPanel);
        const meta = reg?.Metadata as FormPanelRegistrationMetadata;
        expect(meta.entity).toBe('MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks');
        expect(meta.slot).toBe('before-fields');
        expect(meta.sortKey).toBe(10);
        expect(meta.contributionKey).toBe('pull-request-hero');
    });

    it('renders root bare frameless mj-surface with mj-row, mj-badge primitives and zero bespoke chip selectors (happy path)', () => {
        const record = createPullRequestEntity({
            ID: '44444444-4444-4444-8444-444444444444',
            Number: 42,
            Name: 'Implement Work Bus Event Bridge',
            State: 'open',
            IsDraft: false,
            HeadBranch: 'feat/work-bus',
            BaseBranch: 'next',
            HeadSha: 'a1b2c3d4e5f6g7h8',
            Additions: 300,
            Deletions: 100,
            ChangedFiles: 5,
            ChecksStatus: 'Passing',
            ReviewDecision: 'APPROVED',
            HtmlURL: 'https://github.com/MemberJunction/MJ/pull/42',
        });

        const fixture = mountPanel(record);
        fixture.componentInstance.LinkedTasks = [
            { TaskID: '33333333-3333-4333-8333-333333333333', TaskName: 'Convert Hero Panels' },
        ];
        fixture.changeDetectorRef.detectChanges();

        const rootEl = fixture.nativeElement as HTMLElement;
        const rootSurface = rootEl.firstElementChild;
        expect(rootSurface?.tagName.toLowerCase()).toBe('mj-surface');
        expect(rootSurface?.classList.contains('mj-surface-bare')).toBe(true);
        expect(rootSurface?.classList.contains('mj-surface-frameless')).toBe(true);

        expect(rootEl.querySelector('mj-surface.gh-hero')).not.toBeNull();
        expect(rootEl.querySelector('mj-row.gh-hero__header')).not.toBeNull();
        expect(rootEl.querySelectorAll('mj-badge').length).toBe(6);
        expect(rootEl.querySelector('.gh-chip')).toBeNull();
        expect(rootEl.querySelector('mj-card')).toBeNull();

        const title = rootEl.querySelector('.gh-hero__title')?.textContent?.trim();
        expect(title).toBe('#42: Implement Work Bus Event Bridge');

        const diffText = rootEl.querySelector('.gh-diff-summary')?.textContent?.replace(/\s+/g, ' ').trim();
        expect(diffText).toBe('+300/-100(5 files)');

        const badgeTexts = Array.from(rootEl.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(badgeTexts).toEqual([
            'Open',
            'feat/work-bus → next',
            'a1b2c3d',
            'Checks: Passing',
            'Review: APPROVED',
            'Task: Convert Hero Panels',
        ]);

        expect(rootEl.querySelector('.gh-btn-external')?.textContent).toContain('View PR on GitHub');

        const structureSummary = {
            rootTag: rootSurface?.tagName.toLowerCase(),
            rootClasses: Array.from(rootSurface?.classList ?? []).sort(),
            heroTag: rootEl.querySelector('.gh-hero')?.tagName.toLowerCase(),
            headerTag: rootEl.querySelector('.gh-hero__header')?.tagName.toLowerCase(),
            title,
            diffText,
            badgeTexts,
            hasExternalButton: Boolean(rootEl.querySelector('.gh-btn-external')),
        };
        expect(structureSummary).toMatchInlineSnapshot(`
          {
            "badgeTexts": [
              "Open",
              "feat/work-bus → next",
              "a1b2c3d",
              "Checks: Passing",
              "Review: APPROVED",
              "Task: Convert Hero Panels",
            ],
            "diffText": "+300/-100(5 files)",
            "hasExternalButton": true,
            "headerTag": "mj-row",
            "heroTag": "mj-surface",
            "rootClasses": [
              "mj-surface",
              "mj-surface-bare",
              "mj-surface-frameless",
            ],
            "rootTag": "mj-surface",
            "title": "#42: Implement Work Bus Event Bridge",
          }
        `);
    });

    it('handles merged, draft, null, and empty Record values gracefully', () => {
        const emptyFixture = mountPanel();
        const emptyRoot = emptyFixture.nativeElement as HTMLElement;
        expect(emptyRoot.querySelector('.gh-hero__title')?.textContent?.trim()).toBe('PR: Pull Request');
        expect(emptyRoot.querySelectorAll('mj-badge').length).toBe(2);
        expect(emptyRoot.querySelector('.gh-btn-external')).toBeNull();
        expect(emptyRoot.querySelector('.gh-diff-summary')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('+0/-0(0 files)');

        const mergedPr = createPullRequestEntity({
            State: 'merged',
            IsDraft: false,
            HeadBranch: null,
            BaseBranch: null,
            HeadSha: null,
            Additions: null,
            Deletions: null,
            ChangedFiles: 1,
            ChecksStatus: null,
            ReviewDecision: null,
            HtmlURL: null,
        });
        emptyFixture.componentInstance.Record = mergedPr;
        emptyFixture.changeDetectorRef.detectChanges();
        const mergedBadges = Array.from(emptyRoot.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(mergedBadges).toEqual(['Merged', '—']);
        expect(emptyRoot.querySelector('.gh-diff-summary')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('+0/-0(1 file)');

        const draftPr = createPullRequestEntity({
            State: 'open',
            IsDraft: true,
        });
        emptyFixture.componentInstance.Record = draftPr;
        emptyFixture.changeDetectorRef.detectChanges();
        expect(emptyRoot.querySelector('mj-badge')?.textContent?.trim()).toBe('Draft');
    });

    it('enforces hygiene: no any, no unknown casts, no .Get()/.Set(), no localStorage, FA6 solid icons, and semantic --mj-* tokens', () => {
        const ts = readFileSync(resolve(CURRENT_DIR, 'github-pull-request-hero.panel.ts'), 'utf8');
        const html = readFileSync(resolve(CURRENT_DIR, 'github-pull-request-hero.panel.html'), 'utf8');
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
