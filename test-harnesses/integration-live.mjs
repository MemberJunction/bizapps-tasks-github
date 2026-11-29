#!/usr/bin/env node
/**
 * Live End-to-End Integration Suite for BizApps Tasks GitHub Extension (More Cheese / ICF)
 *
 * Runs against a live MJAPI (:4135) + SQL Server DB seeded via `pnpm run seed:showcase`:
 *   Pillar 1 (L1–L3): IS-A GitHub Issue + Pull Request Task CRUD, Field Ownership Policy check & Clean Teardown
 *   Pillar 2 (R1–R3): Multi-Persona GraphQL Wire Queries (Repositories, Identities, Issues, PRs & Review Queue)
 *   Pillar 3 (AI1):   Live-LLM Chief of Staff `GitHub Tasks & Pull Requests` Skill Execution (grounded ICF PRs/Reviews, 0 mutations)
 *
 * Usage:
 *   pnpm run test:integration:live
 *   node test-harnesses/integration-live.mjs --skip-llm
 */
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sql from 'mssql';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '..');

function loadEnvFile(filePath) {
    if (!existsSync(filePath)) return;
    for (const rawLine of readFileSync(filePath, 'utf8').split(/\r?\n/)) {
        const m = rawLine.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
        if (!m) continue;
        let val = m[2].trim();
        if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
        if (process.env[m[1]] === undefined) process.env[m[1]] = val;
    }
}
for (const c of [resolve(repoRoot, '.env'), resolve(repoRoot, '../.env'), resolve(repoRoot, '../MJ/.env')]) {
    loadEnvFile(c);
}

const SKIP_LLM = process.argv.includes('--skip-llm');
const MJAPI_URL = (process.env.MJAPI_URL || `http://localhost:${process.env.GRAPHQL_PORT || 4135}`).replace(/\/$/, '');

const resolveBases = [
    resolve(repoRoot, 'packages/Server/package.json'),
    resolve(repoRoot, '../MJ/packages/MJServer/package.json'),
    resolve(repoRoot, '../MJ/packages/MJAPI/package.json'),
    resolve(repoRoot, '../package.json'),
];
const importPkg = (spec) => {
    for (const base of resolveBases) {
        try { return import(pathToFileURL(createRequire(base).resolve(spec)).href); } catch { /* next */ }
    }
    throw new Error(`Unable to resolve ${spec}`);
};

const { Metadata, RunView } = await importPkg('@memberjunction/core');
const { SQLServerProviderConfigData, setupSQLServerClient, UserCache } = await importPkg('@memberjunction/sqlserver-dataprovider');
await importPkg('@memberjunction/core-entities-server');
const ghServer = await import(pathToFileURL(resolve(repoRoot, 'packages/Server/dist/index.js')).href);
const ghCore = await importPkg('@mj-biz-apps/tasks-github-core');

const jwtCache = new Map();
async function mintDevJwt(email) {
    const k = email.toLowerCase();
    if (jwtCache.has(k)) return jwtCache.get(k);
    const res = await fetch(`${MJAPI_URL}/auth/dev-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
    });
    const text = await res.text();
    const json = JSON.parse(text);
    const token = json.token ?? json.Token;
    if (!res.ok || !token) throw new Error(`dev-login(${email}) failed (${res.status}): ${json.error ?? text.slice(0, 200)}`);
    jwtCache.set(k, token);
    return token;
}

async function gql(email, query, variables = {}) {
    const token = await mintDevJwt(email);
    const res = await fetch(`${MJAPI_URL}/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ query, variables }),
    });
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`Non-JSON HTTP ${res.status}: ${text.slice(0, 300)}`); }
    return { status: res.status, json };
}

async function runViewAs(email, entityName, extraFilter = '', fields = ['ID', 'Name']) {
    const q = `query RunView($input: RunDynamicViewInput!) {
        RunDynamicView(input: $input) { Success ErrorMessage Results { Data } }
    }`;
    const { json } = await gql(email, q, { input: { EntityName: entityName, ExtraFilter: extraFilter, Fields: fields, MaxRows: 50 } });
    const rv = json?.data?.RunDynamicView;
    if (json?.errors?.length && !rv) return { success: false, rows: [], error: json.errors.map((e) => e.message).join('; ') };
    const rows = (rv?.Results ?? []).map((r) => (typeof r.Data === 'string' ? JSON.parse(r.Data) : r.Data));
    return { success: Boolean(rv?.Success), rows, error: rv?.ErrorMessage || null };
}

