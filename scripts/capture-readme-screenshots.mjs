#!/usr/bin/env node
/**
 * Deterministic Marketing Screenshot Capture for BizApps Tasks GitHub Extension (`README.md` & `docs/SHOWCASE_GUIDE.md`)
 *
 * Drives `playwright-cli` at 1440x900 HiDPI (@2x) against a live seeded More Cheese (ICF)
 * MJExplorer instance, asserts 0 console errors on every shot, optimizes PNGs (< 500KB),
 * and writes curated screenshots to `docs/images/readme/`.
 *
 * Usage:
 *   pnpm run screenshots:refresh
 *   node scripts/capture-readme-screenshots.mjs --url http://localhost:4205 --only 1,2,6
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const args = process.argv.slice(2);
const argVal = (flag, fallback = null) => {
    const eq = args.find((a) => a.startsWith(`${flag}=`));
    if (eq) return eq.slice(flag.length + 1);
    const idx = args.indexOf(flag);
    return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
};

const BASE_URL = argVal('--url', process.env.EXPLORER_URL || 'http://localhost:4205').replace(/\/$/, '');
const OUT_DIR = resolve(argVal('--out', 'docs/images/readme'));
const MIRROR_DIR = argVal('--mirror') ? resolve(argVal('--mirror')) : null;
const SESSION = argVal('--session', process.env.PW_SESSION || 'pod1-pw');
const SKIP_CHAT_LLM = args.includes('--skip-chat') || args.includes('--skip-chat-llm');
const ONLY_SHOTS = argVal('--only')
    ? new Set(argVal('--only').split(',').map((s) => Number(s.trim())).filter(Boolean))
    : null;
const shouldRun = (n) => !ONLY_SHOTS || ONLY_SHOTS.has(n);
const WORK_DIR = join(tmpdir(), `pw-gh-work-${process.pid}`);

mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(WORK_DIR, { recursive: true });
if (MIRROR_DIR) mkdirSync(MIRROR_DIR, { recursive: true });

function resolvePlaywrightCli() {
    const which = spawnSync('which', ['playwright-cli'], { encoding: 'utf8' });
    if (which.status === 0 && which.stdout.trim()) return which.stdout.trim();
    const nvmDir = join(homedir(), '.nvm', 'versions', 'node');
    if (existsSync(nvmDir)) {
        for (const ver of readdirSync(nvmDir).sort().reverse()) {
            const candidate = join(nvmDir, ver, 'bin', 'playwright-cli');
            if (existsSync(candidate)) return candidate;
        }
    }
    throw new Error('playwright-cli not found in PATH or ~/.nvm. Install via: npm i -g @playwright/cli');
}

const PW = resolvePlaywrightCli();

function pw(...cmdArgs) {
    return execFileSync(PW, [`-s=${SESSION}`, ...cmdArgs], {
        cwd: WORK_DIR,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        timeout: 120_000,
    });
}

function assertZeroConsoleErrors(label) {
    const out = pw('console', 'error');
    const m = out.match(/Returning (\d+) messages for level "error"/);
    const count = m ? Number(m[1]) : 0;
    if (count > 0) throw new Error(`[${label}] Expected 0 console errors, found ${count}:\n${out}`);
}

async function optimizePng(filePath) {
    const maxBytes = 490 * 1024;
    let size = statSync(filePath).size;
    if (size <= maxBytes) return size;
    try {
        const req = createRequire(import.meta.url);
        let sharp;
        try { sharp = req('sharp'); } catch { sharp = req(resolve(process.cwd(), '../node_modules/sharp')); }
        const buf = await sharp(filePath).resize({ width: 2160, withoutEnlargement: true }).png({ compressionLevel: 9, palette: true, quality: 90, effort: 8 }).toBuffer();
        if (buf.length < size) { writeFileSync(filePath, buf); size = buf.length; }
        if (size > maxBytes) {
            const buf2 = await sharp(filePath).resize({ width: 1440, withoutEnlargement: true }).png({ compressionLevel: 9, palette: true, quality: 88, effort: 8 }).toBuffer();
            writeFileSync(filePath, buf2); size = buf2.length;
        }
    } catch {
        if (process.platform === 'darwin') {
            spawnSync('sips', ['--resampleWidth', '1440', filePath], { stdio: 'ignore' });
            size = statSync(filePath).size;
        }
    }
    return size;
}

const configPath = join(WORK_DIR, 'pw-config.json');
writeFileSync(configPath, JSON.stringify({ browser: { contextOptions: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 } } }));

const shots = [];
async function recordShot(filename, description) {
    const outPath = join(OUT_DIR, filename);
    const bytes = await optimizePng(outPath);
    if (MIRROR_DIR) copyFileSync(outPath, join(MIRROR_DIR, filename));
    const kb = Math.round(bytes / 1024);
    shots.push({ filename, description, kb });
    console.log(`  ✔ ${filename} (${kb} KB) — ${description}`);
}

async function main() {
    console.log(`\n=== BizApps Tasks GitHub Extension README Screenshot Capture (${BASE_URL}) ===`);
    console.log(`Output: ${OUT_DIR}${MIRROR_DIR ? `  (mirror: ${MIRROR_DIR})` : ''}\n`);

    try {
        try { pw('close'); } catch { /* ignore */ }

        // Open Tasks app (/app/tasks)
        pw('open', `${BASE_URL}/app/tasks`, `--config=${configPath}`);
        pw('run-code', `async page => {
            await page.waitForFunction(() => !(document.body.innerText || '').includes('Loading workspace'), undefined, { timeout: 35000 }).catch(() => {});
            await page.waitForTimeout(3500);
        }`);

        // 1. GitHub Sync Admin Console (via "... More" -> GitHub Sync)
        if (shouldRun(1) || shouldRun(2)) {
            pw('run-code', `async page => {
                let nav = page.locator('[data-testid="nav-item-GitHub Sync"]').first();
                if (!(await nav.isVisible().catch(() => false))) {
                    const moreEl = page.getByText(/More/i).first();
                    if (await moreEl.isVisible().catch(() => false)) {
                        await moreEl.click();
                        await page.waitForTimeout(1000);
                    }
                    nav = page.getByText('GitHub Sync', { exact: false }).first();
                }
                if (await nav.isVisible().catch(() => false)) {
                    await nav.click();
                    await page.waitForTimeout(4000);
                }
                ${shouldRun(1) ? `await page.screenshot({ path: '${join(OUT_DIR, '01-github-sync-admin-repositories.png')}', scale: 'device', type: 'png' });` : ''}
            }`);
            if (shouldRun(1)) {
                assertZeroConsoleErrors('01-github-sync-admin-repositories');
                await recordShot('01-github-sync-admin-repositories.png', 'GitHub Sync Admin Console — Tracked ICF Open-Standards Repositories & Import Rules');
            }
        }

        // 2. GitHub Contributor Identity Mapping / Work Panel inside GitHub Sync
        if (shouldRun(2)) {
            pw('run-code', `async page => {
                const tab = page.locator('button, [role="tab"], a').filter({ hasText: /Identit|Mapping|Contributors/i }).first();
                if (await tab.isVisible().catch(() => false)) {
                    await tab.click();
                    await page.waitForTimeout(3000);
                }
                await page.screenshot({ path: '${join(OUT_DIR, '02-github-identity-mappings.png')}', scale: 'device', type: 'png' });
            }`);
            assertZeroConsoleErrors('02-github-identity-mappings');
            await recordShot('02-github-identity-mappings.png', 'GitHub Identity Mapping — Linking ICF GitHub Logins to BizApps Common People');
        }

        // 3. Unified Work Bus — GitHub Issues & PRs inside All Work WBS
        if (shouldRun(3) || shouldRun(4) || shouldRun(5)) {
            pw('run-code', `async page => {
                const nav = page.locator('[data-testid="nav-item-All Work"], header button, header a, nav button, nav a').filter({ hasText: /All Work/i }).first();
                if (await nav.isVisible().catch(() => false)) {
                    await nav.click();
                    await page.waitForTimeout(3500);
                }
                const search = page.locator('input[placeholder="Filter tasks..."], input[placeholder*="Filter tasks"]').first();
                if (await search.isVisible().catch(() => false)) {
                    await search.fill('icf-standards');
                    await page.waitForTimeout(2000);
                }
                ${shouldRun(3) ? `await page.screenshot({ path: '${join(OUT_DIR, '03-unified-work-bus-github-tasks.png')}', scale: 'device', type: 'png' });` : ''}
            }`);
            if (shouldRun(3)) {
                assertZeroConsoleErrors('03-unified-work-bus-github-tasks');
                await recordShot('03-unified-work-bus-github-tasks.png', 'Unified Work Bus — GitHub Issues & Pull Requests Alongside ICF WBS Deliverables');
            }
        }

        // 4. IS-A GitHub Pull Request Hero Form Panel (open PR #108 and descend to IS-A PR child form)
        if (shouldRun(4)) {
            pw('run-code', `async page => {
                const prRow = page.getByText('icf-standards/raw-milk-specs#108', { exact: false }).first();
                if (await prRow.isVisible().catch(() => false)) {
                    await prRow.click();
                    await page.waitForTimeout(3000);
                }
                const openForm = page.locator('button, a').filter({ hasText: /Open Record|Open Form|Full Record|View Details/i }).first();
                if (await openForm.isVisible().catch(() => false)) {
                    await openForm.click();
                    await page.waitForTimeout(3500);
                }
                const isaChild = page.getByText('Git Hub Pull Request Tasks', { exact: false }).first();
                if (await isaChild.isVisible().catch(() => false)) {
                    await isaChild.click();
                    await page.waitForTimeout(4000);
                }
                await page.screenshot({ path: '${join(OUT_DIR, '04-github-pull-request-hero-panel.png')}', scale: 'device', type: 'png' });
            }`);
            assertZeroConsoleErrors('04-github-pull-request-hero-panel');
            await recordShot('04-github-pull-request-hero-panel.png', 'GitHub Pull Request Detail — Branch Diff Stats, Review Decision & CI Check Badges');
        }

        // 5. IS-A GitHub Issue Detail & Linked PR Panel (open Issue #41 via All Work)
        if (shouldRun(5)) {
            pw('goto', `${BASE_URL}/app/tasks`);
            pw('run-code', `async page => {
                await page.waitForTimeout(3000);
                const nav = page.locator('[data-testid="nav-item-All Work"], header button, header a, nav button, nav a').filter({ hasText: /All Work/i }).first();
                if (await nav.isVisible().catch(() => false)) {
                    await nav.click();
                    await page.waitForTimeout(3500);
                }
                const search = page.locator('input[placeholder="Filter tasks..."], input[placeholder*="Filter tasks"]').first();
                if (await search.isVisible().catch(() => false)) {
                    await search.fill('raw-milk-specs#41');
                    await page.waitForTimeout(2000);
                }
                const issRow = page.getByText('raw-milk-specs#41', { exact: false }).first();
                if (await issRow.isVisible().catch(() => false)) {
                    await issRow.click();
                    await page.waitForTimeout(3500);
                }
                await page.screenshot({ path: '${join(OUT_DIR, '05-github-issue-detail-panel.png')}', scale: 'device', type: 'png' });
            }`);
            assertZeroConsoleErrors('05-github-issue-detail-panel');
            await recordShot('05-github-issue-detail-panel.png', 'GitHub Issue Task Detail — Labels, Milestone & WBS Parent Alignment');
        }

        // 6. Chief of Staff AI GitHub Tasks & PRs Copilot (/app/chat/Conversations?conversationId=...)
        if (!SKIP_CHAT_LLM && shouldRun(6)) {
            const apiUrl = (process.env.MJAPI_URL || 'http://localhost:4135').replace(/\/$/, '');
            let convId = null;
            try {
                const loginRes = await fetch(`${apiUrl}/auth/dev-login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email: 'claire.dubois@morecheese.org' }),
                });
                const tok = (await loginRes.json())?.token;
                if (tok) {
                    const gql = async (query, variables = {}) => {
                        const r = await fetch(`${apiUrl}/graphql`, {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tok}` },
                            body: JSON.stringify({ query, variables }),
                        });
                        return (await r.json())?.data;
                    };
                    const rv = await gql(`query { RunDynamicView(input: { EntityName: "MJ: Conversations", ExtraFilter: "Name = 'GitHub ICF Pull Requests'", OrderBy: "__mj_CreatedAt DESC", Fields: ["ID", "Name"], MaxRows: 5 }) { Success Results { Data } } }`);
                    const rows = (rv?.RunDynamicView?.Results || []).map((x) => (typeof x.Data === 'string' ? JSON.parse(x.Data) : x.Data));
                    convId = rows[0]?.ID || null;
                }
            } catch { /* fall back to interactive chat */ }

            try { pw('close'); } catch { /* ignore */ }
            const chatUrl = convId
                ? `${BASE_URL}/app/chat/Conversations?conversationId=${convId}`
                : `${BASE_URL}/app/chat/Conversations`;
            pw('open', chatUrl, `--config=${configPath}`);
            pw('run-code', `async page => {
                await page.waitForTimeout(3000);
                await page.waitForFunction(() => {
                    const t = document.body.innerText || '';
                    return !t.includes('Loading workspace') && (t.includes('108') || t.includes('109') || t.includes('110') || t.includes('raw-milk-specs') || t.includes('batch-passport'));
                }, undefined, { timeout: 35000 }).catch(() => {});
                await page.waitForTimeout(2500);
                await page.evaluate(() => {
                    document.querySelectorAll('.messages-container, .chat-messages, [class*="message-list"], main').forEach((el) => {
                        if (el.scrollHeight > el.clientHeight) el.scrollTop = 0;
                    });
                });
                await page.waitForTimeout(600);
                await page.screenshot({ path: '${join(OUT_DIR, '06-chief-of-staff-github-copilot.png')}', scale: 'device', type: 'png' });
            }`);
            assertZeroConsoleErrors('06-chief-of-staff-github-copilot');
            await recordShot('06-chief-of-staff-github-copilot.png', 'Chief of Staff AI GitHub Copilot — Live Grounded ICF PR & Review Queue Briefing');
        }

        console.log(`\nPASS — Captured ${shots.length} marketing screenshots (0 console errors).\n`);
    } finally {
        try { pw('close'); } catch { /* ignore */ }
    }
}

main().catch((err) => {
    console.error('[screenshots:refresh] FAILED:', err);
    process.exit(1);
});
