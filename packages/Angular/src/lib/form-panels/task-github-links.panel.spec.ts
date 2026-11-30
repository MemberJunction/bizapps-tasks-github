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
import { MJGlobal } from '@memberjunction/global';
import { BaseFormPanel, type FormPanelRegistrationMetadata } from '@memberjunction/ng-base-forms';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitHubTasksFormPanelsModule } from './github-tasks-form-panels.module.js';
import { TaskGitHubLinksPanel } from './task-github-links.panel.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

describe('TaskGitHubLinksPanel (ui-primitives-core)', () => {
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

    function mountPanel() {
        TestBed.configureTestingModule({
            imports: [GitHubTasksFormPanelsModule],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(TaskGitHubLinksPanel);
        fixture.changeDetectorRef.detectChanges();
        return fixture;
    }

    it('preserves BaseFormPanel ClassFactory registration, slot, and sortKey', () => {
        const reg = MJGlobal.Instance.ClassFactory.GetAllRegistrations(BaseFormPanel)
            .find((r) => r.Key === 'github-tasks:task-github-links-panel');
        expect(reg).toBeDefined();
        expect(reg?.SubClass).toBe(TaskGitHubLinksPanel);
        const meta = reg?.Metadata as FormPanelRegistrationMetadata;
        expect(meta.entity).toBe('MJ_BizApps_Tasks: Tasks');
        expect(meta.slot).toBe('after-fields');
        expect(meta.sortKey).toBe(20);
        expect(meta.contributionKey).toBe('task-github-links');
    });

    it('renders root bare frameless mj-surface with mj-card, mj-row, and mj-badge primitives for linked items (happy path)', () => {
        const fixture = mountPanel();
        fixture.componentInstance.LinkedPullRequests = [
            {
                ID: 'pr-1',
                Number: 42,
                Title: 'Adopt MJ UI Primitives',
                State: 'open',
                StateLabel: 'Open',
                BranchFlow: 'feat/ui → next',
                Additions: 120,
                Deletions: 35,
                HtmlUrl: 'https://github.com/MemberJunction/MJ/pull/42',
            },
        ];
        fixture.componentInstance.LinkedIssues = [
            {
                ID: 'issue-1',
                Number: 108,
                Title: 'Form Panels Alignment',
                State: 'closed',
                StateLabel: 'Closed',
                RepositoryName: 'MemberJunction/MJ',
                Milestone: 'v6.3',
                HtmlUrl: 'https://github.com/MemberJunction/MJ/issues/108',
            },
        ];
        fixture.componentInstance.LinkedRepositories = [
            {
                ID: 'repo-1',
                FullName: 'MemberJunction/MJ',
                DefaultBranch: 'next',
                IsTracked: true,
                HtmlUrl: 'https://github.com/MemberJunction/MJ',
            },
        ];
        fixture.changeDetectorRef.detectChanges();

        const rootEl = fixture.nativeElement as HTMLElement;
        const rootSurface = rootEl.firstElementChild;
        expect(rootSurface?.tagName.toLowerCase()).toBe('mj-surface');
        expect(rootSurface?.classList.contains('mj-surface-bare')).toBe(true);
        expect(rootSurface?.classList.contains('mj-surface-frameless')).toBe(true);

        expect(rootEl.querySelector('mj-collapsible-panel')).not.toBeNull();
        expect(rootEl.querySelectorAll('mj-card.gh-link-card').length).toBe(3);
        expect(rootEl.querySelectorAll('mj-row.gh-link-card__row').length).toBe(3);
        expect(rootEl.querySelectorAll('mj-badge').length).toBe(7);
        expect(rootEl.querySelector('.gh-chip')).toBeNull();

        // WCAG 4.1.2: mj-row wrapping nested buttons/links must not be interactive
        const html = readFileSync(resolve(CURRENT_DIR, 'task-github-links.panel.html'), 'utf8');
        expect(html).not.toMatch(/<mj-row[^>]*\[?Interactive\]?/);

        const sectionTitles = Array.from(rootEl.querySelectorAll('.gh-links-section-title')).map(
            (el) => el.textContent?.trim() ?? '',
        );
        expect(sectionTitles).toEqual([
            'Linked Pull Requests (1)',
            'Linked Issues (1)',
            'Linked Repositories (1)',
        ]);

        const badgeTexts = Array.from(rootEl.querySelectorAll('mj-badge')).map((b) => b.textContent?.trim());
        expect(badgeTexts).toEqual([
            'Open',
            'feat/ui → next',
            'Closed',
            'MemberJunction/MJ',
            'v6.3',
            'Tracked',
            'next',
        ]);

        const structureSummary = {
            rootTag: rootSurface?.tagName.toLowerCase(),
            rootClasses: Array.from(rootSurface?.classList ?? []).sort(),
            sectionTitles,
            cardCount: rootEl.querySelectorAll('mj-card.gh-link-card').length,
            rowCount: rootEl.querySelectorAll('mj-row.gh-link-card__row').length,
            badgeTexts,
        };
        expect(structureSummary).toMatchInlineSnapshot(`
          {
            "badgeTexts": [
              "Open",
              "feat/ui → next",
              "Closed",
              "MemberJunction/MJ",
              "v6.3",
              "Tracked",
              "next",
            ],
            "cardCount": 3,
            "rootClasses": [
              "mj-surface",
              "mj-surface-bare",
              "mj-surface-frameless",
            ],
            "rootTag": "mj-surface",
            "rowCount": 3,
            "sectionTitles": [
              "Linked Pull Requests (1)",
              "Linked Issues (1)",
              "Linked Repositories (1)",
            ],
          }
        `);
    });

    it('renders loading mj-row and empty-state mj-surface cleanly when no items are linked', () => {
        const fixture = mountPanel();
        const rootEl = fixture.nativeElement as HTMLElement;

        // Default empty state
        expect(rootEl.querySelector('mj-surface.gh-empty-state')).not.toBeNull();
        expect(rootEl.querySelector('.gh-empty-state__text')?.textContent?.trim()).toBe(
            'No GitHub pull requests, issues, or repositories linked to this task.',
        );
        expect(rootEl.querySelector('mj-card')).toBeNull();

        // Loading state
        fixture.componentInstance.IsLoading = true;
        fixture.changeDetectorRef.detectChanges();
        expect(rootEl.querySelector('mj-row.gh-loading-spinner')).not.toBeNull();
        expect(rootEl.querySelector('mj-row.gh-loading-spinner mj-icon')).not.toBeNull();
    });

    it('enforces hygiene: no any, no unknown casts, no .Get()/.Set(), no localStorage, FA6 solid icons, and semantic --mj-* tokens', () => {
        const ts = readFileSync(resolve(CURRENT_DIR, 'task-github-links.panel.ts'), 'utf8');
        const html = readFileSync(resolve(CURRENT_DIR, 'task-github-links.panel.html'), 'utf8');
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
