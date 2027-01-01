#!/usr/bin/env node
// ==============================================================================
// Client bundle guard: every package the host Explorer will bundle must bundle for a browser.
//
// `mj app install` puts every `client` package, and every `shared` package that may run in a
// browser, into the host's `dynamicPackages.client`. Explorer's prebuild then writes one static
// import per enabled entry (`mj codegen manifest --open-app-client-bootstrap`), and its esbuild
// build bundles each of them for the browser. `mj app install` also pins EVERY `shared` package in
// the host Explorer's `package.json`, and `mj codegen manifest` scans pinned packages for
// `@RegisterClass` and imports what it finds — so a `shared` entry that MJ keeps out of
// `dynamicPackages.client` (`"role": "actions"` or `"platform": "node"`) can still reach the
// browser bundle. One Node built-in anywhere in that graph (`node:crypto`, `fs`, or a server
// package such as `@memberjunction/ai-prompts` that reaches them) fails the WHOLE host build with
// `Could not resolve "..."`. That is how 7.0.0 shipped: `tasks-github-core` sat under `shared`,
// and aidp-next's Explorer build failed with 36 errors.
//
// The check reads mj-app.json with MemberJunction's own manifest loader and routes packages with
// MJ's own `PackageRunsOnTier`, so it follows the exact same rule as `mj app install`:
//   - any `shared` entry that `PackageRunsOnTier(pkg, 'client')` keeps out of the client tier
//     fails immediately ("move it to `packages.server`"), which also enforces the rule against
//     `"platform": "node"` under `shared`;
//   - every client-tier package has its built `main` bundled with esbuild for the browser, as
//     Explorer does, and fails on any error. It bundles rather than greps for `node:` imports
//     because the danger is usually transitive: of the 35 errors in core 7.0.0's own browser
//     bundle, 6 come from core's files and 29 from its dependencies, which a grep of this repo
//     cannot see.
//
// Fix a failure by moving the package to `packages.server` (a Node-only library or actions
// package), or by moving the Node-only code out of a package the browser needs. Do not mark a
// Node-only package `"platform": "node"` or `"role": "actions"` under `shared`: MJ 6.3 still pins
// every `shared` package in the client workspace's package.json, whatever its platform.
//
// @angular/* and rxjs stay external: the host provides them and they are browser code by design.
// Everything else, MemberJunction included, is bundled, as in the host. The options (externals and
// loaders) match the browser-bundle test aidp-next runs on its own Explorer, so a pass here predicts
// a pass there.
//
// Run after `pnpm run build:packages` (it reads each package's dist).
// Usage:  node .github/scripts/check-client-bundle.mjs [repo-root]
//         node .github/scripts/check-client-bundle.mjs --self-test
// Exit:   0 = every client-tier package bundles and no shared entry is kept out of the client tier,
//         1 = at least one package fails to bundle or a shared entry is kept out of the client tier,
//         2 = misconfiguration (bad argument, invalid manifest, package not in this repo, not built,
//             or an entry field other than `main` that the check cannot follow).
// ==============================================================================
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');
const EXTERNAL = ['@angular/*', 'rxjs', 'rxjs/*'];
const require = createRequire(join(REPO_ROOT, 'package.json'));

/** A misconfiguration (exit 2), as opposed to a package that does not bundle (exit 1). */
class SetupError extends Error {}

/**
 * MemberJunction's Open App engine, the copy `@memberjunction/cli` (a root devDependency) runs.
 * Resolved through the CLI, not declared at the root: a root entry re-resolves peer contexts across
 * the whole lockfile, and this way the check can never route by a different rule than the CLI the
 * repo installs with.
 */
async function loadOpenAppEngine() {
  const cliRequire = createRequire(require.resolve('@memberjunction/cli/package.json'));
  return import(pathToFileURL(cliRequire.resolve('@memberjunction/open-app-engine')).href);
}

/**
 * Entry fields a browser bundler reads before `main`. The check bundles `main`; if a client-tier
 * package declares one of these, Explorer may bundle a different file, so the check refuses to guess.
 */
