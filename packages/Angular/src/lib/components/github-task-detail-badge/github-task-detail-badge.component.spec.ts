import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injector, runInInjectionContext } from '@angular/core';
import { ComputeBadgeProps, ComputeIconProps } from '@memberjunction/ui-primitives-core/core';
import { describe, expect, it } from 'vitest';
import { BuildGitHubIssueBadgeViewModel, BuildGitHubPullRequestBadgeViewModel } from '../../tasks-github-ui.helpers.js';
import { GitHubTaskDetailBadgeComponent } from './github-task-detail-badge.component.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

describe('GitHubTaskDetailBadgeComponent MJ UI Primitives adoption', () => {
    it('composes <mj-surface>, <mj-badge>, and <mj-icon> in its template and standalone imports', () => {
        const html = readFileSync(
            resolve(CURRENT_DIR, 'github-task-detail-badge.component.html'),
            'utf8',
        );
        const ts = readFileSync(
            resolve(CURRENT_DIR, 'github-task-detail-badge.component.ts'),
            'utf8',
        );

        expect(html).toContain('<mj-surface');
        expect(html).toContain('<mj-badge');
        expect(html).toContain('<mj-icon');
        expect(ts).toContain('@memberjunction/ui-primitives-core/angular');
    });

    it('maps PR states, Issue states, CI checks, review decisions, variants, and sizes with strict types', () => {
        const injector = Injector.create({ providers: [] });
        const comp = runInInjectionContext(injector, () => new GitHubTaskDetailBadgeComponent());

        const openPr = BuildGitHubPullRequestBadgeViewModel({
            ID: '50000000-0000-4000-8000-000000000001',
            Number: 10,
            State: 'open',
            IsDraft: false,
        });
        const draftPr = BuildGitHubPullRequestBadgeViewModel({
            ID: '50000000-0000-4000-8000-000000000002',
            Number: 11,
            State: 'open',
            IsDraft: true,
        });
        const mergedPr = BuildGitHubPullRequestBadgeViewModel({
            ID: '50000000-0000-4000-8000-000000000003',
            Number: 12,
            State: 'merged',
            IsDraft: false,
        });
        const closedPr = BuildGitHubPullRequestBadgeViewModel({
            ID: '50000000-0000-4000-8000-000000000004',
            Number: 13,
            State: 'closed',
            IsDraft: false,
        });

        expect(comp.GetPullRequestStateTone(openPr)).toBe('success');
        expect(comp.GetPullRequestStateTone(draftPr)).toBe('neutral');
        expect(comp.GetPullRequestStateTone(mergedPr)).toBe('merged');
        expect(comp.GetPullRequestStateTone(closedPr)).toBe('error');

        const openIssue = BuildGitHubIssueBadgeViewModel({
            ID: '60000000-0000-4000-8000-000000000001',
            Number: 20,
            State: 'open',
        });
        const completedIssue = BuildGitHubIssueBadgeViewModel({
            ID: '60000000-0000-4000-8000-000000000002',
            Number: 21,
            State: 'closed',
            StateReason: 'completed',
        });
        const notPlannedIssue = BuildGitHubIssueBadgeViewModel({
            ID: '60000000-0000-4000-8000-000000000003',
            Number: 22,
            State: 'closed',
            StateReason: 'not_planned',
        });
        const duplicateIssue = BuildGitHubIssueBadgeViewModel({
            ID: '60000000-0000-4000-8000-000000000004',
            Number: 23,
            State: 'closed',
            StateReason: 'duplicate',
        });

        expect(comp.GetIssueStateTone(openIssue)).toBe('success');
        expect(comp.GetIssueStateTone(completedIssue)).toBe('merged');
        expect(comp.GetIssueStateTone(notPlannedIssue)).toBe('error');
        expect(comp.GetIssueStateTone(duplicateIssue)).toBe('error');

        expect(comp.GetChecksBadgeTone('Passing')).toBe('success');
        expect(comp.GetChecksBadgeTone('Failing')).toBe('error');
        expect(comp.GetChecksBadgeTone('Pending')).toBe('warning');
        expect(comp.GetChecksBadgeTone('Neutral')).toBe('neutral');
        expect(comp.GetChecksBadgeTone(null)).toBe('neutral');

        expect(comp.GetChecksIconName('Passing')).toBe('check');
        expect(comp.GetChecksIconName('Failing')).toBe('alert-triangle');
        expect(comp.GetChecksIconName('Pending')).toBe('activity');
        expect(comp.GetChecksIconName('Neutral')).toBe('minus');
        expect(comp.GetChecksIconName(null)).toBe('minus');

        expect(comp.GetReviewBadgeTone('APPROVED')).toBe('success');
        expect(comp.GetReviewBadgeTone('CHANGES_REQUESTED')).toBe('error');
        expect(comp.GetReviewBadgeTone('REVIEW_REQUIRED')).toBe('warning');
        expect(comp.GetReviewBadgeTone(null)).toBe('neutral');

        expect(comp.GetBadgeVariant('state')).toBe('subtle');
        expect(comp.GetBadgeVariant('meta')).toBe('subtle');
        expect(comp.GetBadgeVariant('label')).toBe('outline');

        expect(comp.GetBadgeSize(true)).toBe('xs');
        expect(comp.GetBadgeSize(false)).toBe('sm');

        const computedBadge = ComputeBadgeProps({
            Tone: comp.GetChecksBadgeTone('Passing'),
            Variant: comp.GetBadgeVariant('meta'),
            Size: comp.GetBadgeSize(false),
            Icon: comp.GetChecksIconName('Passing'),
            Pill: true,
        });
        expect(computedBadge.SafeTone).toBe('success');
        expect(computedBadge.SafeIcon).toBe('check');

        const computedIcon = ComputeIconProps({
            Name: comp.GetChecksIconName('Failing'),
            Size: 'xs',
            Tone: 'error',
            Decorative: true,
        });
        expect(computedIcon.SafeName).toBe('alert-triangle');
        expect(computedIcon.AriaHidden).toBe('true');
    });

    it('handles empty/unset controlled inputs and enforces pure --mj-* CSS tokens and strict zero-any TS', () => {
        const injector = Injector.create({ providers: [] });
        const comp = runInInjectionContext(injector, () => new GitHubTaskDetailBadgeComponent());

        comp.PullRequest = null;
        comp.Issue = null;
        expect(comp.IsControlledMode).toBe(false);
        expect(comp.BadgeViewModel).toBeNull();

        const css = readFileSync(
            resolve(CURRENT_DIR, 'github-task-detail-badge.component.css'),
            'utf8',
        );
        const ts = readFileSync(
            resolve(CURRENT_DIR, 'github-task-detail-badge.component.ts'),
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
});
