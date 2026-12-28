#!/usr/bin/env node
// ==============================================================================
// Client bundle guard: every package the host Explorer will bundle must bundle for a browser.
//
// `mj app install` puts every `client` package, and every `shared` package that may run in a
// browser, into the host's `dynamicPackages.client` — and still pins EVERY `shared` package in the
// host Explorer's `package.json`, even those with `"role": "actions"` or `"platform": "node"`.
// Explorer's prebuild (`mj codegen manifest`) scans pinned packages for `@RegisterClass` and emits
// static imports for them, and its esbuild build bundles each of them for the browser. One Node
// built-in anywhere in that graph (`node:crypto`, `fs`, or a server package such as
// `@memberjunction/ai-prompts` that reaches them) fails the WHOLE host build with
// `Could not resolve "..."`. That is how 7.0.0 shipped: `tasks-github-core` sat under `shared`,
// and aidp-next's Explorer build failed with 36 errors.
//
// The check reads mj-app.json with MemberJunction's own manifest loader and checks tier routing
// with MJ's own `PackageRunsOnTier`:
//   1. Any `shared` entry that `PackageRunsOnTier(pkg, 'client')` keeps out of the client tier
//      (such as `"role": "actions"` or `"platform": "node"`) fails immediately ("move it to
//      `packages.server`"), because `mj app install` still pins it in Explorer's `package.json`.
//   2. Every `client` and remaining `shared` entry's built `main` is bundled with esbuild for the
//      browser, as Explorer does, and fails on any error. It bundles rather than greps for `node:`
//      imports because the danger is usually transitive: of the 35 errors in core 7.0.0's own
//      browser bundle, 6 come from core's files and 29 from its dependencies, which a grep of this
//      repo cannot see.
//
// Fix a failure by moving the package to `packages.server` (a Node-only library), or by moving
// the Node-only code out of a package the browser needs. Do not mark a Node-only package
// `"platform": "node"` under `shared`: MJ 6.3 still pins `shared` packages in the client
// workspace's package.json, whatever their platform.
//
// @angular/* and rxjs stay external: the host provides them and they are browser code by design.
// Everything else, MemberJunction included, is bundled, as in the host. The options (externals and
// loaders) match the browser-bundle test aidp-next runs on its own Explorer, so a pass here predicts
// a pass there.
//
// Run after `pnpm run build:packages` (it reads each package's dist).
// Usage:  node .github/scripts/check-client-bundle.mjs [repo-root]
//         node .github/scripts/check-client-bundle.mjs --self-test
// Exit:   0 = every client-tier package bundles, 1 = at least one does not,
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
 * Loads `mj-app.json` and splits `client`/`shared` entries into:
 * - `clientTier`: package names that `PackageRunsOnTier(pkg, 'client')` routes to the client tier
 * - `nonClientShared`: `shared` entries that `PackageRunsOnTier(pkg, 'client')` keeps out of the
 *   client tier (still pinned in Explorer's package.json by `mj app install`, so disallowed here).
 */
async function loadManifestPackageTiers(root) {
  const engine = await loadOpenAppEngine();
  const loaded = engine.LoadManifestFromFile(join(root, 'mj-app.json'));
  if (!loaded.Success) {
    throw new SetupError(`mj-app.json is not a valid Open App manifest:\n  ${loaded.Errors.join('\n  ')}`);
  }
  const { client = [], shared = [] } = loaded.Manifest.packages ?? {};
  const clientTier = [...client, ...shared].filter((pkg) => engine.PackageRunsOnTier(pkg, 'client')).map((pkg) => pkg.name);
  const nonClientShared = shared.filter((pkg) => !engine.PackageRunsOnTier(pkg, 'client'));
  return { clientTier, nonClientShared };
}

/**
 * The manifest's packages that `PackageRunsOnTier` routes to the client tier (`client` and
 * browser-capable `shared` entries).
 */
export async function ListClientTierPackages(root) {
  const { clientTier } = await loadManifestPackageTiers(root);
  return clientTier;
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

/** Checks every client-tier and `shared` package of the app at `root`; returns `{ name, problems, reason? }[]` for failures. */
export async function CheckRepo(root) {
  const { clientTier, nonClientShared } = await loadManifestPackageTiers(root);
  const workspace = findWorkspacePackages(root);
  const failures = [];
  for (const pkg of nonClientShared) {
    const detail = pkg.platform ? `"platform": "${pkg.platform}"` : `"role": "${pkg.role}"`;
    const reason = `listed under \`packages.shared\` with ${detail}, which MJ keeps out of the client tier, but \`mj app install\` still pins every \`shared\` package in Explorer's package.json; move it to \`packages.server\`.`;
    console.log(`✗ ${pkg.name} (mj-app.json)`);
    failures.push({ name: pkg.name, reason, problems: [] });
  }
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
  return failures;
}

async function report(root) {
  const failures = await CheckRepo(root);
  for (const { name, reason, problems } of failures) {
    if (reason) {
      console.log(`\n✗ ${name}: ${reason}`);
      continue;
    }
    const unresolved = [...new Set(problems.map((p) => /Could not resolve "([^"]+)"/.exec(p.text)?.[1] ?? p.text))];
    console.log(`\n✗ ${name}: ${problems.length} esbuild error(s) bundling for the browser. Unresolved: ${unresolved.sort().join(', ')}`);
    for (const p of problems.slice(0, 5)) {
      console.log(`    ${p.at}: ${p.text}`);
    }
  }
  if (failures.length > 0) {
    console.log('\nThe host Explorer bundles these packages, so its build would fail. A Node-only package belongs in '
      + '`packages.server` of mj-app.json (see "Manifest tiers" in CLAUDE.md).');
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
  { name: 'a shared actions package fails (must move to packages.server)', expect: 1, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/actions', role: 'actions' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/actions': NODE_ONLY } },
  { name: 'a shared library with platform: node fails (must move to packages.server)', expect: 1, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/core', role: 'library', platform: 'node' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/core': NODE_ONLY } },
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

/** The verdict `CheckRepo` gives a fixture: the number of failing packages, or 'setup' for a SetupError. */
async function verdictFor(root) {
  try {
    return (await CheckRepo(root)).length;
  } catch (error) {
    if (error instanceof SetupError) {
      return 'setup';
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
  { name: 'an unknown flag is a setup error (exit 2), not a path', args: () => ['--selftest'], expect: 2, mustPrint: 'Unknown argument' },
  { name: 'a repo root that does not exist is a setup error (exit 2)', args: (app) => [join(app, 'nope')], expect: 2, mustPrint: 'does not exist' },
];

async function selfTest() {
  let failed = 0;
  for (const fixture of FIXTURES) {
    const root = mkdtempSync(join(tmpdir(), 'client-bundle-'));
    try {
      writeFixture(root, fixture);
      const found = await verdictFor(root);
      const ok = found === fixture.expect;
      failed += ok ? 0 : 1;
      console.log(`${ok ? '✓' : '✗'} ${fixture.name} (expected ${fixture.expect}, found ${found})\n`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  const scratch = mkdtempSync(join(tmpdir(), 'client-bundle-cli-'));
  try {
    const app = join(scratch, 'app');
    mkdirSync(app);
    writeFixture(app, FIXTURES[0]);
    const linkDir = join(scratch, 'scripts-link');
    symlinkSync(HERE, linkDir, 'dir');
    for (const test of CLI_TESTS) {
      const { status, output } = runCli(linkDir, test.args(app));
      const ok = status === test.expect && output.includes(test.mustPrint);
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
