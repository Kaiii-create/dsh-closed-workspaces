# Maintenance

What this plugin depends on, what breaks when DSH changes, and what to do about
it. Written so the next person (or a future you) can act without re-deriving the
whole design.

## The short version

| When | Who | How long |
|---|---|---|
| DSH publishes a release | **GitHub Actions tells you** (daily contract check) | — |
| The contract check fails | **you** — adapt one API or narrow `engines.dsh` | 10–60 min |
| DSH publishes a major (0.4, 0.5, …) | **you** — widen `engines.dsh`, publish | ~10 min |
| A user reports a bug | **you** | varies |
| Everything else | **nobody** | 0 |

Nothing is scheduled to break. The plugin has no dependencies, no build step and
no install scripts, so it cannot rot the way a toolchain does.

## Publishing a release

Trusted Publishing is configured, so no token is involved:

```sh
npm version patch        # or minor / major — bumps, commits, tags
git push --follow-tags   # release.yml publishes it
```

The workflow refuses to publish when the tag and `package.json` disagree, and it
runs the offline checks first.

> One-time setup, if it is ever lost: on npmjs.com, package → Settings →
> Trusted Publisher → GitHub Actions, repository
> `Kaiii-create/dsh-closed-workspaces`, workflow `release.yml`.

## When DSH changes an API

`test/dsh-contract.mjs` installs a real DSH release and asserts every surface
the plugin touches. The daily `dsh-compatibility` workflow runs it against the
latest DSH; a red run names the exact surface that moved.

Run it yourself for any version:

```sh
node test/dsh-contract.mjs              # latest on npm
node test/dsh-contract.mjs 0.3.0-rc.2   # one exact version
```

### What the plugin depends on

| Surface | Owner package | Used for |
|---|---|---|
| `workspaces.list` `getSnapshot` / `subscribe` | `dsh-api-workspace-controller` | reading Workspace rows and hiding closed ones |
| `WorkspaceSnapshot` `items` / `archivedSessionIds` / `pinnedSessionIds` | `dsh-api-workspace-controller` | the shape handed back to the sidebar |
| `kind: 'workspace'` context-menu target | `dsh-client-ui-workspace` | the right-click "Close workspace" action |
| `contextMenus` service | `dsh-client-ui-context-menu` | registering that action and its toast |
| `sidebar.footer.action` slot | `dsh-client-ui-sidebar` | the "Closed workspaces" entry at the sidebar foot |
| `settings.section` + `settings.section.icon` | `dsh-client-ui-settings-general` | the Settings page and its rail glyph |
| `main` slot + `layout.selectPanel` / `panelInfo` | `dsh-client-ui-layout` | the closed-workspaces page |
| `sessions.list` `getSnapshot` / `subscribe` | `dsh-api-session-controller` | removing closed Workspaces' Sessions so they never surface as "Ungrouped" |

### If a surface is gone

1. Open the failing package's `README.md` and `src/` in the installed DSH
   (`<dsh install>/node_modules/@deepseek-ai/<package>/`).
2. Find the replacement. Client APIs are documented per package; the slots a
   package declares are listed in its README.
3. Adapt `client.js` — the registration block is in `apply()`, the snapshot
   wrappers are `installModel()` and `installSessionsModel()`.
4. Update the matching entry in `test/dsh-contract.mjs` so the checker follows.
5. `node test/offline-check.mjs && node test/dsh-contract.mjs <new version>`.
6. `npm version patch && git push --follow-tags`.

### If DSH ships a new major

`engines.dsh` is segmented by minor on purpose:

```json
">=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-0 <0.4.0-0 || >=0.4.0-0 <0.5.0-0"
```

A semver range only matches prereleases of the same `major.minor.patch` as one
of its comparators. A plain `>=0.2.2-rc.1 <0.5.0` therefore rejects prereleases
from later patch and minor versions — verified with `semver.satisfies`, not assumed.

To support a new minor line, check its first prerelease and add a matching segment. For 0.4, the contract check passed on `0.4.0-rc.1`, so the segment is now included.

1. `node test/dsh-contract.mjs <version>` — if it passes, the APIs survived.
2. Add the corresponding prerelease-aware segment to `engines.dsh`.
3. Verify the range accepts the versions you intend (`semver.satisfies`), then
   publish.

If the contract check fails on the new major, adapt the code first — do not
widen the range over a broken API.

## Why the plugin is built the way it is

Two decisions look odd without context.

**It wraps `sessions.list`, not `archivedSessionIds`.** Hiding a closed
Workspace's Sessions by inventing `archivedSessionIds` entries is simpler, and
it is what the first version did. It broke
`@michengai/dsh-archive-manager`: that plugin groups every id in
`archivedSessionIds` by looking its owner up in `items`, so an id whose Workspace
was hidden found no owner and landed in its own "Ungrouped" bucket, with an
Unarchive button that could not work because the Host had never archived it.
`archivedSessionIds` is durable Host state; other plugins read it as fact. The
Sessions are removed from `sessions.list` instead, which is what
`groupByWorkspace()` reads when it derives the stray set.

**`getSnapshot()` is memoized on `{raw identity, our version}`.** React runs
`useSyncExternalStore` on it, so returning a fresh object every call re-renders
forever. Both wrappers return the raw snapshot unchanged when nothing is closed.

## Checking a release by hand

Before widening `engines.dsh` for a new DSH line, the contract check is not
enough on its own — it proves the APIs exist, not that the UI looks right.

```sh
mkdir /tmp/dsh-check && cd /tmp/dsh-check
npm init -y
npm install @deepseek-ai/dsh@<version> @deepseek-ai/dsh-web-app@<version>
DSH_HOME=/tmp/dsh-check/home node node_modules/@deepseek-ai/dsh/lib/bin.js \
  plugin --profile test add <path-to-this-repo>
DSH_HOME=/tmp/dsh-check/home node node_modules/@deepseek-ai/dsh/lib/bin.js \
  --profile test --port 59100 --no-open
```

Then open the printed `?token=` URL and check: the right-click menu offers
"Close workspace", the row leaves the sidebar, its Sessions do not appear under
"Ungrouped", and the footer entry restores it. `dsh web` is the default
subcommand in 0.2.x — do not pass `web` as an argument there.

## Known limitations

These are deliberate, not bugs to fix:

- **The closed list is per browser origin.** It lives in `localStorage` under
  `dsh-closed-workspaces.v1`. Another browser sees the Workspaces as open; no
  session data is affected.
- **Not compatible with `dsh-workspace-hide`.** Both wrap the same
  `workspaces.list` snapshot and would filter it twice.
- **Closing is display-only.** Sessions are not archived on the Host, so the
  Archive page and other clients keep showing them as open. That is the
  trade-off that makes close/restore instant and always reversible.