const BROWSER_ENTRY_FIELDS = ['exports', 'browser', 'module'];

/** The packages in `<root>/packages/*`, by name: `{ dir, main, entryFields }`. None if there is no `packages/`. */
function findWorkspacePackages(root) {
  const packagesDir = join(root, 'packages');
  const byName = new Map();
  if (!existsSync(packagesDir)) {
    return byName;
  }
  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    const manifestPath = join(packagesDir, entry.name, 'package.json');
    if (!entry.isDirectory() || !existsSync(manifestPath)) {
      continue;
    }
    const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'));
    byName.set(pkg.name, {
      dir: join(packagesDir, entry.name),
      main: pkg.main ?? 'index.js',
      entryFields: BROWSER_ENTRY_FIELDS.filter((field) => pkg[field] !== undefined),
    });
  }
  return byName;
}

/**
 * Loads `mj-app.json` with MJ's own manifest loader and splits client-tier packages from `shared`
 * entries that `PackageRunsOnTier(pkg, 'client')` keeps out of the client tier.
 */
async function inspectManifest(root) {
  const engine = await loadOpenAppEngine();
  const loaded = engine.LoadManifestFromFile(join(root, 'mj-app.json'));
  if (!loaded.Success) {
    throw new SetupError(`mj-app.json is not a valid Open App manifest:\n  ${loaded.Errors.join('\n  ')}`);
  }
  const { client = [], shared = [] } = loaded.Manifest.packages ?? {};
  const clientTier = [...client, ...shared]
    .filter((pkg) => engine.PackageRunsOnTier(pkg, 'client'))
    .map((pkg) => pkg.name);
  const disallowedShared = shared.filter((pkg) => !engine.PackageRunsOnTier(pkg, 'client'));
  return { clientTier, disallowedShared };
}

/**
 * The manifest's packages that MJ puts on the client tier: `client` and `shared` entries where
 * `PackageRunsOnTier(pkg, 'client')` is true.
 */
export async function ListClientTierPackages(root) {
  return (await inspectManifest(root)).clientTier;
}

/** Explains why a `shared` entry that MJ keeps out of the client tier must move to `packages.server`. */
function describeNonClientShared(pkg) {
  const cause = pkg.platform ? `platform "${pkg.platform}"` : `role "${pkg.role}"`;
  return {
    brief: `packages.shared, ${cause} — move it to \`packages.server\``,
    detail: `in \`packages.shared\`, but ${cause} keeps it out of the client tier. `
      + '`mj app install` still pins every `shared` package in the host Explorer\'s package.json, '
      + 'where `mj codegen manifest` can import it — move it to `packages.server`.',
  };
}

/** Bundles one entry file for the browser; returns the unresolved imports (empty = it bundles). */
async function bundleForBrowser(entry) {
  const esbuild = require('esbuild');
  try {
    await esbuild.build({
      entryPoints: [entry], bundle: true, platform: 'browser', format: 'esm', write: false,
      logLevel: 'silent', external: EXTERNAL, loader: { '.css': 'empty', '.html': 'text' },
    });
    return [];
  } catch (error) {
    if (!Array.isArray(error?.errors)) {
      throw error;
    }
    return error.errors.map((e) => ({
      text: e.text,
      at: e.location ? `${e.location.file}:${e.location.line}` : '(no location)',
    }));
  }
}

/**
 * Checks every client-tier package and rejects any `shared` entry kept out of the client tier;
 * returns `{ name, problems, reason? }[]` for failures.
 */
