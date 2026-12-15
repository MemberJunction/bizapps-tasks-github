#!/usr/bin/env node
/**
 * Self-Contained Idempotent Showcase Seeder — More Cheese (ICF) for BizApps Tasks GitHub Extension
 *
 * Seeds public-safe International Cheese Federation (ICF) open-standards GitHub repositories,
 * contributor identity mappings, and IS-A GitHub Issue & Pull Request tasks linked into the
 * ICF WBS hierarchy:
 *   - 3 GitHub Repositories (`icf-standards/raw-milk-specs`, `icf-standards/batch-passport-schema`, `icf-standards/judging-calibration-kit`)
 *   - 4 GitHub Identities mapped to ICF People (`claire-dubois-icf`, `bianca-fonseca-icf`, `marco-bellini-icf`, `haruto-yamamoto-icf`)
 *   - 4 IS-A `GitHub Issue Tasks` (open, blocked, completed)
 *   - 4 IS-A `GitHub Pull Request Tasks` (REVIEW_REQUIRED, APPROVED, CHANGES_REQUESTED + Failing checks, Merged)
 *
 * Usage:
 *   pnpm run seed:showcase
 *   node scripts/seed-more-cheese-tasks-github.mjs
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
try {
    await importPkg('@mj-biz-apps/common-entities');
    await importPkg('@mj-biz-apps/tasks-entities');
    const ts = await importPkg('@mj-biz-apps/tasks-server');
    ts.LoadBizAppsTasksServer?.();
} catch { /* optional */ }

