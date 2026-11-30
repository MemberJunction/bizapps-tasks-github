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
import { mjBizAppsTasksGitHubGitHubRepositoryEntity } from '@mj-biz-apps/tasks-github-entities';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitHubRepositoryOverviewPanel } from './github-repository-overview.panel.js';
import { GitHubTasksFormPanelsModule } from './github-tasks-form-panels.module.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

function createRepositoryEntity(
    values: Partial<{
        ID: string;
        Owner: string;
        Name: string;
        DefaultBranch: string;
        IsTracked: boolean;
        ImportRule: mjBizAppsTasksGitHubGitHubRepositoryEntity['ImportRule'];
        DeliveryPolicyID: string | null;
    }>,
): mjBizAppsTasksGitHubGitHubRepositoryEntity {
    const info = new EntityInfo({
        Name: 'MJ_BizApps_Tasks_GitHub: Git Hub Repositories',
        Fields: [
            { Name: 'ID', IsPrimaryKey: true, Type: 'uniqueidentifier' },
            { Name: 'Owner', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'Name', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'DefaultBranch', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'IsTracked', IsPrimaryKey: false, Type: 'bit' },
            { Name: 'ImportRule', IsPrimaryKey: false, Type: 'nvarchar' },
            { Name: 'DeliveryPolicyID', IsPrimaryKey: false, Type: 'uniqueidentifier' },
        ],
    });
    const entity = new mjBizAppsTasksGitHubGitHubRepositoryEntity(info);
    if (values.ID !== undefined) entity.ID = values.ID;
    if (values.Owner !== undefined) entity.Owner = values.Owner;
    if (values.Name !== undefined) entity.Name = values.Name;
    if (values.DefaultBranch !== undefined) entity.DefaultBranch = values.DefaultBranch;
    if (values.IsTracked !== undefined) entity.IsTracked = values.IsTracked;
    if (values.ImportRule !== undefined) entity.ImportRule = values.ImportRule;
    if (values.DeliveryPolicyID !== undefined) entity.DeliveryPolicyID = values.DeliveryPolicyID;
    return entity;
}

