// DSH API contract check.
//
// The offline check (`test/offline-check.mjs`) proves this plugin's own logic
// with stubs. It cannot notice that DSH itself changed. This script closes that
// gap: it installs a real `@deepseek-ai/dsh` release and asserts that every
// surface the plugin touches still exists with the shape the plugin assumes.
//
// Usage:
//   node test/dsh-contract.mjs                     # latest release on npm
//   node test/dsh-contract.mjs 0.3.0-rc.2          # one exact version
//   node test/dsh-contract.mjs 0.2.2-rc.5 0.3.0-rc.2
//   node test/dsh-contract.mjs --json              # machine-readable report
//
// Exit code 0 = every checked version satisfies the contract.
// Exit code 1 = at least one check failed; the report names the surface.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const pkgRoot = dirname(here)
const pluginManifest = JSON.parse(readFileSync(join(pkgRoot, 'package.json'), 'utf8'))

const asJson = process.argv.includes('--json')
const requested = process.argv.slice(2).filter((arg) => !arg.startsWith('--'))

/**
 * Every DSH surface the plugin reads or registers, with the package that owns
 * it and a predicate over that package's built client bundle.
 *
 * A `needle` is a literal string that must appear in the bundle. Keep each one
 * narrow enough to catch a rename, wide enough to survive minification — the
 * bundles are built with esbuild, which preserves property names and string
 * literals but renames locals.
 */
const CONTRACT = [
  {
    surface: 'workspaces.list and path-based restore',
    package: 'dsh-api-workspace-controller',
    file: 'lib/client.js',
    needles: ['this.list=model', 'getSnapshot()', 'subscribe(listener)', 'async create(input)']
  },
  {
    surface: 'WorkspaceSnapshot shape',
    package: 'dsh-api-workspace-controller',
    file: 'lib/client.js',
    needles: ['archivedSessionIds', 'pinnedSessionIds', 'items']
  },
  {
    surface: 'workspace context-menu target',
    package: 'dsh-client-ui-workspace',
    file: 'lib/client.js',
    needles: ['kind:`workspace`', 'workspaceMenuTarget']
  },
  {
    surface: 'sidebar owner, list selectors and folder picker',
    package: 'dsh-client-ui-workspace',
    file: 'lib/client.js',
    needles: ['sidebar.workspaces', 'sidebar.workspaces.session.row.action', 'useWorkspaces', 'useSessions', 'createWorkspace']
  },
  {
    surface: 'contextMenus service',
    package: 'dsh-client-ui-context-menu',
    file: 'lib/client.js',
    needles: ['provide(`contextMenus`', 'contextMenus']
  },
  {
    surface: 'sidebar.footer.action slot',
    package: 'dsh-client-ui-sidebar',
    file: 'lib/client.js',
    needles: ['sidebar.footer.action']
  },
  {
    surface: 'settings.section + icon slots',
    package: 'dsh-client-ui-settings-general',
    file: 'lib/client.js',
    needles: ['settings.section.icon', 'settings.section']
  },
  {
    surface: 'main panel slot + layout service',
    package: 'dsh-client-ui-layout',
    file: 'lib/client.js',
    needles: ['selectPanel', 'panelInfo']
  },
  {
    surface: 'sidebar entry lookup, renderer and late installation refresh',
    package: 'dsh-client-ui-renderer',
    file: 'lib/client.js',
    needles: ['entries(', '.component', 'provideRoot(']
  },
  {
    surface: 'sessions.list observable',
    package: 'dsh-api-session-controller',
    file: 'lib/client.js',
    needles: ['ids:', 'byId:', 'subscribe']
  }
]

function run(command, args, options = {}) {
  return execFileSync(command, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options
  })
}

/**
 * Run npm without depending on a shell or on a platform-specific shim.
 *
 * `execFileSync('npm', …)` raises ENOENT on Windows (the binary is `npm.cmd`)
 * and EINVAL for a `.cmd` path, because Node refuses to spawn batch files
 * without a shell. Invoking npm's own CLI entry with the current Node binary
 * sidesteps both: no shell, no `.cmd`, one code path everywhere.
 */