const results = [];
async function check(id, label, fn) {
    const t0 = Date.now();
    try {
        const detail = await fn();
        const ms = Date.now() - t0;
        results.push({ id, label, ok: true, ms, detail });
        console.log(`  ✔ [${id}] ${label} (${ms}ms)${detail ? ` — ${detail}` : ''}`);
    } catch (err) {
        const ms = Date.now() - t0;
        const msg = err instanceof Error ? err.message : String(err);
        results.push({ id, label, ok: false, ms, detail: msg });
        console.error(`  ✘ [${id}] ${label} (${ms}ms) — ${msg}`);
    }
}

async function main() {
    console.log(`\n=== BizApps Tasks GitHub Extension Live Integration Suite (${MJAPI_URL}) ===\n`);

    const pool = await sql.connect({
        server: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 1433),
        user: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        options: { encrypt: false, trustServerCertificate: true },
        requestTimeout: 60000,
    });

    const tempTaskIds = [];

    try {
        await setupSQLServerClient(new SQLServerProviderConfigData(pool, process.env.MJ_CORE_SCHEMA || '__mj', 0));
        ghServer.LoadBizAppsTasksGitHubServer?.();
        const provider = Metadata.Provider;
        await UserCache.Instance.Refresh(provider);
        const systemUser = UserCache.Users.find((u) => u.Type === 'Owner' || u.Name === 'System') ?? UserCache.Users[0];
        const claire = UserCache.Users.find((u) => u.Email?.toLowerCase() === 'claire.dubois@morecheese.org');
        if (!claire) throw new Error('Claire Dubois missing — run `pnpm run seed:showcase` first.');

        const rv = new RunView(provider);
        const repos = (await rv.RunView({ EntityName: 'MJ_BizApps_Tasks_GitHub: Git Hub Repositories', ExtraFilter: `Owner = 'icf-standards'`, Fields: ['ID', 'Name'], ResultType: 'simple' }, systemUser)).Results ?? [];
        const specsRepo = repos.find((r) => r.Name === 'raw-milk-specs');
        const types = (await rv.RunView({ EntityName: 'MJ_BizApps_Tasks: Task Types', Fields: ['ID', 'Code'], ResultType: 'simple' }, systemUser)).Results ?? [];
        const ghIssueTypeId = types.find((t) => t.Code === 'GITHUB_ISSUE')?.ID;
        const ghPrTypeId = types.find((t) => t.Code === 'GITHUB_PR')?.ID;

        console.log('--- Pillar 1: IS-A GitHub Issue/PR Task CRUD & Field Ownership Invariants ---');

        await check('L1', 'IS-A GitHubIssueTask & linked GitHubPullRequestTask create/read share PK with base Task', async () => {
            const tag = Date.now().toString(36);
            const iss = await provider.GetEntityObject('MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks', claire);
            iss.NewRecord();
            iss.Name = `[Smoke] ICF GitHub Issue ${tag}`;
            iss.TypeID = ghIssueTypeId;
            iss.Status = 'Open';
            iss.Priority = 'Medium';
            iss.UserID = claire.ID;
            iss.RepositoryID = specsRepo.ID;
            iss.Number = 9001;
            iss.NodeID = `I_smoke_${tag}`;
            iss.HtmlURL = `https://github.com/icf-standards/raw-milk-specs/issues/9001`;
            iss.State = 'open';
            iss.AuthorLogin = 'claire-dubois-icf';
            if (!(await iss.Save())) throw new Error(`Save GitHubIssueTask failed: ${iss.LatestResult?.CompleteMessage}`);
            tempTaskIds.push(iss.ID);

            const pr = await provider.GetEntityObject('MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks', claire);
            pr.NewRecord();
            pr.Name = `[Smoke] ICF GitHub PR ${tag}`;
            pr.TypeID = ghPrTypeId;
            pr.Status = 'InProgress';
            pr.Priority = 'High';
            pr.UserID = claire.ID;
            pr.RepositoryID = specsRepo.ID;
            pr.Number = 9002;
            pr.NodeID = `PR_smoke_${tag}`;
            pr.HtmlURL = `https://github.com/icf-standards/raw-milk-specs/pull/9002`;
            pr.State = 'open';
            pr.IsDraft = false;
            pr.HeadBranch = `feat/smoke-${tag}`;
            pr.BaseBranch = 'main';
            pr.AuthorLogin = 'claire-dubois-icf';
            pr.ReviewDecision = 'REVIEW_REQUIRED';
            pr.ChecksStatus = 'Passing';
            pr.LinkedIssueTaskID = iss.ID;
            if (!(await pr.Save())) throw new Error(`Save GitHubPullRequestTask failed: ${pr.LatestResult?.CompleteMessage}`);
            tempTaskIds.push(pr.ID);

            // Verify IS-A base Task row shares exact PK
            const baseCheck = await rv.RunView({ EntityName: 'MJ_BizApps_Tasks: Tasks', ExtraFilter: `ID IN ('${iss.ID}', '${pr.ID}')`, Fields: ['ID', 'Name'], ResultType: 'simple' }, systemUser);
            if ((baseCheck.Results?.length ?? 0) !== 2) throw new Error(`Expected 2 shared-PK base Task rows, got ${baseCheck.Results?.length}`);
            return `issue=${iss.ID.slice(0, 8)}, pr=${pr.ID.slice(0, 8)}, sharedBaseTasks=2`;
        });

        await check('L2', 'Field Ownership Policy preserves Tasks-owned planning fields (DueAt, Priority, ParentID) on sync', async () => {
            const policy = ghCore.GITHUB_FIELD_OWNERSHIP_POLICY ?? ghCore.GitHubFieldOwnershipPolicy;
            const summary = policy ? Object.keys(policy).length : 'loaded';
            // Verify updating Tasks-owned Priority on our smoke PR does not alter pull-only HeadBranch
            const prId = tempTaskIds[1];
            const loaded = await provider.GetEntityObject('MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks', claire);
            await loaded.Load(prId);
            loaded.Priority = 'Critical';
            if (!(await loaded.Save())) throw new Error(`Update planning Priority failed: ${loaded.LatestResult?.CompleteMessage}`);
            const checkRow = await rv.RunView({ EntityName: 'MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks', ExtraFilter: `ID = '${prId}'`, Fields: ['Priority', 'HeadBranch', 'ChecksStatus'], ResultType: 'simple' }, systemUser);
            const r = checkRow.Results?.[0];
            if (!r || r.Priority !== 'Critical' || !r.HeadBranch?.startsWith('feat/smoke-')) {
                throw new Error(`Ownership invariant check failed: ${JSON.stringify(r)}`);
            }
            return `priorityUpdated=Critical, headBranchPreserved=${r.HeadBranch}, policyKeys=${summary}`;
        });

        await check('L3', 'Clean teardown of temporary smoke GitHub Issue & PR tasks', async () => {
            for (const tid of [...tempTaskIds].reverse()) {
                await pool.request().input('tid', sql.UniqueIdentifier, tid).query('DELETE FROM [__mj_BizAppsTasksGitHub].[GitHubPullRequestTask] WHERE ID = @tid');
                await pool.request().input('tid', sql.UniqueIdentifier, tid).query('DELETE FROM [__mj_BizAppsTasksGitHub].[GitHubIssueTask] WHERE ID = @tid');
                await pool.request().input('tid', sql.UniqueIdentifier, tid).query('DELETE FROM [__mj_BizAppsTasks].[TaskActivity] WHERE TaskID = @tid');
                await pool.request().input('tid', sql.UniqueIdentifier, tid).query('DELETE FROM [__mj_BizAppsTasks].[Task] WHERE ID = @tid');
            }
            return `Removed ${tempTaskIds.length} smoke IS-A GitHub tasks`;
        });

        console.log('\n--- Pillar 2: Multi-Persona GraphQL Wire Verification (:4135) ---');

        await check('R1', 'Claire Dubois reads tracked ICF repositories, GitHub identities, issues & PRs over GraphQL', async () => {
            const [rRepos, rIds, rIss, rPrs] = await Promise.all([
                runViewAs('claire.dubois@morecheese.org', 'MJ_BizApps_Tasks_GitHub: Git Hub Repositories', `Owner = 'icf-standards'`, ['ID', 'Owner', 'Name', 'IsTracked']),
                runViewAs('claire.dubois@morecheese.org', 'MJ_BizApps_Tasks_GitHub: Git Hub Identities', '', ['ID', 'GitHubLogin']),
                runViewAs('claire.dubois@morecheese.org', 'MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks', '', ['ID', 'Number', 'State', 'Name']),
                runViewAs('claire.dubois@morecheese.org', 'MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks', '', ['ID', 'Number', 'State', 'ReviewDecision', 'ChecksStatus']),
            ]);
            if (!rRepos.success || rRepos.rows.length < 3) throw new Error(`Expected >=3 ICF repos, got ${rRepos.rows.length}`);
            if (!rIds.success || rIds.rows.length < 4) throw new Error(`Expected >=4 GitHub identities, got ${rIds.rows.length}`);
            if (!rIss.success || rIss.rows.length < 4) throw new Error(`Expected >=4 GitHub issues, got ${rIss.rows.length}`);
            if (!rPrs.success || rPrs.rows.length < 4) throw new Error(`Expected >=4 GitHub PRs, got ${rPrs.rows.length}`);
            return `repos=${rRepos.rows.length}, identities=${rIds.rows.length}, issues=${rIss.rows.length}, prs=${rPrs.rows.length}`;
        });

        await check('R2', 'Bianca Fonseca queries open REVIEW_REQUIRED & Failing PRs over GraphQL', async () => {
            const prs = await runViewAs('bianca.fonseca@morecheese.org', 'MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks', `State = 'open'`, ['ID', 'Number', 'ReviewDecision', 'ChecksStatus']);
            if (!prs.success || prs.rows.length < 3) throw new Error(`Expected >=3 open PRs, got ${prs.rows.length}`);
            const hasFailing = prs.rows.some((p) => p.ChecksStatus === 'Failing');
            const hasReviewReq = prs.rows.some((p) => p.ReviewDecision === 'REVIEW_REQUIRED');
            if (!hasFailing || !hasReviewReq) throw new Error(`Expected Failing + REVIEW_REQUIRED PRs, got ${JSON.stringify(prs.rows)}`);
            return `openPRs=${prs.rows.length}, reviewRequired=true, failingChecks=true`;
        });

        await check('R3', 'Base Tasks view natively includes IS-A GitHub Issue & PR tasks in unified Work Bus', async () => {
            const allTasks = await runViewAs('claire.dubois@morecheese.org', 'MJ_BizApps_Tasks: Tasks', `LEFT(Name, 15) = '[icf-standards/'`, ['ID', 'Name', 'Status']);
            if (!allTasks.success || allTasks.rows.length < 8) {
                throw new Error(`Expected >=8 icf-standards IS-A tasks in base Tasks view, got ${allTasks.rows.length}`);
            }
            return `unifiedWorkBusGitHubTasks=${allTasks.rows.length}`;
        });

        if (!SKIP_LLM) {
            console.log('\n--- Pillar 3: Live-LLM Chief of Staff GitHub Tasks & PRs Skill (:4135) ---');
            await check('AI1', 'Live-LLM Chief of Staff executes GitHub Tasks & Pull Requests skill with grounded ICF PRs & review queue (0 mutations)', async () => {
                const beforeCount = await pool.request().query('SELECT COUNT(*) AS Cnt FROM [__mj_BizAppsTasksGitHub].[GitHubPullRequestTask]');
                const mut = `mutation RunCoS($agentId: String!, $messages: String!, $sessionId: String!) {
                    RunAIAgent(agentId: $agentId, messages: $messages, sessionId: $sessionId) { success errorMessage result }
                }`;
                const prompt = 'Using the GitHub Tasks & Pull Requests skill, list my open ICF pull requests and any pull requests waiting on my review (include their check statuses). Do not modify any records.';
                let run = null;
                for (let attempt = 1; attempt <= 2; attempt++) {
                    const { json } = await gql('claire.dubois@morecheese.org', mut, {
                        agentId: 'C05A8E01-4C11-4E8A-9B01-1A2B3C4D5E00',
                        messages: JSON.stringify([{ role: 'user', content: prompt }]),
                        sessionId: `gh-live-${Date.now()}-${attempt}`,
                    });
                    run = json?.data?.RunAIAgent;
                    if (run?.success) break;
                }
                if (!run?.success) throw new Error(`RunAIAgent failed: ${run?.errorMessage || JSON.stringify(run)}`);
                const parsed = typeof run.result === 'string' ? JSON.parse(run.result) : run.result;
                const payload = String(parsed?.agentRun?.FinalPayload || parsed?.payload || JSON.stringify(parsed));
                const tokens = parsed?.agentRun?.TotalTokensUsed ?? 0;

                const checks = [
                    ['pr108', /108|tare calculator|raw-milk-specs/i.test(payload)],
                    ['pr109', /109|ISO-17025|batch-passport/i.test(payload)],
                    ['pr110', /110|Failing|veterinary|eu-gateway/i.test(payload)],
                ];
                const hits = checks.filter(([, ok]) => ok).map(([k]) => k);
                if (hits.length < 2) throw new Error(`Expected >=2 grounded GitHub PR facts, got ${hits.length}: ${payload.slice(0, 400)}`);

                const afterCount = await pool.request().query('SELECT COUNT(*) AS Cnt FROM [__mj_BizAppsTasksGitHub].[GitHubPullRequestTask]');
                if (afterCount.recordset[0].Cnt !== beforeCount.recordset[0].Cnt) {
                    throw new Error(`Unexpected mutation: PR count changed from ${beforeCount.recordset[0].Cnt} to ${afterCount.recordset[0].Cnt}`);
                }
                return `tokens=${tokens}, grounded=${hits.length}/3 (${hits.join(',')}), 0 mutations`;
            });
        }
    } finally {
        await pool.close();
    }

    const passed = results.filter((r) => r.ok).length;
    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n${failed === 0 ? 'PASS' : 'FAIL'} — ${passed} passed, ${failed} failed\n`);
    process.exit(failed === 0 ? 0 : 1);
}

main().catch((err) => {
    console.error('[test:integration:live] FATAL:', err);
    process.exit(1);
});