describe('GitHubRepositoryOverviewPanel (ui-primitives-core)', () => {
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

    function mountPanel(record?: mjBizAppsTasksGitHubGitHubRepositoryEntity) {
        TestBed.configureTestingModule({
            imports: [GitHubTasksFormPanelsModule],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(GitHubRepositoryOverviewPanel);
        if (record) {
            fixture.componentInstance.Record = record;
        }
        fixture.changeDetectorRef.detectChanges();
        return fixture;
    }

    it('preserves BaseFormPanel ClassFactory registration, slot, and sortKey', () => {
        const reg = MJGlobal.Instance.ClassFactory.GetAllRegistrations(BaseFormPanel)
            .find((r) => r.Key === 'github-tasks:repository-overview-panel');
        expect(reg).toBeDefined();
        expect(reg?.SubClass).toBe(GitHubRepositoryOverviewPanel);
        const meta = reg?.Metadata as FormPanelRegistrationMetadata;
        expect(meta.entity).toBe('MJ_BizApps_Tasks_GitHub: Git Hub Repositories');
        expect(meta.slot).toBe('before-fields');
        expect(meta.sortKey).toBe(10);
        expect(meta.contributionKey).toBe('repository-overview');
    });

    it('renders root bare frameless mj-surface with mj-row, mj-badge, and mj-metric KPIs and zero bespoke selectors (happy path)', () => {
        const record = createRepositoryEntity({
            ID: '22222222-2222-4222-8222-222222222222',
            Owner: 'MemberJunction',
            Name: 'MJ',
            DefaultBranch: 'next',
            IsTracked: true,
            ImportRule: 'AssignedOnly',
            DeliveryPolicyID: '55555555-5555-4555-8555-555555555555',
        });

        const fixture = mountPanel(record);
        fixture.componentInstance.IsLoadingCounts = false;
        fixture.componentInstance.OpenPrCount = 3;
        fixture.componentInstance.OpenIssueCount = 7;
        fixture.changeDetectorRef.detectChanges();

        const rootEl = fixture.nativeElement as HTMLElement;
        const rootSurface = rootEl.firstElementChild;
        expect(rootSurface?.tagName.toLowerCase()).toBe('mj-surface');
        expect(rootSurface?.classList.contains('mj-surface-bare')).toBe(true);
        expect(rootSurface?.classList.contains('mj-surface-frameless')).toBe(true);

        expect(rootEl.querySelector('mj-surface.gh-hero')).not.toBeNull();
        expect(rootEl.querySelector('mj-row.gh-hero__header')).not.toBeNull();
        expect(rootEl.querySelectorAll('mj-badge').length).toBe(4);
        expect(rootEl.querySelectorAll('mj-metric').length).toBe(3);

        // Bespoke chip/stat classes must be absent
        expect(rootEl.querySelector('.gh-chip')).toBeNull();
        expect(rootEl.querySelector('.gh-stat-item')).toBeNull();
        expect(rootEl.querySelector('mj-card')).toBeNull();

        const title = rootEl.querySelector('.gh-hero__title')?.textContent?.trim();
        expect(title).toBe('MemberJunction/MJ');

        const badgeTexts = Array.from(rootEl.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(badgeTexts).toEqual([
            'Tracked',
            'next',
            'Import: Assigned Only',
            'Delivery Policy Linked',
        ]);

        const metricPairs = Array.from(rootEl.querySelectorAll('mj-metric')).map((m) => ({
            label: m.querySelector('.mj-metric-label')?.textContent?.trim() ?? '',
            value: m.querySelector('.mj-metric-value')?.textContent?.trim() ?? '',
        }));
        expect(metricPairs).toEqual([
            { label: 'Open Pull Requests', value: '3' },
            { label: 'Open Issues', value: '7' },
            { label: 'Default Branch', value: 'next' },
        ]);

        expect(rootEl.querySelector('.gh-btn-external')?.textContent).toContain('Open on GitHub');

        const structureSummary = {
            rootTag: rootSurface?.tagName.toLowerCase(),
            rootClasses: Array.from(rootSurface?.classList ?? []).sort(),
            heroTag: rootEl.querySelector('.gh-hero')?.tagName.toLowerCase(),
            headerTag: rootEl.querySelector('.gh-hero__header')?.tagName.toLowerCase(),
            title,
            badgeTexts,
            metricPairs,
            hasExternalButton: Boolean(rootEl.querySelector('.gh-btn-external')),
        };
        expect(structureSummary).toMatchInlineSnapshot(`
          {
            "badgeTexts": [
              "Tracked",
              "next",
              "Import: Assigned Only",
              "Delivery Policy Linked",
            ],
            "hasExternalButton": true,
            "headerTag": "mj-row",
            "heroTag": "mj-surface",
            "metricPairs": [
              {
                "label": "Open Pull Requests",
                "value": "3",
              },
              {
                "label": "Open Issues",
                "value": "7",
              },
              {
                "label": "Default Branch",
                "value": "next",
              },
            ],
            "rootClasses": [
              "mj-surface",
              "mj-surface-bare",
              "mj-surface-frameless",
            ],
            "rootTag": "mj-surface",
            "title": "MemberJunction/MJ",
          }
        `);
    });

    it('handles null, untracked, zero-count, and loading states gracefully', () => {
        const emptyFixture = mountPanel();
        const emptyRoot = emptyFixture.nativeElement as HTMLElement;
        expect(emptyRoot.querySelector('.gh-hero__title')?.textContent?.trim()).toBe('Repository');
        expect(emptyRoot.querySelector('.gh-hero__meta')?.textContent?.trim()).toBe('No Delivery Policy Linked');
        expect(emptyRoot.querySelector('.gh-btn-external')).toBeNull();

        const zeroMetrics = Array.from(emptyRoot.querySelectorAll('mj-metric')).map((m) => ({
            label: m.querySelector('.mj-metric-label')?.textContent?.trim() ?? '',
            value: m.querySelector('.mj-metric-value')?.textContent?.trim() ?? '',
        }));
        expect(zeroMetrics).toEqual([
            { label: 'Open Pull Requests', value: '0' },
            { label: 'Open Issues', value: '0' },
            { label: 'Default Branch', value: 'main' },
        ]);

        const loadingRecord = createRepositoryEntity({
            Owner: '',
            Name: '',
            DefaultBranch: '',
            IsTracked: false,
            ImportRule: 'All',
            DeliveryPolicyID: null,
        });
        emptyFixture.componentInstance.Record = loadingRecord;
        emptyFixture.componentInstance.IsLoadingCounts = true;
        emptyFixture.changeDetectorRef.detectChanges();

        const badgeTexts = Array.from(emptyRoot.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(badgeTexts).toEqual(['Untracked', 'main', 'Import: All']);
        const loadingValues = Array.from(emptyRoot.querySelectorAll('mj-metric')).map(
            (m) => m.querySelector('.mj-metric-value')?.textContent?.trim() ?? '',
        );
        expect(loadingValues).toEqual(['…', '…', 'main']);
    });

    it('enforces hygiene: no any, no unknown casts, no .Get()/.Set(), no localStorage, FA6 solid icons, and semantic --mj-* tokens', () => {
        const ts = readFileSync(resolve(CURRENT_DIR, 'github-repository-overview.panel.ts'), 'utf8');
        const html = readFileSync(resolve(CURRENT_DIR, 'github-repository-overview.panel.html'), 'utf8');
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