const q = (s) => String(s ?? '').replace(/'/g, "''");
const daysFromNow = (d) => {
    const dt = new Date();
    dt.setUTCDate(dt.getUTCDate() + d);
    dt.setUTCHours(17, 0, 0, 0);
    return dt;
};

const ICF_CONTRIBUTORS = [
    { key: 'claire', email: 'claire.dubois@morecheese.org', first: 'Claire', last: 'Dubois', name: 'Claire Dubois', login: 'claire-dubois-icf', ghId: 901001 },
    { key: 'bianca', email: 'bianca.fonseca@morecheese.org', first: 'Bianca', last: 'Fonseca', name: 'Bianca Fonseca', login: 'bianca-fonseca-icf', ghId: 901002 },
    { key: 'marco', email: 'marco.bellini@morecheese.org', first: 'Marco', last: 'Bellini', name: 'Marco Bellini', login: 'marco-bellini-icf', ghId: 901003 },
    { key: 'haruto', email: 'haruto.yamamoto@morecheese.org', first: 'Haruto', last: 'Yamamoto', name: 'Haruto Yamamoto', login: 'haruto-yamamoto-icf', ghId: 901004 },
];

async function main() {
    console.log('\n=== More Cheese (ICF) — BizApps Tasks GitHub Extension Showcase Seeder ===');

    const pool = await sql.connect({
        server: process.env.DB_HOST || 'localhost',
        port: Number(process.env.DB_PORT || 1433),
        user: process.env.DB_USERNAME,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_DATABASE,
        options: { encrypt: false, trustServerCertificate: true },
        requestTimeout: 60000,
    });

    try {
        await setupSQLServerClient(new SQLServerProviderConfigData(pool, process.env.MJ_CORE_SCHEMA || '__mj', 0));
        ghServer.LoadBizAppsTasksGitHubServer?.();

        const provider = Metadata.Provider;
        await UserCache.Instance.Refresh(provider);
        const systemUser = UserCache.Users.find((u) => u.Type === 'Owner' || u.Name === 'System') ?? UserCache.Users[0];
        const rv = new RunView(provider);

        async function findRows(entityName, filter, fields = ['ID'], user = systemUser) {
            const r = await rv.RunView({ EntityName: entityName, ExtraFilter: filter, Fields: fields, ResultType: 'simple', BypassCache: true }, user);
            if (!r.Success) throw new Error(`RunView(${entityName}) failed: ${r.ErrorMessage}`);
            return r.Results ?? [];
        }

        async function upsert(entityName, filter, fillFn, user = systemUser) {
            const existing = await findRows(entityName, filter, ['ID'], user);
            const e = await provider.GetEntityObject(entityName, user);
            const exists = existing.length > 0;
            if (exists) await e.Load(existing[0].ID);
            else e.NewRecord();
            fillFn(e, exists);
            const ok = await e.Save();
            if (!ok) throw new Error(`Save(${entityName}) failed: ${e.LatestResult?.CompleteMessage || 'unknown'}`);
            return e;
        }

        // 1. Resolve ICF People, Users & GitHub Identities
        const peopleEntityId = provider.EntityByName('MJ_BizApps_Common: People')?.ID;
        const personByKey = new Map();
        for (const c of ICF_CONTRIBUTORS) {
            const usr = await upsert('MJ: Users', `LOWER(Email) = '${q(c.email)}'`, (e, exists) => {
                e.Name = c.name;
                e.FirstName = c.first;
                e.LastName = c.last;
                e.Email = c.email;
                e.Type = 'User';
                e.IsActive = true;
                if (!exists) e.LinkedRecordType = 'None';
            });
            const person = await upsert('MJ_BizApps_Common: People', `LOWER(Email) = '${q(c.email)}'`, (e) => {
                e.FirstName = c.first;
                e.LastName = c.last;
                e.Email = c.email;
                e.Status = 'Active';
                if ('LinkedUserID' in e) e.LinkedUserID = usr.ID;
            });
            personByKey.set(c.key, { userId: usr.ID, personId: person.ID, login: c.login, name: c.name });

            await upsert(
                'MJ_BizApps_Tasks_GitHub: Git Hub Identities',
                `GitHubLogin = '${q(c.login)}'`,
                (gi) => {
                    gi.GitHubLogin = c.login;
                    gi.PersonID = person.ID;
                    gi.GitHubUserID = String(c.ghId);
                    gi.IsActive = true;
                },
            );
        }
        console.log(`  ✔ GitHub Identities: ${ICF_CONTRIBUTORS.length} ICF contributor mappings seeded`);

        // 2. Tracked ICF Open-Standards Repositories
        const REPOS = [
            { key: 'specs', owner: 'icf-standards', name: 'raw-milk-specs', branch: 'main', tracked: true, rule: 'All', inst: 'inst-icf-specs-01' },
            { key: 'passport', owner: 'icf-standards', name: 'batch-passport-schema', branch: 'main', tracked: true, rule: 'All', inst: 'inst-icf-passport-02' },
            { key: 'judging', owner: 'icf-standards', name: 'judging-calibration-kit', branch: 'main', tracked: true, rule: 'AssignedOnly', inst: 'inst-icf-judging-03' },
        ];
        const repoByKey = new Map();
        for (const r of REPOS) {
            const obj = await upsert(
                'MJ_BizApps_Tasks_GitHub: Git Hub Repositories',
                `Owner = '${q(r.owner)}' AND Name = '${q(r.name)}'`,
                (e) => {
                    e.Owner = r.owner;
                    e.Name = r.name;
                    e.DefaultBranch = r.branch;
                    e.IsTracked = r.tracked;
                    e.ImportRule = r.rule;
                    e.InstallationID = r.inst;
                },
            );
            repoByKey.set(r.key, obj.ID);
        }
        console.log(`  ✔ GitHub Repositories: ${REPOS.length} tracked ICF open-standards repositories`);

        // Resolve TaskTypes, TaskRoles, and optional ICF WBS Parent Task
        const taskTypes = await findRows('MJ_BizApps_Tasks: Task Types', '', ['ID', 'Code']);
        const ghIssueTypeId = taskTypes.find((t) => t.Code === 'GITHUB_ISSUE')?.ID;
        const ghPrTypeId = taskTypes.find((t) => t.Code === 'GITHUB_PR')?.ID;
        const taskRoles = await findRows('MJ_BizApps_Tasks: Task Roles', '', ['ID', 'Name']);
        const primaryRoleId = taskRoles.find((r) => r.Name === 'Primary')?.ID;
        const reviewerRoleId = taskRoles.find((r) => r.Name === 'Reviewer')?.ID;

        const wbsParents = await findRows('MJ_BizApps_Tasks: Tasks', `Name = 'ICF-STD-202 Global Labeling Rollout & Lab Harmonization'`, ['ID']);
        const wbsParentId = wbsParents[0]?.ID ?? null;

        async function assignPerson(taskId, personKey, roleId) {
            const pid = personByKey.get(personKey).personId;
            await upsert('MJ_BizApps_Tasks: Task Assignments', `TaskID = '${taskId}' AND AssigneeRecordID = '${pid}'`, (a) => {
                a.TaskID = taskId;
                a.AssigneeEntityID = peopleEntityId;
                a.AssigneeRecordID = pid;
                if (roleId) a.TaskRoleID = roleId;
                a.Status = 'InProgress';
            });
        }

        // 3. IS-A GitHub Issue Tasks (4 issues across open, blocked, completed)
        const ISSUES = [
            {
                key: 'iss41',
                repo: 'specs',
                number: 41,
                nodeId: 'I_icfStd202Moisture41',
                name: '[icf-standards/raw-milk-specs#41] Add 30-day washed-rind moisture-loss JSON schema',
                desc: 'Define machine-readable moisture-loss reference bands for ICF-STD-202 cut-and-wrap retail wedges.',
                status: 'InProgress',
                priority: 'High',
                pct: 70,
                due: 5,
                state: 'open',
                stateReason: null,
                labels: ['icf-std-202', 'schema', 'standards'],
                milestone: 'ICF-STD-202 v2.0',
                author: 'bianca',
                assignees: ['bianca', 'claire'],
                parentId: wbsParentId,
            },
            {
                key: 'iss42',
                repo: 'passport',
                number: 42,
                nodeId: 'I_icfBatchPassport42',
                name: '[icf-standards/batch-passport-schema#42] Define GS1 QR batch-passport allergen & aging fields',
                desc: 'Standardize raw-milk aging duration, ISO-17025 lab certificate hash, and allergen codes in batch passports.',
                status: 'Open',
                priority: 'Critical',
                pct: 35,
                due: 7,
                state: 'open',
                stateReason: null,
                labels: ['gs1', 'traceability', 'critical'],
                milestone: 'FY2026 Q4 Spec',
                author: 'marco',
                assignees: ['marco', 'claire'],
                parentId: wbsParentId,
            },
            {
                key: 'iss43',
                repo: 'passport',
                number: 43,
                nodeId: 'I_icfEuVetNamespace43',
                name: '[icf-standards/batch-passport-schema#43] Align EU veterinary certificate XML namespace with 2026 gateway',
                desc: 'Blocked pending official OID prefix publication from the European Food Safety working group.',
                status: 'Blocked',
                priority: 'High',
                pct: 25,
                due: 3,
                state: 'open',
                stateReason: null,
                labels: ['eu-customs', 'blocked', 'compliance'],
                milestone: 'FY2026 Q4 Spec',
                author: 'marco',
                assignees: ['claire', 'marco'],
                parentId: null,
            },
            {
                key: 'iss19',
                repo: 'judging',
                number: 19,
                nodeId: 'I_icfJudgingTaxonomy19',
                name: '[icf-standards/judging-calibration-kit#19] Publish multilingual sensory descriptor taxonomy (EN/FR/IT/JA)',
                desc: 'Ship harmonized blind-tasting flavor and rind descriptors across all 4 official Championship languages.',
                status: 'Completed',
                priority: 'Medium',
                pct: 100,
                due: -4,
                state: 'closed',
                stateReason: 'completed',
                labels: ['i18n', 'championship-2026'],
                milestone: 'WCC 2026',
                author: 'haruto',
                assignees: ['haruto'],
                parentId: null,
            },
        ];

        const issueIdByKey = new Map();
        const now = new Date();
        for (const iss of ISSUES) {
            const repoId = repoByKey.get(iss.repo);
            const repoMeta = REPOS.find((r) => r.key === iss.repo);
            const e = await upsert(
                'MJ_BizApps_Tasks_GitHub: Git Hub Issue Tasks',
                `NodeID = '${q(iss.nodeId)}'`,
                (t) => {
                    t.Name = iss.name;
                    t.Description = iss.desc;
                    t.TypeID = ghIssueTypeId;
                    t.Status = iss.status;
                    t.Priority = iss.priority;
                    t.PercentComplete = iss.pct;
                    t.DueAt = daysFromNow(iss.due);
                    t.UserID = personByKey.get(iss.assignees[0]).userId;
                    if (iss.parentId) t.ParentID = iss.parentId;
                    t.RepositoryID = repoId;
                    t.Number = iss.number;
                    t.NodeID = iss.nodeId;
                    t.HtmlURL = `https://github.com/${repoMeta.owner}/${repoMeta.name}/issues/${iss.number}`;
                    t.State = iss.state;
                    t.StateReason = iss.stateReason;
                    t.Labels = JSON.stringify(iss.labels);
                    t.Milestone = iss.milestone;
                    t.AuthorLogin = personByKey.get(iss.author).login;
                    t.BodyHash = `icf-issue-${iss.number}-v1`;
                    t.GitHubUpdatedAt = now;
                    t.LastSyncedAt = now;
                },
            );
            issueIdByKey.set(iss.key, e.ID);
            for (const aKey of iss.assignees) {
                await assignPerson(e.ID, aKey, primaryRoleId);
            }
        }
        console.log(`  ✔ GitHub Issue Tasks (IS-A Task): ${ISSUES.length} issues seeded`);

        // 4. IS-A GitHub Pull Request Tasks (4 PRs spanning REVIEW_REQUIRED, APPROVED, CHANGES_REQUESTED/Failing, Merged)
        const PRS = [
            {
                repo: 'specs',
                number: 108,
                nodeId: 'PR_icfStd202TareCalc108',
                name: '[icf-standards/raw-milk-specs#108] feat(std-202): add cut-wedge tare calculator & 30-day moisture table',
                desc: 'Implements JSON Schema v2.0 moisture-loss tolerance tables and tare validation suite for ICF-STD-202.',
                status: 'InProgress',
                priority: 'High',
                pct: 85,
                due: 2,
                state: 'open',
                isDraft: false,
                headBranch: 'feat/std-202-moisture-table',
                headSha: 'a81f3c2d9e40b71234567890abcdef1234567890',
                baseBranch: 'main',
                author: 'bianca',
                reviewer: 'claire',
                reviewDecision: 'REVIEW_REQUIRED',
                checksStatus: 'Passing',
                changedFiles: 8,
                additions: 412,
                deletions: 28,
                labels: ['icf-std-202', 'ready-for-review'],
                milestone: 'ICF-STD-202 v2.0',
                mergedAt: null,
                linkedIssueKey: 'iss41',
            },
            {
                repo: 'passport',
                number: 109,
                nodeId: 'PR_icfPassportLabSig109',
                name: '[icf-standards/batch-passport-schema#109] feat(passport): validate ISO-17025 lab signatures on batch JSON',
                desc: 'Adds detached Ed25519 signature verification for accredited raw-milk aging lab certificates.',
                status: 'InProgress',
                priority: 'High',
                pct: 90,
                due: 3,
                state: 'open',
                isDraft: false,
                headBranch: 'feat/iso17025-signature-check',
                headSha: 'b92e4d3a0f51c82345678901bcdef23456789012',
                baseBranch: 'main',
                author: 'claire',
                reviewer: 'bianca',
                reviewDecision: 'APPROVED',
                checksStatus: 'Passing',
                changedFiles: 12,
                additions: 640,
                deletions: 45,
                labels: ['security', 'traceability', 'approved'],
                milestone: 'FY2026 Q4 Spec',
                mergedAt: null,
                linkedIssueKey: 'iss42',
            },
            {
                repo: 'passport',
                number: 110,
                nodeId: 'PR_icfEuVetOidMap110',
                name: '[icf-standards/batch-passport-schema#110] fix(eu-gateway): map updated veterinary certificate OID prefix',
                desc: 'Updates EU customs XML mapper; CI schema fixture test failing pending revised XSD attachment.',
                status: 'Blocked',
                priority: 'Critical',
                pct: 45,
                due: 1,
                state: 'open',
                isDraft: false,
                headBranch: 'fix/eu-vet-oid-prefix',
                headSha: 'c03f5e4b1a62d93456789012cdef345678901234',
                baseBranch: 'main',
                author: 'marco',
                reviewer: 'claire',
                reviewDecision: 'CHANGES_REQUESTED',
                checksStatus: 'Failing',
                changedFiles: 5,
                additions: 148,
                deletions: 62,
                labels: ['eu-customs', 'bug', 'needs-fix'],
                milestone: 'FY2026 Q4 Spec',
                mergedAt: null,
                linkedIssueKey: 'iss43',
            },
            {
                repo: 'judging',
                number: 105,
                nodeId: 'PR_icfJudgingI18n105',
                name: '[icf-standards/judging-calibration-kit#105] docs(i18n): ship v2.0 EN/FR/IT/JA blind-tasting descriptors',
                desc: 'Merged multilingual calibration taxonomy used by 240 judges at the 2026 World Cheese Championship.',
                status: 'Completed',
                priority: 'Medium',
                pct: 100,
                due: -3,
                state: 'merged',
                isDraft: false,
                headBranch: 'docs/i18n-v2-descriptors',
                headSha: 'd14a6f5c2b73e04567890123def4567890123456',
                baseBranch: 'main',
                author: 'haruto',
                reviewer: 'claire',
                reviewDecision: 'APPROVED',
                checksStatus: 'Passing',
                changedFiles: 14,
                additions: 890,
                deletions: 110,
                labels: ['i18n', 'championship-2026'],
                milestone: 'WCC 2026',
                mergedAt: daysFromNow(-3),
                linkedIssueKey: 'iss19',
            },
        ];

        for (const pr of PRS) {
            const repoId = repoByKey.get(pr.repo);
            const repoMeta = REPOS.find((r) => r.key === pr.repo);
            const linkedIssueId = issueIdByKey.get(pr.linkedIssueKey) ?? null;
            const e = await upsert(
                'MJ_BizApps_Tasks_GitHub: Git Hub Pull Request Tasks',
                `NodeID = '${q(pr.nodeId)}'`,
                (t) => {
                    t.Name = pr.name;
                    t.Description = pr.desc;
                    t.TypeID = ghPrTypeId;
                    t.Status = pr.status;
                    t.Priority = pr.priority;
                    t.PercentComplete = pr.pct;
                    t.DueAt = daysFromNow(pr.due);
                    t.UserID = personByKey.get(pr.author).userId;
                    if (wbsParentId && pr.repo === 'specs') t.ParentID = wbsParentId;
                    t.RepositoryID = repoId;
                    t.Number = pr.number;
                    t.NodeID = pr.nodeId;
                    t.HtmlURL = `https://github.com/${repoMeta.owner}/${repoMeta.name}/pull/${pr.number}`;
                    t.State = pr.state;
                    t.IsDraft = pr.isDraft;
                    t.HeadBranch = pr.headBranch;
                    t.HeadSha = pr.headSha;
                    t.BaseBranch = pr.baseBranch;
                    t.AuthorLogin = personByKey.get(pr.author).login;
                    t.ReviewDecision = pr.reviewDecision;
                    t.ChecksStatus = pr.checksStatus;
                    t.ChangedFiles = pr.changedFiles;
                    t.Additions = pr.additions;
                    t.Deletions = pr.deletions;
                    t.Labels = JSON.stringify(pr.labels);
                    t.Milestone = pr.milestone;
                    t.MergedAt = pr.mergedAt;
                    t.LinkedIssueTaskID = linkedIssueId;
                    t.BodyHash = `icf-pr-${pr.number}-v1`;
                    t.GitHubUpdatedAt = now;
                    t.LastSyncedAt = now;
                },
            );
            await assignPerson(e.ID, pr.author, primaryRoleId);
            if (pr.reviewer) await assignPerson(e.ID, pr.reviewer, reviewerRoleId);
        }
        console.log(`  ✔ GitHub Pull Request Tasks (IS-A Task): ${PRS.length} PRs seeded (REVIEW_REQUIRED, APPROVED, CHANGES_REQUESTED/Failing, Merged)`);

        console.log('\nPASS — More Cheese (ICF) BizApps Tasks GitHub dataset seeded idempotently.\n');
    } finally {
        await pool.close();
    }
}

main().catch((err) => {
    console.error('[seed:showcase] FAILED:', err);
    process.exit(1);
});