export async function CheckRepo(root) {
  const { clientTier, disallowedShared } = await inspectManifest(root);
  const workspace = findWorkspacePackages(root);
  const failures = [];
  for (const name of clientTier) {
    const pkg = workspace.get(name);
    if (!pkg) {
      throw new SetupError(`${name} is in mj-app.json but not in packages/: fix the manifest entry.`);
    }
    if (pkg.entryFields.length > 0) {
      throw new SetupError(`${name} declares ${pkg.entryFields.join(', ')} in package.json. This check bundles \`main\` only, `
        + 'and Explorer may resolve a different entry: teach the check to resolve the entry the way a browser bundler does.');
    }
    const entry = join(pkg.dir, pkg.main);
    if (!existsSync(entry)) {
      throw new SetupError(`${relative(root, entry)} does not exist: run \`pnpm run build:packages\` first.`);
    }
    const problems = await bundleForBrowser(entry);
    console.log(`${problems.length === 0 ? '✓' : '✗'} ${name} (${relative(root, entry)})`);
    if (problems.length > 0) {
      failures.push({ name, problems });
    }
  }
  for (const pkg of disallowedShared) {
    const { brief, detail } = describeNonClientShared(pkg);
    console.log(`✗ ${pkg.name} (mj-app.json: ${brief})`);
    failures.push({ name: pkg.name, reason: detail, problems: [{ text: detail, at: 'mj-app.json' }] });
  }
  return failures;
}

async function report(root) {
  const failures = await CheckRepo(root);
  for (const failure of failures) {
    if (failure.reason) {
      console.log(`\n✗ ${failure.name}: ${failure.reason}`);
      continue;
    }
    const { name, problems } = failure;
    const unresolved = [...new Set(problems.map((p) => /Could not resolve "([^"]+)"/.exec(p.text)?.[1] ?? p.text))];
    console.log(`\n✗ ${name}: ${problems.length} esbuild error(s) bundling for the browser. Unresolved: ${unresolved.sort().join(', ')}`);
    for (const p of problems.slice(0, 5)) {
      console.log(`    ${p.at}: ${p.text}`);
    }
  }
  if (failures.length > 0) {
    console.log('\nThe host Explorer pins every `client` and `shared` package and can bundle them, so its build would fail. '
      + 'A Node-only package belongs in `packages.server` of mj-app.json (see "Manifest tiers" in CLAUDE.md).');
    return 1;
  }
  console.log('\n✓ Every client-tier package in mj-app.json bundles for the browser.');
  return 0;
}

// ---------------------------------------------------------------------------
// Self-test: fixture apps whose verdict is known. A pass means the check can fail.
// ---------------------------------------------------------------------------

const NODE_ONLY = "import { createHash } from 'node:crypto';\nexport const hash = (s) => createHash('sha256').update(s).digest('hex');\n";
const BROWSER_SAFE = "export const greet = (s) => `hello ${s}`;\n";
const BOOTSTRAP = { role: 'bootstrap', startupExport: 'LoadDemoClient' };

/**
 * The manifest every fixture starts from: self-contained, so the self-test tests the guard alone and
 * does not break when this repo's own mj-app.json is invalid or gains fields (such as `publicPages`)
 * that constrain `packages`.
 */
const FIXTURE_MANIFEST = {
  manifestVersion: 1, name: 'demo-app', displayName: 'Demo', description: 'Self-test fixture.', version: '1.0.0',
  publisher: { name: 'Demo' }, repository: 'https://github.com/example/demo-app', mjVersionRange: '>=6.3.0-edge.4 <6.4.0',
};

const SHARED_ACTIONS_FIXTURE = {
  name: 'a shared actions package fails (MJ keeps it out of the client tier, but still pins it in Explorer)', expect: 1,
  mustSay: 'move it to `packages.server`', packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/actions', role: 'actions' }] },
  sources: { '@demo/ng': BROWSER_SAFE, '@demo/actions': NODE_ONLY },
};

const FIXTURES = [
  { name: 'browser-safe client and shared packages pass', expect: 0, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/entities', role: 'library' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/entities': BROWSER_SAFE } },
  { name: 'a shared library with a Node built-in fails (the 7.0.0 bug)', expect: 1, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/core', role: 'library' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/core': NODE_ONLY } },
  { name: 'a client package that reaches Node through a relative import fails', expect: 1, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }] },
    sources: { '@demo/ng': "export * from './inner.js';\n" }, extra: { '@demo/ng': { 'inner.js': NODE_ONLY } } },
  { name: 'a Node-only library under server is not bundled', expect: 0, packages: {
    server: [{ name: '@demo/core', role: 'library' }], client: [{ name: '@demo/ng', ...BOOTSTRAP }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/core': NODE_ONLY } },
  SHARED_ACTIONS_FIXTURE,
  { name: 'a shared library with platform "node" fails even with browser-safe code', expect: 1,
    mustSay: 'move it to `packages.server`', packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/core', role: 'library', platform: 'node' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/core': BROWSER_SAFE } },
  { name: 'a shared actions package with platform "both" is bundled and passes when browser-safe', expect: 0, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/actions', role: 'actions', platform: 'both' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/actions': BROWSER_SAFE } },
  { name: 'a manifest package that is not in packages/ is a setup error', expect: 'setup', packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/missing', role: 'library' }] },
    sources: { '@demo/ng': BROWSER_SAFE } },
  { name: 'a package that is not built is a setup error', expect: 'setup', packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }] },
    sources: { '@demo/ng': BROWSER_SAFE }, unbuilt: ['@demo/ng'] },
  { name: 'an app with no packages/ folder is a setup error, not a crash', expect: 'setup', packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }] }, sources: {} },
  { name: 'a client package with an `exports` field is a setup error (entry would differ from the host)', expect: 'setup',
    packages: { client: [{ name: '@demo/ng', ...BOOTSTRAP }] },
    sources: { '@demo/ng': BROWSER_SAFE }, packageFields: { '@demo/ng': { exports: { '.': './dist/index.js' } } } },
];