const NPM_CLI = (() => {
  const candidate = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js')
  return existsSync(candidate) ? candidate : null
})()

function npm(args, options = {}) {
  if (NPM_CLI !== null) return run(process.execPath, [NPM_CLI, ...args], options)
  // Fallback for installs where npm is not beside the Node binary: a shell can
  // resolve the shim itself.
  return run(process.platform === 'win32' ? 'npm.cmd' : 'npm', args, { shell: true, ...options })
}

function latestDshVersion() {
  const raw = npm(['view', '@deepseek-ai/dsh', 'version', '--json'])
  return JSON.parse(raw.trim())
}

function readBundle(root, packageName, file) {
  const path = join(root, 'node_modules', '@deepseek-ai', packageName, file)
  if (!existsSync(path)) return { path, text: null }
  return { path, text: readFileSync(path, 'utf8') }
}

function checkVersion(version) {
  const work = mkdtempSync(join(tmpdir(), 'dsh-contract-'))
  const failures = []
  const results = []

  try {
    npm(['init', '-y'], { cwd: work })
    // --ignore-scripts: the contract only reads built bundles, so no native
    // build is needed and the install stays fast and side-effect free.
    npm(['install', `@deepseek-ai/dsh@${version}`, '--ignore-scripts', '--no-fund', '--no-audit'], {
      cwd: work,
      stdio: ['ignore', 'pipe', 'pipe']
    })

    for (const entry of CONTRACT) {
      const { path, text } = readBundle(work, entry.package, entry.file)
      if (text === null) {
        failures.push({
          version,
          surface: entry.surface,
          package: entry.package,
          reason: `bundle not found: ${path}`
        })
        results.push({ surface: entry.surface, ok: false, missing: ['<bundle>'] })
        continue
      }
      const missing = entry.needles.filter((needle) => !text.includes(needle))
      results.push({ surface: entry.surface, ok: missing.length === 0, missing })
      if (missing.length > 0) {
        failures.push({
          version,
          surface: entry.surface,
          package: entry.package,
          reason: `missing: ${missing.join(', ')}`
        })
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true })
  }

  return { version, results, failures }
}

function main() {
  const versions = requested.length > 0 ? requested : [latestDshVersion()]
  const declared = pluginManifest.engines?.dsh ?? '(none)'

  const reports = versions.map((version) => {
    try {
      return checkVersion(version)
    } catch (error) {
      return {
        version,
        results: [],
        failures: [{ version, surface: '<install>', package: '-', reason: String(error.message ?? error) }]
      }
    }
  })

  const allFailures = reports.flatMap((report) => report.failures)

  if (asJson) {
    process.stdout.write(`${JSON.stringify({ declared, reports, failures: allFailures }, null, 2)}\n`)
  } else {
    process.stdout.write(`declared engines.dsh: ${declared}\n`)
    for (const report of reports) {
      process.stdout.write(`\nDSH ${report.version}\n`)
      for (const result of report.results) {
        const mark = result.ok ? 'ok  ' : 'FAIL'
        const detail = result.ok ? '' : `  (missing: ${result.missing.join(', ')})`
        process.stdout.write(`  ${mark} ${result.surface}${detail}\n`)
      }
      if (report.results.length === 0) process.stdout.write('  no checks ran\n')
    }
    if (allFailures.length === 0) {
      process.stdout.write('\ncontract satisfied\n')
    } else {
      process.stdout.write(`\n${allFailures.length} contract failure(s):\n`)
      for (const failure of allFailures) {
        process.stdout.write(`  - ${failure.version} / ${failure.surface}: ${failure.reason}\n`)
      }
    }
  }

  process.exit(allFailures.length === 0 ? 0 : 1)
}

main()
