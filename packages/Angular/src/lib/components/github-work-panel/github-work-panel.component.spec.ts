import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Injector, runInInjectionContext } from '@angular/core';
import { ComputeBadgeProps, ComputeCardProps, ComputeRowProps, ComputeSurfaceProps } from '@memberjunction/ui-primitives-core/core';
import { describe, expect, it } from 'vitest';
import { GitHubWorkPanelComponent } from './github-work-panel.component.js';

const CURRENT_DIR = dirname(fileURLToPath(import.meta.url));

describe('GitHubWorkPanelComponent MJ UI Primitives adoption', () => {
    it('composes <mj-surface>, <mj-card>, <mj-row>, <mj-badge>, and <mj-icon> in panel and strip layouts', () => {
        const html = readFileSync(
            resolve(CURRENT_DIR, 'github-work-panel.component.html'),
            'utf8',
        );
        const ts = readFileSync(
            resolve(CURRENT_DIR, 'github-work-panel.component.ts'),
            'utf8',
        );

        expect(html).toContain('<mj-surface');
        expect(html).toContain('mjSurfaceHeader');
        expect(html).toContain('mjSurfaceBody');

        expect(html).toContain('<mj-card');
        expect(html).toContain('mjCardHeader');
        expect(html).toContain('mjCardBody');
        expect(html).toContain('mjCardFooter');

        expect(html).toContain('<mj-row');
        expect(html).toContain('mjRowLeading');
        expect(html).toContain('mjRowContent');
        expect(html).toContain('mjRowTrailing');

        expect(html).toContain('<mj-badge');
        expect(html).toContain('<mj-icon');

        // Ensure interactive mj-row is not paired with nested interactive buttons/links (WCAG 4.1.2)
        expect(html).not.toMatch(/<mj-row[^>]*\[?Interactive\]?/);
        expect(ts).toContain('@memberjunction/ui-primitives-core/angular');
    });

    it('maps work item tones and CI check icons deterministically and integrates cleanly with UI primitive computations', () => {
        const injector = Injector.create({ providers: [] });
        const comp = runInInjectionContext(injector, () => new GitHubWorkPanelComponent());

        expect(comp.MapWorkItemTone('success')).toBe('success');
        expect(comp.MapWorkItemTone('warning')).toBe('warning');
        expect(comp.MapWorkItemTone('error')).toBe('error');
        expect(comp.MapWorkItemTone('merged')).toBe('merged');
        expect(comp.MapWorkItemTone('neutral')).toBe('neutral');
        expect(comp.MapWorkItemTone(null)).toBe('neutral');
        expect(comp.MapWorkItemTone(undefined)).toBe('neutral');

        expect(comp.GetChecksIconName('success')).toBe('check');
        expect(comp.GetChecksIconName('error')).toBe('alert-triangle');
        expect(comp.GetChecksIconName('warning')).toBe('activity');
        expect(comp.GetChecksIconName('neutral')).toBe('minus');
        expect(comp.GetChecksIconName(null)).toBe('minus');

        const badge = ComputeBadgeProps({
            Tone: comp.MapWorkItemTone('merged'),
            Variant: 'subtle',
            Size: 'xs',
            Dot: true,
            Pill: true,
        });
        expect(badge.SafeTone).toBe('merged');
        expect(badge.HasDot).toBe(true);
        expect(badge.IsPill).toBe(true);
        expect(badge.CssVars['--_mj-tone-text']).toContain('--mj-tone-merged-text');

        const surface = ComputeSurfaceProps({ Level: 'base', Padding: 'md', Radius: 'surface' });
        expect(surface.SafeLevel).toBe('base');

        const card = ComputeCardProps({ Level: 'elevated', Elevation: 'sm', Padding: 'sm', Gap: 'xs' });
        expect(card.SafeLevel).toBe('elevated');

        const row = ComputeRowProps({ Density: 'xs', Interactive: false });
        expect(row.SafeDensity).toBe('xs');
        expect(row.IsInteractive).toBe(false);
    });

    it('enforces pure --mj-* tokens, container queries, and strict zero-any TypeScript', () => {
        const css = readFileSync(
            resolve(CURRENT_DIR, 'github-work-panel.component.css'),
            'utf8',
        );
        const ts = readFileSync(
            resolve(CURRENT_DIR, 'github-work-panel.component.ts'),
            'utf8',
        );

        expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
        expect(css).not.toMatch(/\brgba?\s*\(/i);
        expect(css).not.toMatch(/\bhsla?\s*\(/i);
        expect(css).toContain('var(--mj-');
        expect(css).toContain('--mj-tone-merged-text');
        expect(css).toContain('@container gh-work-panel');

        expect(ts).not.toMatch(/\bas\s+any\b|:\s*any\b/);
        expect(ts).not.toMatch(/\bas\s+unknown\b/);
        expect(ts).not.toContain('localStorage');
        expect(ts).not.toContain('window.print');
    });
});