function writeFixture(root, fixture) {
  writeFileSync(join(root, 'mj-app.json'), JSON.stringify({ ...FIXTURE_MANIFEST, packages: fixture.packages }, null, 2));
  for (const [name, source] of Object.entries(fixture.sources)) {
    const dir = join(root, 'packages', name.split('/')[1]);
    mkdirSync(join(dir, 'dist'), { recursive: true });
    const fields = fixture.packageFields?.[name] ?? {};
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, type: 'module', main: 'dist/index.js', ...fields }));
    if (fixture.unbuilt?.includes(name)) {
      continue;
    }
    writeFileSync(join(dir, 'dist', 'index.js'), source);
    for (const [file, content] of Object.entries(fixture.extra?.[name] ?? {})) {
      writeFileSync(join(dir, 'dist', file), content);
    }
  }
}

/** The verdict `CheckRepo` gives a fixture: `{ verdict, messages }` where `verdict` is the failing package count or `'setup'`. */
async function verdictFor(root) {
  try {
    const failures = await CheckRepo(root);
    const messages = failures
      .flatMap((f) => [f.reason, ...f.problems.map((p) => p.text)].filter(Boolean))
      .join('\n');
    return { verdict: failures.length, messages };
  } catch (error) {
    if (error instanceof SetupError) {
      return { verdict: 'setup', messages: error.message };
    }
    throw error;
  }
}

/**
 * Runs this script as a CLI, the way CI and people do, and returns its exit code and output. Runs it
 * through a symlink to its folder, because macOS `/tmp` and some worktrees are symlinks, and a
 * run-directly check that compares unresolved paths exits 0 there without checking anything.
 */
function runCli(linkDir, args) {
  const result = spawnSync(process.execPath, [join(linkDir, basename(fileURLToPath(import.meta.url))), ...args], { encoding: 'utf8' });
  return { status: result.status, output: `${result.stdout}${result.stderr}` };
}

const CLI_TESTS = [
  { name: 'run through a symlink, the CLI checks the app and exits 0', args: (app) => [app], expect: 0, mustPrint: 'bundles for the browser' },
  { name: 'a shared actions package exits 1 with move-to-server guidance (not esbuild errors)',
    args: (_app, badSharedApp) => [badSharedApp], expect: 1, mustPrint: 'move it to `packages.server`', mustNotPrint: 'esbuild error(s)' },
  { name: 'an unknown flag is a setup error (exit 2), not a path', args: () => ['--selftest'], expect: 2, mustPrint: 'Unknown argument' },
  { name: 'a repo root that does not exist is a setup error (exit 2)', args: (app) => [join(app, 'nope')], expect: 2, mustPrint: 'does not exist' },
];

