#!/usr/bin/env node
// ==============================================================================
// Client bundle guard: every package the host Explorer will bundle must bundle for a browser.
//
// `mj app install` puts every `client` package, and every `shared` package that may run in a
// browser, into the host's `dynamicPackages.client`. Explorer's prebuild then writes one static
// import per enabled entry (`mj codegen manifest --open-app-client-bootstrap`), and its esbuild
// build bundles each of them for the browser. One Node built-in anywhere in that graph
// (`node:crypto`, `fs`, or a server package such as `@memberjunction/ai-prompts` that reaches them)
// fails the WHOLE host build with `Could not resolve "..."`. That is how 7.0.0 shipped:
// `tasks-github-core` sat under `shared`, and aidp-next's Explorer build failed with 36 errors.
//
// The check reads mj-app.json with MemberJunction's own manifest loader and decides which packages
// reach the browser with MJ's own `PackageRunsOnTier`, so it routes exactly as `mj app install`
// does. Then it bundles each one's built `main` with esbuild for the browser, as Explorer does,
// and fails on any error. It bundles rather than greps for `node:` imports because the danger is
// usually transitive: of the 35 errors in core 7.0.0's own browser bundle, 6 come from core's files
// and 29 from its dependencies, which a grep of this repo cannot see.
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
//         2 = misconfiguration (invalid manifest, package not in this repo, not built).
// ==============================================================================
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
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

/** The packages in `<root>/packages/*`, by name: `{ dir, main }`. */
function findWorkspacePackages(root) {
  const packagesDir = join(root, 'packages');
  const byName = new Map();
  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    const manifestPath = join(packagesDir, entry.name, 'package.json');
    if (!entry.isDirectory() || !existsSync(manifestPath)) {
      continue;
    }
    const pkg = JSON.parse(readFileSync(manifestPath, 'utf8'));
    byName.set(pkg.name, { dir: join(packagesDir, entry.name), main: pkg.main ?? 'index.js' });
  }
  return byName;
}

/**
 * The manifest's packages that the host bundles for the browser: `client` and `shared`, filtered by
 * MJ's tier rule (a `shared` entry with `"platform": "node"`, or role `actions`, is left out).
 */
export async function ListClientTierPackages(root) {
  const engine = await loadOpenAppEngine();
  const loaded = engine.LoadManifestFromFile(join(root, 'mj-app.json'));
  if (!loaded.Success) {
    throw new SetupError(`mj-app.json is not a valid Open App manifest:\n  ${loaded.Errors.join('\n  ')}`);
  }
  const { client = [], shared = [] } = loaded.Manifest.packages ?? {};
  return [...client, ...shared].filter((pkg) => engine.PackageRunsOnTier(pkg, 'client')).map((pkg) => pkg.name);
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

/** Checks every client-tier package of the app at `root`; returns `{ name, problems }[]` for failures. */
export async function CheckRepo(root) {
  const workspace = findWorkspacePackages(root);
  const failures = [];
  for (const name of await ListClientTierPackages(root)) {
    const pkg = workspace.get(name);
    if (!pkg) {
      throw new SetupError(`${name} is in mj-app.json but not in packages/: fix the manifest entry.`);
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
  for (const { name, problems } of failures) {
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
  { name: 'a shared actions package defaults to node and is not bundled', expect: 0, packages: {
    client: [{ name: '@demo/ng', ...BOOTSTRAP }], shared: [{ name: '@demo/actions', role: 'actions' }] },
    sources: { '@demo/ng': BROWSER_SAFE, '@demo/actions': NODE_ONLY } },
];

function writeFixture(root, fixture) {
  const base = JSON.parse(readFileSync(join(REPO_ROOT, 'mj-app.json'), 'utf8'));
  writeFileSync(join(root, 'mj-app.json'), JSON.stringify({ ...base, packages: fixture.packages }, null, 2));
  for (const [name, source] of Object.entries(fixture.sources)) {
    const dir = join(root, 'packages', name.split('/')[1]);
    mkdirSync(join(dir, 'dist'), { recursive: true });
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name, type: 'module', main: 'dist/index.js' }));
    writeFileSync(join(dir, 'dist', 'index.js'), source);
    for (const [file, content] of Object.entries(fixture.extra?.[name] ?? {})) {
      writeFileSync(join(dir, 'dist', file), content);
    }
  }
}

async function selfTest() {
  let failed = 0;
  for (const fixture of FIXTURES) {
    const root = mkdtempSync(join(tmpdir(), 'client-bundle-'));
    try {
      writeFixture(root, fixture);
      const found = (await CheckRepo(root)).length;
      const ok = found === fixture.expect;
      failed += ok ? 0 : 1;
      console.log(`${ok ? '✓' : '✗'} ${fixture.name} (expected ${fixture.expect}, found ${found})\n`);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }
  console.log(failed === 0 ? `Self-test passed: ${FIXTURES.length} fixtures.` : `Self-test FAILED: ${failed} fixture(s).`);
  return failed === 0 ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const arg = process.argv[2];
  try {
    process.exitCode = arg === '--self-test' ? await selfTest() : await report(resolve(arg ?? REPO_ROOT));
  } catch (error) {
    if (!(error instanceof SetupError)) {
      throw error;
    }
    console.error(`✗ ${error.message}`);
    process.exitCode = 2;
  }
}
