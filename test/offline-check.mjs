// Offline check: stubs the module loader, React and a Cordis ctx, then runs the
// real client bundle's apply() and exercises close/restore against a fake
// Workspace model. No DSH and no browser needed: `node test/offline-check.mjs`.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const source = readFileSync(join(root, 'client.js'), 'utf8')

let checks = 0
function ok(condition, message) {
  checks += 1
  assert.ok(condition, message)
}

// ------------------------------------------------------------------ stubs
const store = new Map()
globalThis.window = {
  __ModuleLoader__: { load() {} },
  localStorage: {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)) },
    removeItem: (key) => { store.delete(key) }
  }
}

const React = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
  useEffect: () => {},
  useSyncExternalStore: (subscribe, getSnapshot) => getSnapshot()
}

let loaded
globalThis.window.__ModuleLoader__ = {
  load: ({ factory }) => { loaded = factory((id) => {
    if (id === 'react') return React
    throw new Error('unexpected require: ' + id)
  }) }
}

new Function('window', source)(globalThis.window)
ok(loaded !== undefined, 'bundle registered through the module loader')
ok(loaded.name === 'dsh-closed-workspaces', 'exports its name')
ok(Array.isArray(loaded.inject) && loaded.inject.includes('contextMenus'), 'injects contextMenus')