async function selfTest() {
  let failed = 0;
  for (const fixture of FIXTURES) {
    const root = mkdtempSync(join(tmpdir(), 'client-bundle-'));
    try {
      writeFixture(root, fixture);
      const { verdict, messages } = await verdictFor(root);
      const saidExpected = !fixture.mustSay || messages.includes(fixture.mustSay);
      const ok = verdict === fixture.expect && saidExpected;
      failed += ok ? 0 : 1;
      console.log(`${ok ? '✓' : '✗'} ${fixture.name} (expected ${fixture.expect}, found ${verdict})\n`);
      if (verdict === fixture.expect && !saidExpected) {
        console.log(`    expected message to include: ${fixture.mustSay}`);
        console.log(`    found: ${messages}\n`);
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  const scratch = mkdtempSync(join(tmpdir(), 'client-bundle-cli-'));
  try {
    const app = join(scratch, 'app');
    mkdirSync(app);
    writeFixture(app, FIXTURES[0]);
    const badSharedApp = join(scratch, 'bad-shared-app');
    mkdirSync(badSharedApp);
    writeFixture(badSharedApp, SHARED_ACTIONS_FIXTURE);
    const linkDir = join(scratch, 'scripts-link');
    symlinkSync(HERE, linkDir, 'dir');
    for (const test of CLI_TESTS) {
      const { status, output } = runCli(linkDir, test.args(app, badSharedApp));
      const ok = status === test.expect
        && output.includes(test.mustPrint)
        && (!test.mustNotPrint || !output.includes(test.mustNotPrint));
      failed += ok ? 0 : 1;
      console.log(`${ok ? '✓' : '✗'} CLI: ${test.name} (expected exit ${test.expect}, found ${status})`);
      if (!ok) {
        console.log(`    output: ${output.trim().split('\n').slice(-3).join(' / ')}`);
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
  const total = FIXTURES.length + CLI_TESTS.length;
  console.log(failed === 0 ? `\nSelf-test passed: ${total} cases.` : `\nSelf-test FAILED: ${failed} of ${total} cases.`);
  return failed === 0 ? 0 : 1;
}

/**
 * The run mode from the command line: `--self-test`, or a repo root (default: this repo). An unknown
 * flag or a second argument is a setup error, so a typo such as `--selftest` is never read as a path.
 */
function parseArgs(args) {
  if (args.length > 1) {
    throw new SetupError(`Unknown argument: ${args.slice(1).join(' ')}. Usage: check-client-bundle.mjs [--self-test | repo-root]`);
  }
  const [arg] = args;
  if (arg === '--self-test') {
    return { selfTest: true };
  }
  if (arg?.startsWith('-')) {
    throw new SetupError(`Unknown argument: ${arg}. Usage: check-client-bundle.mjs [--self-test | repo-root]`);
  }
  const root = resolve(arg ?? REPO_ROOT);
  if (!existsSync(join(root, 'mj-app.json'))) {
    throw new SetupError(`${join(root, 'mj-app.json')} does not exist: pass the root of an Open App repo.`);
  }
  return { selfTest: false, root };
}

/**
 * True only when this file was run directly, not imported. Both sides go through realpathSync, so a
 * script reached through a symlink (macOS `/tmp` is one) still runs. Same helper as
 * check-dependency-model.mjs. An `argv[1]` that cannot be resolved does not name this file.
 */
function isDirectlyExecuted() {
  if (process.argv[1] === undefined) {
    return false;
  }
  let invokedPath;
  try {
    invokedPath = realpathSync(process.argv[1]);
  } catch {
    return false;
  }
  return invokedPath === realpathSync(fileURLToPath(import.meta.url));
}

if (isDirectlyExecuted()) {
  try {
    const mode = parseArgs(process.argv.slice(2));
    process.exitCode = mode.selfTest ? await selfTest() : await report(mode.root);
  } catch (error) {
    if (!(error instanceof SetupError)) {
      throw error;
    }
    console.error(`✗ ${error.message}`);
    process.exitCode = 2;
  }
}