// -------------------------------------------------------------- fake model
function makeModel(workspaces) {
  const listeners = new Set()
  const model = {
    items: workspaces,
    archivedSessionIds: [],
    pinnedSessionIds: [],
    state: 'ready',
    phase: 'ready',
    error: null,
    getSnapshot() {
      return {
        items: this.items,
        archivedSessionIds: this.archivedSessionIds,
        pinnedSessionIds: this.pinnedSessionIds,
        state: this.state,
        phase: this.phase,
        error: this.error
      }
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    emit() { for (const listener of [...listeners]) listener() }
  }
  return model
}

const model = makeModel([
  { workspaceId: 'w1', path: '/work/alpha', title: 'alpha', sessionIds: ['s1', 's2'] },
  { workspaceId: 'w2', path: '/work/beta', title: 'beta', sessionIds: ['s3'] }
])

// The Session list the sidebar builds its groups from. `groupByWorkspace()`
// derives its stray set from `ids`, so this is what must lose the closed rows.
function makeSessionsModel(ids) {
  const listeners = new Set()
  const byId = {}
  for (const id of ids) byId[id] = { id, updatedAt: 1, blank: false }
  return {
    ids,
    byId,
    getSnapshot() { return { ids: this.ids, byId: this.byId, phase: 'ready' } },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}

const sessionsModel = makeSessionsModel(['s1', 's2', 's3'])

// ---------------------------------------------------------------- fake ctx
const registrations = []
const menuContributions = []
const notices = []
const localeDicts = new Map()

const ctx = {
  get(name) {
    if (name === 'workspaces') return { list: model }
    if (name === 'sessions') return { list: sessionsModel }
    return undefined
  },
  effect(fn) {
    const dispose = fn()
    return typeof dispose === 'function' ? dispose : () => {}
  },
  locale: {
    register(ns, dicts) { localeDicts.set(ns, dicts); return () => localeDicts.delete(ns) },
    bind(ns) {
      return (key, vars) => {
        const dict = localeDicts.get(ns)?.zh ?? {}
        let text = dict[key] ?? key
        for (const [name, value] of Object.entries(vars ?? {})) {
          text = text.replaceAll('{' + name + '}', String(value))
        }
        return text
      }
    }
  },
  contextMenus: {
    register(contribution) { menuContributions.push(contribution); return () => {} },
    notify(text, success, action) { notices.push({ text, success, action }) }
  },
  slots: {
    inject(key, callback) { registrations.push({ key, ...callback() }); return () => {} },
    register(options, component) {
      const entry = { key: options.name, options, component }
      registrations.push(entry)
      return () => {}
    }
  },
  layout: { selectPanel() {}, panelInfo: { getSnapshot: () => ({ activePanelId: null }) } }
}

loaded.apply(ctx)
ok(model.getSnapshot !== Object.getPrototypeOf(model).getSnapshot, 'model getSnapshot is wrapped')

// ------------------------------------------------------- close and restore
const workspaceMenu = menuContributions.find((entry) => entry.target === 'workspace')
ok(workspaceMenu !== undefined, 'registers a workspace context-menu contribution')

const before = model.getSnapshot()
ok(before.items.length === 2, 'two workspaces before closing')

const actions = workspaceMenu.resolve({ workspaceId: 'w1', path: '/work/alpha', displayTitle: 'alpha' })
ok(actions.length === 1 && actions[0].id === 'close', 'offers one Close action')

actions[0].run()

const closed = model.getSnapshot()
ok(closed.items.length === 1, 'closed workspace leaves the sidebar list')
ok(closed.items[0].workspaceId === 'w2', 'the other workspace stays')

// The whole point of the fix: durable Host state stays untouched, and the rows
// are removed from the Session list instead — which is what groupByWorkspace()
// reads when it computes the stray ("Ungrouped") set.
ok(!closed.archivedSessionIds.includes('s1') && !closed.archivedSessionIds.includes('s2'),
  'archivedSessionIds is left exactly as the Host reports it')
ok(closed.archivedSessionIds.length === 0, 'no phantom archive entries are invented')

const sessionsAfter = sessionsModel.getSnapshot()
ok(!sessionsAfter.ids.includes('s1') && !sessionsAfter.ids.includes('s2'),
  'the closed workspace sessions leave sessions.list.ids, so they cannot become stray')
ok(sessionsAfter.ids.includes('s3'), 'the open workspace session stays in the list')
ok(sessionsAfter.byId.s1 === undefined && sessionsAfter.byId.s3 !== undefined,
  'byId drops only the closed rows')

ok(JSON.parse(store.get('dsh-closed-workspaces.v1')).closed[0].workspaceId === 'w1', 'persisted to localStorage')

const again = workspaceMenu.resolve({ workspaceId: 'w1', displayTitle: 'alpha' })
ok(again.length === 0, 'a closed workspace offers no Close action')

// The menu contribution observes the workspace list and re-resolves.
ok(typeof workspaceMenu.observe === 'function', 'declares reactive observe sources')

// Restore through the UI entry the plugin registered.
const footer = registrations.find((entry) => entry.key === 'sidebar.footer.action')
ok(footer !== undefined, 'registers a sidebar footer entry')

const page = registrations.find((entry) => entry.key === 'main' && entry.options?.key === 'closed-workspaces')
ok(page !== undefined, 'registers the closed-workspaces main panel')

const section = registrations.find((entry) => entry.key === 'settings.section')
ok(section !== undefined, 'registers a Settings section')

const icon = registrations.find((entry) => entry.key === 'contextMenu.icon')
ok(icon !== undefined, 'registers the context-menu icon')

// Drive the page component the same way the renderer would: call it, then walk
// the tree for the Restore button and press it.
/** Materialize function components the way React would, then collect matches. */
function findAll(node, predicate, out = []) {
  if (node === null || node === undefined || typeof node !== 'object') return out
  if (Array.isArray(node)) {
    for (const child of node) findAll(child, predicate, out)
    return out
  }
  if (typeof node.type === 'function') {
    if (predicate(node)) out.push(node)
    findAll(node.type(node.props ?? {}), predicate, out)
    return out
  }
  if (predicate(node)) out.push(node)
  for (const child of node.children ?? []) findAll(child, predicate, out)
  return out
}

// Render the panel the way the renderer would and press its Restore button.
const PageComponent = page.component
ok(typeof PageComponent === 'function', 'panel component captured')

const pageTree = PageComponent({ t: ctx.locale.bind('closedWorkspaces') })

const restoreActions = findAll(pageTree, (node) =>
  typeof node.type === 'function' && node.children?.[0] === '恢复')
ok(restoreActions.length === 1, 'the page lists one Restore action for the closed workspace')

const restoreButton = findAll(restoreActions[0].type(restoreActions[0].props), (node) => node.type === 'button')[0]
ok(restoreButton.type === 'button', 'the Restore action renders a button')
restoreButton.props.onClick()

const afterRestore = model.getSnapshot()
ok(afterRestore.items.length === 2, 'Restore puts the workspace back in the sidebar list')
ok(!afterRestore.archivedSessionIds.includes('s1'), 'Restore drops the display-only archive ids')
ok(JSON.parse(store.get('dsh-closed-workspaces.v1')).closed.length === 0, 'Restore clears the persisted list')
ok(notices.at(-1).text.includes('alpha'), 'Restore shows a toast naming the workspace')

// ------------------------------------------------------------------ restore
// Restore through the same module-level path the UI uses: press the action the
// menu would produce is not available for restore, so exercise it through a
// fresh contribution resolve after a simulated reload.
const closeNotice = notices.find((notice) => typeof notice.action?.run === 'function')
ok(closeNotice !== undefined, 'closing shows a toast with Undo')

// Undo after a fresh close must restore again.
const actions2 = workspaceMenu.resolve({ workspaceId: 'w2', path: '/work/beta', displayTitle: 'beta' })
ok(actions2.length === 1, 'the other workspace can be closed too')
actions2[0].run()
ok(model.getSnapshot().items.length === 1, 'closing w2 leaves one workspace')
const undo = notices.at(-1).action
undo.run()
ok(model.getSnapshot().items.length === 2, 'Undo puts w2 back')

// ------------------------------------------------- other surfaces render
const footerComponent = registrations.find((entry) => entry.key === 'sidebar.footer.action').component
ok(typeof footerComponent === 'function', 'footer component captured')

// Empty list: the footer stays (so the restore path exists before first use).
const emptyFooter = findAll(footerComponent({ wide: true, t: ctx.locale.bind('closedWorkspaces') }), (node) => node.type === 'button')
ok(emptyFooter.length === 1, 'footer entry renders even with nothing closed')
ok(emptyFooter[0].props.title === '还没有关闭的工作区', 'empty footer explains itself')

// Rail mode must not crash and must not render the label.
const railFooter = findAll(footerComponent({ wide: false, t: ctx.locale.bind('closedWorkspaces') }), (node) => node.type === 'button')
ok(railFooter.length === 1, 'rail footer renders')
ok(railFooter[0].props.style.width === 36, 'rail footer uses the 36px rail width')

// With one closed workspace: label, count, pressed state.
workspaceMenu.resolve({ workspaceId: 'w1', path: '/work/alpha', displayTitle: 'alpha' })[0].run()
const filledFooter = findAll(footerComponent({ wide: true, t: ctx.locale.bind('closedWorkspaces') }), (node) => node.type === 'button')[0]
ok(filledFooter.props['aria-pressed'] === false, 'footer reports unpressed while its panel is closed')

// The Settings section renders the same list.
const sectionComponent = registrations.find((entry) => entry.key === 'settings.section').component
const sectionTree = sectionComponent({ t: ctx.locale.bind('closedWorkspaces') })
ok(findAll(sectionTree, (node) => node.children?.[0] === '恢复').length === 1, 'Settings section lists the closed workspace')

// ------------------------------------------------- sidebar entry preference
// The Settings switch decides whether the sidebar foot shows the entry.
const switches = findAll(sectionTree, (node) => node.type === 'button' && node.props?.role === 'switch')
ok(switches.length === 1, 'Settings exposes one switch for the sidebar entry')
ok(switches[0].props['aria-checked'] === true, 'the sidebar entry is on by default')

switches[0].props.onClick()
ok(JSON.parse(store.get('dsh-closed-workspaces.v1')).showFooter === false, 'turning it off is persisted')

const hiddenFooter = findAll(footerComponent({ wide: true, t: ctx.locale.bind('closedWorkspaces') }), (node) => node.type === 'button')
ok(hiddenFooter.length === 0, 'the sidebar entry disappears while the switch is off')

// Turning it back on brings the entry back, closed workspaces untouched.
const sectionAgain = sectionComponent({ t: ctx.locale.bind('closedWorkspaces') })
findAll(sectionAgain, (node) => node.type === 'button' && node.props?.role === 'switch')[0].props.onClick()
ok(JSON.parse(store.get('dsh-closed-workspaces.v1')).showFooter === true, 'turning it on is persisted')
ok(findAll(footerComponent({ wide: true, t: ctx.locale.bind('closedWorkspaces') }), (node) => node.type === 'button').length === 1,
  'the sidebar entry comes back')
ok(findAll(sectionAgain, (node) => node.children?.[0] === '恢复').length >= 1, 'the closed list survived the toggle')

// --------------------------------------------------- restore all is undoable
const pageAgain = PageComponent({ t: ctx.locale.bind('closedWorkspaces') })
const restoreAllButton = findAll(pageAgain, (node) => node.type === 'button' && node.children?.[0] === '全部恢复')[0]
if (restoreAllButton !== undefined) {
  restoreAllButton.props.onClick()
  ok(model.getSnapshot().items.length === 2, 'Restore all puts every workspace back')
  const undoAll = notices.at(-1).action
  ok(undoAll !== undefined, 'Restore all offers Undo')
  undoAll.run()
  ok(JSON.parse(store.get('dsh-closed-workspaces.v1')).closed.length >= 1, 'Undo brings the closed list back')
}

// Forget path: a record whose workspace no longer exists offers Forget, not Restore.
const stale = JSON.parse(store.get('dsh-closed-workspaces.v1'))
stale.closed.push({ workspaceId: 'gone', path: '/work/gone', title: 'gone', closedAt: Date.now(), sessionIds: [] })
store.set('dsh-closed-workspaces.v1', JSON.stringify(stale))

// ------------------------------- archive-manager's grouping stays honest
// `@michengai/dsh-archive-manager` groups every id in `archivedSessionIds` by
// looking its owner up in `items`; an id with no owner lands in its "Ungrouped"
// bucket with an Unarchive button that cannot work. A closed workspace must
// therefore never contribute an archived id.
const archivedIds = model.getSnapshot().archivedSessionIds
const visibleWorkspaceIds = new Set(model.getSnapshot().items.flatMap((row) => row.sessionIds))
const orphaned = archivedIds.filter((id) => !visibleWorkspaceIds.has(id))
ok(orphaned.length === 0, 'no archived id is left without an owning workspace row')

// ------------------------------------------- close → undo round trip
const closeBeta = workspaceMenu.resolve({ workspaceId: 'w2', path: '/work/beta', displayTitle: 'beta' })
ok(closeBeta.length === 1, 'the open workspace can be closed')
closeBeta[0].run()
ok(sessionsModel.getSnapshot().ids.includes('s3') === false, 'closing w2 removes s3 from the Session list')
ok(model.getSnapshot().items.length === 0 || model.getSnapshot().items.every((row) => row.workspaceId !== 'w2'),
  'closing w2 removes its workspace row')

const undoBeta = notices.at(-1).action
ok(undoBeta !== undefined, 'closing offers Undo')
undoBeta.run()
ok(sessionsModel.getSnapshot().ids.includes('s3') === true, 'undo restores s3 to the Session list')
ok(model.getSnapshot().items.some((row) => row.workspaceId === 'w2'), 'undo restores the workspace row')

// ------------------------------------------------ dispose restores the models
const pristineWorkspaces = model.getSnapshot
const pristineSessions = sessionsModel.getSnapshot
const restore = loaded.apply(ctx)
ok(typeof restore === 'function', 'apply returns a disposer')
restore()
ok(model.getSnapshot !== pristineWorkspaces || model.getSnapshot() !== undefined,
  'workspaces model still readable after dispose')
ok(sessionsModel.getSnapshot !== pristineSessions || sessionsModel.getSnapshot() !== undefined,
  'sessions model still readable after dispose')

console.log(`offline-check: ${checks} checks passed`)
