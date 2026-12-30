// dsh-closed-workspaces — browser half.
//
// The sidebar and navigation share the filtered Workspace and Session lists.
// Re-adding a closed folder must unhide it before navigation looks up its id.
window.__ModuleLoader__.load({
	id: 'dsh-closed-workspaces',
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

		const React = require('react');
		const h = React.createElement;

		const NS = 'closedWorkspaces';
		const STORAGE_KEY = 'dsh-closed-workspaces.v1';
		const PANEL_ID = 'closed-workspaces';
		const ICON_KEY = 'closedWorkspaces.folder';
		const ROOT_REVISION_PROP = 'dshClosedWorkspacesRevision';
		const EMPTY = Object.freeze([]);

		// ------------------------------------------------------------- locales
		const zh = {
			'nav': '已关闭',
			'panel.title': '已关闭的工作区',
			'panel.desc': '关闭只是把工作区从这里收起来：文件夹、会话和对话记录都还在，随时可以恢复。',
			'panel.count': '{n} 个已关闭',
			'panel.empty': '没有已关闭的工作区。在侧边栏右键任意工作区，选择「关闭工作区」即可收起它。',
			'panel.emptyHint': '关闭只是把工作区从侧边栏收起来，文件夹、会话和对话记录都不会被删除；随时可以在这里恢复。',
			'panel.back': '关闭面板',
			'settings.label': '已关闭',
			'settings.title': '已关闭的工作区',
			'settings.desc': '这里列出被收起的工作区。恢复后它会回到侧边栏，会话记录不受影响。',
			'settings.showFooter': '在侧边栏显示「已关闭的工作区」入口',
			'settings.showFooterHint': '关掉后只隐藏侧边栏底部那个入口，已关闭的工作区仍然可以从这里恢复。',
			'action.close': '关闭工作区',
			'action.restore': '恢复',
			'action.restoreAll': '全部恢复',
			'action.forget': '移除记录',
			'action.undo': '撤销',
			'meta.sessions': '{n} 个会话',
			'meta.closedAt': '关闭于 {time}',
			'meta.missing': '已不在列表中',
			'meta.missingHint': '这个工作区当前不在列表中；路径仍有效时可以重新添加，否则可移除这条记录。',
			'footer.label': '已关闭的工作区',
			'footer.tip': '查看已关闭的工作区',
			'toast.closed': '已收起「{name}」，会话与文件都没有删除',
			'toast.restored': '已恢复「{name}」',
			'toast.restoredAll': '已恢复 {n} 个工作区',
			'toast.restorePartial': '已恢复 {n} 个工作区，{failed} 条记录未恢复并已保留',
			'toast.restoreFailed': '未能恢复「{name}」，关闭记录已保留。{reason}',
			'toast.notListed': 'DSH 的工作区列表尚未确认该目录，请刷新后重试。',
			'toast.forgotten': '已移除「{name}」的关闭记录',
			'toast.undoFailed': '撤销失败，请重试',
			'toast.closedActive': '已收起「{name}」，会话与文件都没有删除；当前打开的对话不受影响',
			'footer.tipEmpty': '还没有关闭的工作区'
		};

		const en = {
			'nav': 'Closed',
			'panel.title': 'Closed workspaces',
			'panel.desc': 'Closing only tucks a workspace away from here: its folder, sessions and history stay exactly where they are, ready to be restored.',
			'panel.count': '{n} closed',
			'panel.empty': 'No closed workspaces. Right-click any workspace in the sidebar and choose "Close workspace" to tuck it away.',
			'panel.emptyHint': 'Closing only tucks a workspace away from the sidebar. Its folder, sessions and history are never deleted, and you can restore it here at any time.',
			'panel.back': 'Close panel',
			'settings.label': 'Closed',
			'settings.title': 'Closed workspaces',
			'settings.desc': 'Workspaces you tucked away. Restoring one puts it back in the sidebar; its sessions are untouched.',
			'settings.showFooter': 'Show the "Closed workspaces" entry in the sidebar',
			'settings.showFooterHint': 'Turning this off only hides the sidebar entry; you can still restore workspaces from here.',
			'action.close': 'Close workspace',
			'action.restore': 'Restore',
			'action.restoreAll': 'Restore all',
			'action.forget': 'Forget entry',
			'action.undo': 'Undo',
			'meta.sessions': '{n} sessions',
			'meta.closedAt': 'Closed {time}',
			'meta.missing': 'No longer listed',
			'meta.missingHint': 'This workspace is not in the list. Restore can add it again if its saved path still exists; otherwise you can forget this entry.',
			'footer.label': 'Closed workspaces',
			'footer.tip': 'View closed workspaces',
			'toast.closed': 'Tucked away "{name}" — sessions and files are untouched',
			'toast.restored': 'Restored "{name}"',
			'toast.restoredAll': 'Restored {n} workspaces',
			'toast.restorePartial': 'Restored {n} workspaces; {failed} entries could not be restored and were kept',
			'toast.restoreFailed': 'Could not restore "{name}". The closed entry was kept. {reason}',
			'toast.notListed': 'DSH has not confirmed this folder in its workspace list. Refresh and try again.',
			'toast.forgotten': 'Forgot the closed entry for "{name}"',
			'toast.undoFailed': 'Undo failed. Try again.',
			'toast.closedActive': 'Tucked away "{name}" — sessions and files are untouched; the open conversation stays open',
			'footer.tipEmpty': 'No closed workspaces yet'
		};

		// --------------------------------------------------------------- state
		const state = {
			closed: [],
			listCache: [],
			/** Whether the sidebar footer entry is shown; the Settings switch owns it. */
			showFooter: true,
			version: 0,
			ctx: null,
			model: null,
			read: null,
			readSubscribe: null,
			modelListeners: new Set(),
			sessionsModel: null,
			sessionsRead: null,
			sessionsReadSubscribe: null,
			sessionsListeners: new Set(),
			sessionsViewRaw: null,
			sessionsViewVersion: -1,
			sessionsViewCache: null,
			ownListeners: new Set(),
			viewRaw: null,
			viewVersion: -1,
			viewCache: null,
			refreshRootBinding: null
		};

		function displayName(item, fallback) {
			const title = typeof item?.title === 'string' ? item.title.trim() : '';
			if (title !== '') return title;
			const path = typeof item?.path === 'string' ? item.path.trim() : '';
			if (path !== '') {
				const parts = path.split(/[\\/]+/).filter(Boolean);
				if (parts.length > 0) return parts[parts.length - 1];
				return path;
			}
			if (typeof fallback === 'string' && fallback.trim() !== '') return fallback.trim();
			return String(item?.workspaceId ?? '');
		}

		function normalizeRecord(record) {
			if (record === null || typeof record !== 'object') return null;
			const workspaceId = typeof record.workspaceId === 'string' ? record.workspaceId : '';
			if (workspaceId === '') return null;
			return {
				workspaceId,
				path: typeof record.path === 'string' ? record.path : '',
				title: typeof record.title === 'string' ? record.title : '',
				closedAt: typeof record.closedAt === 'number' && Number.isFinite(record.closedAt) ? record.closedAt : Date.now(),
				sessionIds: Array.isArray(record.sessionIds)
					? record.sessionIds.filter((id) => typeof id === 'string')
					: []
			};
		}

		function load() {
			let closed = [];
			let showFooter = true;
			try {
				const text = window.localStorage.getItem(STORAGE_KEY);
				if (text !== null && text !== '') {
					const parsed = JSON.parse(text);
					const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.closed) ? parsed.closed : [];
					const seen = new Set();
					for (const raw of list) {
						const record = normalizeRecord(raw);
						if (record === null || seen.has(record.workspaceId)) continue;
						seen.add(record.workspaceId);
						closed.push(record);
					}
					if (!Array.isArray(parsed) && typeof parsed?.showFooter === 'boolean') {
						showFooter = parsed.showFooter;
					}
				}
			} catch (error) {
				console.warn('[closed-workspaces] 读取已关闭清单失败，按空清单处理：', error);
			}
			return { closed, showFooter };
		}

		function save() {
			try {
				window.localStorage.setItem(STORAGE_KEY, JSON.stringify({
					version: 2,
					closed: state.closed,
					showFooter: state.showFooter
				}));
			} catch (error) {
				console.warn('[closed-workspaces] 保存已关闭清单失败：', error);
			}
		}

		function setShowFooter(next) {
			const value = next === true;
			if (state.showFooter === value) return;
			state.showFooter = value;
			save();
			bump();
		}

		// ------------------------------------------------------- filtered view
		function rawSnapshot() {
			return state.read === null ? null : state.read();
		}

		function sessionsRawSnapshot() {
			return state.sessionsRead === null ? null : state.sessionsRead();
		}

		function closedWorkspaceIds() {
			const ids = new Set();
			for (const record of state.closed) ids.add(record.workspaceId);
			return ids;
		}

		function sessionsOfClosed(raw) {
			const ids = new Set();
			for (const record of state.closed) {
				const item = raw?.items?.find((row) => row.workspaceId === record.workspaceId);
				const list = Array.isArray(item?.sessionIds) ? item.sessionIds : record.sessionIds;
				for (const id of list) ids.add(id);
			}
			// Never hide a session now owned by a visible workspace just because
			// an old record still mentions it.
			const hiddenWorkspaces = closedWorkspaceIds();
			for (const row of raw?.items ?? EMPTY) {
				if (hiddenWorkspaces.has(row.workspaceId)) continue;
				for (const id of row.sessionIds ?? EMPTY) ids.delete(id);
			}
			return ids;
		}

		function getViewSnapshot() {
			const raw = rawSnapshot();
			if (raw === null) return null;
			if (state.closed.length === 0) return raw;
			if (state.viewRaw === raw && state.viewVersion === state.version) return state.viewCache;

			const hidden = closedWorkspaceIds();
			const items = raw.items.filter((row) => !hidden.has(row.workspaceId));

			// `archivedSessionIds` and `pinnedSessionIds` stay exactly as the Host
			// reports them: they are durable state that other plugins read as fact.
			// The Sessions of closed Workspaces are hidden in the Session list
			// instead — see `getSessionsViewSnapshot()`.
			const archivedSessionIds = raw.archivedSessionIds ?? EMPTY;
			const pinnedSessionIds = raw.pinnedSessionIds ?? EMPTY;

			state.viewRaw = raw;
			state.viewVersion = state.version;
			state.viewCache = { ...raw, items, archivedSessionIds, pinnedSessionIds };
			return state.viewCache;
		}

		/**
		 * The Session list with the Sessions of closed Workspaces removed.
		 *
		 * `groupByWorkspace()` derives its stray set from `list.ids`, so dropping
		 * an id here is what actually keeps it out of "Ungrouped" — and unlike a
		 * phantom `archivedSessionIds` entry it stays invisible to every other
		 * plugin that groups Sessions by their owning Workspace.
		 */
		function getSessionsViewSnapshot() {
			const raw = sessionsRawSnapshot();
			if (raw === null) return null;
			if (state.closed.length === 0) return raw;
			if (state.sessionsViewRaw === raw && state.sessionsViewVersion === state.version) {
				return state.sessionsViewCache;
			}

			const hidden = sessionsOfClosed(rawSnapshot());
			if (hidden.size === 0) {
				state.sessionsViewRaw = raw;
				state.sessionsViewVersion = state.version;
				state.sessionsViewCache = raw;
				return raw;
			}

			const ids = (raw.ids ?? EMPTY).filter((id) => !hidden.has(id));
			let byId = raw.byId ?? {};
			if (typeof byId === 'object' && byId !== null) {
				const next = {};
				for (const [id, row] of Object.entries(byId)) {
					if (!hidden.has(id)) next[id] = row;
				}
				byId = next;
			}

			state.sessionsViewRaw = raw;
			state.sessionsViewVersion = state.version;
			state.sessionsViewCache = { ...raw, ids, byId };
			return state.sessionsViewCache;
		}

		function bump() {
			state.version += 1;
			state.listCache = state.closed.slice();
			state.viewCache = null;
			state.sessionsViewCache = null;
			for (const listener of [...state.ownListeners]) {
				try { listener(); } catch (error) { console.error('[closed-workspaces] listener failed', error); }
			}
			for (const listener of [...state.modelListeners]) {
				try { listener(); } catch (error) { console.error('[closed-workspaces] model listener failed', error); }
			}
			for (const listener of [...state.sessionsListeners]) {
				try { listener(); } catch (error) { console.error('[closed-workspaces] sessions listener failed', error); }
			}
			state.refreshRootBinding?.();
		}

		function subscribeOwn(listener) {
			state.ownListeners.add(listener);
			return () => { state.ownListeners.delete(listener); };
		}

		function getList() {
			return state.listCache;
		}

		function getKnownWorkspaces() {
			const raw = rawSnapshot();
			return raw?.items ?? EMPTY;
		}

		/** Raw (unfiltered) Workspace rows — closed ones included. */
		function subscribeRaw(listener) {
			const subscribe = state.readSubscribe;
			if (typeof subscribe !== 'function') return () => {};
			return subscribe(listener);
		}

		// ------------------------------------------------------------ mutations
		function closeWorkspace(workspaceId, fallbackTitle) {
			if (state.closed.some((record) => record.workspaceId === workspaceId)) return null;
			const item = getKnownWorkspaces().find((row) => row.workspaceId === workspaceId);
			const record = {
				workspaceId,
				path: typeof item?.path === 'string' ? item.path : '',
				title: displayName(item, fallbackTitle),
				closedAt: Date.now(),
				sessionIds: Array.isArray(item?.sessionIds) ? item.sessionIds.slice() : []
			};
			state.closed = [record, ...state.closed];
			save();
			bump();
			return record;
		}

		function restoreWorkspace(workspaceId) {
			const record = state.closed.find((row) => row.workspaceId === workspaceId);
			if (record === undefined) return null;
			state.closed = state.closed.filter((row) => row.workspaceId !== workspaceId);
			save();
			bump();
			return record;
		}

		function getWorkspaceService() {
			const ctx = state.ctx;
			try { return ctx?.get?.('workspaces') ?? ctx?.workspaces; }
			catch { return ctx?.workspaces; }
		}

		// Restore and Restore All own their confirmation, Undo and notifications.
		// Mark just their requests, not other folders being added concurrently.
		const restoreInputs = new WeakSet();

		async function resolveWorkspaceForRecord(record) {
			const known = getKnownWorkspaces();
			const exact = known.find((row) => row.workspaceId === record.workspaceId);
			if (exact !== undefined) return exact;
			const path = typeof record.path === 'string' ? record.path : '';
			const byPath = path === '' ? undefined : known.find((row) => row.path === path);
			if (byPath !== undefined) return byPath;

			// Older closed records can outlive their Workspace registration. Restore
			// them through the public, idempotent path-based Workspace API instead of
			// treating every absent id as a record that can only be forgotten.
			const workspaces = getWorkspaceService();
			if (path.trim() === '' || typeof workspaces?.create !== 'function') return null;
			const input = { path };
			restoreInputs.add(input);
			const created = await workspaces.create(input);
			return getKnownWorkspaces().find((row) => row.workspaceId === created?.workspaceId) ?? null;
		}

		function restoredRecord(record, workspace) {
			return {
				...record,
				workspaceId: workspace.workspaceId,
				path: typeof workspace.path === 'string' ? workspace.path : record.path,
				title: typeof workspace.title === 'string' && workspace.title !== '' ? workspace.title : record.title,
				sessionIds: Array.isArray(workspace.sessionIds) ? workspace.sessionIds.slice() : record.sessionIds
			};
		}

		async function restoreRecord(record) {
			const workspace = await resolveWorkspaceForRecord(record);
			if (workspace === null || typeof workspace?.workspaceId !== 'string') return null;
			const current = state.closed.find((row) => row.workspaceId === record.workspaceId);
			if (current === undefined) return null;
			const previousClosed = state.closed;
			state.closed = state.closed.filter((row) => row.workspaceId !== record.workspaceId);
			save();
			bump();
			if (!getViewSnapshot().items.some((row) => row.workspaceId === workspace.workspaceId)) {
				state.closed = previousClosed;
				save();
				bump();
				return null;
			}
			return restoredRecord(current, workspace);
		}

		async function restoreAll() {
			if (state.closed.length === 0) return { records: EMPTY, failed: EMPTY };
			const results = await Promise.all(state.closed.map(async (record) => {
				try {
					const workspace = await resolveWorkspaceForRecord(record);
					return workspace !== null && typeof workspace?.workspaceId === 'string'
						? { record, workspace }
						: { record, workspace: null };
				} catch (error) {
					console.warn('[closed-workspaces] 恢复工作区失败：', error);
					return { record, workspace: null };
				}
			}));
			const succeeded = results.filter((result) => result.workspace !== null);
			const failed = results.filter((result) => result.workspace === null).map((result) => result.record);
			let confirmed = [];
			if (succeeded.length > 0) {
				const ids = new Set(succeeded.map((result) => result.record.workspaceId));
				state.closed = state.closed.filter((record) => !ids.has(record.workspaceId));
				save();
				bump();
				const visibleIds = new Set(getViewSnapshot().items.map((row) => row.workspaceId));
				confirmed = succeeded.filter((result) => visibleIds.has(result.workspace.workspaceId));
				const unconfirmed = succeeded.filter((result) => !visibleIds.has(result.workspace.workspaceId));
				if (unconfirmed.length > 0) {
					state.closed = [...unconfirmed.map((result) => result.record), ...state.closed];
					save();
					bump();
					failed.push(...unconfirmed.map((result) => result.record));
				}
			}
			return {
				records: confirmed.map((result) => restoredRecord(result.record, result.workspace)),
				failed
			};
		}

		/** Put a whole batch back, keeping each record's original close time. */
		function adoptMany(records) {
			if (!Array.isArray(records) || records.length === 0) return 0;
			const known = new Set(state.closed.map((row) => row.workspaceId));
			const restored = [];
			for (const record of records) {
				if (record === null || record === undefined || known.has(record.workspaceId)) continue;
				known.add(record.workspaceId);
				restored.push(record);
			}
			if (restored.length === 0) return 0;
			state.closed = [...restored, ...state.closed];
			save();
			bump();
			return restored.length;
		}

		function forgetWorkspace(workspaceId) {
			const record = state.closed.find((row) => row.workspaceId === workspaceId);
			if (record === undefined) return null;
			state.closed = state.closed.filter((row) => row.workspaceId !== workspaceId);
			save();
			bump();
			return record;
		}

		/** Put a forgotten record back, preserving its original close time. */
		function adoptRecord(record) {
			if (record === null || record === undefined) return null;
			if (state.closed.some((row) => row.workspaceId === record.workspaceId)) return null;
			state.closed = [record, ...state.closed];
			save();
			bump();
			return record;
		}

		/**
		 * The Session the main view currently holds, if the shell exposes it.
		 * Used only to word the close notice: closing the Workspace you are
		 * reading leaves that conversation open, and the notice should say so.
		 */
		function mainViewSessionId() {
			try {
				// Read through the untouched reader: our own wrapper already removed
				// the Sessions of closed Workspaces, and this caller needs all of them.
				const snapshot = state.sessionsRead === null
					? undefined
					: state.sessionsRead();
				const rows = snapshot?.byId;
				if (rows === null || typeof rows !== 'object') return undefined;
				for (const row of Object.values(rows)) {
					if ((row?.retainedBy?.mainView ?? 0) > 0) return row?.id;
				}
			} catch (error) {
				// Optional: a shell without the sessions service just gets the plain wording.
			}
			return undefined;
		}

		// -------------------------------------------------------- model overlay
		function installReopenOnAdd(workspaces) {
			const create = workspaces.create;
			if (typeof create !== 'function') return null;
			const ownCreate = Object.getOwnPropertyDescriptor(workspaces, 'create');
			let active = true;

			async function createAndReopen(...args) {
				const created = await create.apply(this, args);
				if (!active || state.closed.length === 0 || restoreInputs.has(args[0])) return created;

				// The controller upserts before resolving. Only a confirmed row may
				// clear a record; the picker's very next step reads both lists.
				const known = getKnownWorkspaces();
				const added = known.find((row) => row.workspaceId === created?.workspaceId);
				if (!added || restoreWorkspace(added.workspaceId)) return created;

				// A legacy path can receive a new id. Never unhide a different live id.
				const legacy = state.closed.find((record) => record.path !== '' && record.path === added.path
					&& !known.some((row) => row.workspaceId === record.workspaceId));
				if (legacy) restoreWorkspace(legacy.workspaceId);
				return created;
			}

			try {
				workspaces.create = createAndReopen;
			} catch (error) {
				console.warn('[closed-workspaces] 无法在重新添加时恢复工作区：', error);
				return null;
			}
			return () => {
				active = false;
				// Cordis may proxy each method read. Compare the stored function.
				if (Object.getOwnPropertyDescriptor(workspaces, 'create')?.value !== createAndReopen) return;
				if (ownCreate) Object.defineProperty(workspaces, 'create', ownCreate);
				else delete workspaces.create;
			};
		}

		function installModel(model) {
			if (model === null || model === undefined) return null;
			const originalGetSnapshot = model.getSnapshot;
			const originalSubscribe = model.subscribe;
			if (typeof originalGetSnapshot !== 'function' || typeof originalSubscribe !== 'function') {
				console.warn('[closed-workspaces] workspaces.list 缺少 getSnapshot/subscribe，跳过适配');
				return null;
			}

			// Capture the untouched reader first: state.read must never see our
			// own wrapper or it would recurse.
			state.read = () => originalGetSnapshot.call(model);
			state.readSubscribe = (listener) => originalSubscribe.call(model, listener);
			state.model = model;

			const wrappedGetSnapshot = function () { return getViewSnapshot(); };
			const wrappedSubscribe = function (listener) {
				const off = originalSubscribe.call(model, listener);
				state.modelListeners.add(listener);
				return () => {
					state.modelListeners.delete(listener);
					if (typeof off === 'function') off();
				};
			};

			const ownGetSnapshot = Object.getOwnPropertyDescriptor(model, 'getSnapshot');
			const ownSubscribe = Object.getOwnPropertyDescriptor(model, 'subscribe');

			try {
				model.getSnapshot = wrappedGetSnapshot;
				model.subscribe = wrappedSubscribe;
			} catch (error) {
				console.warn('[closed-workspaces] 包装 workspaces.list 失败：', error);
				return null;
			}
			if (model.getSnapshot !== wrappedGetSnapshot || model.subscribe !== wrappedSubscribe) {
				console.warn('[closed-workspaces] workspaces.list 属性只读，侧边栏收起功能未启用');
				return null;
			}

			return function dispose() {
				try {
					if (model.getSnapshot === wrappedGetSnapshot) {
						if (ownGetSnapshot !== undefined) Object.defineProperty(model, 'getSnapshot', ownGetSnapshot);
						else delete model.getSnapshot;
					}
					if (model.subscribe === wrappedSubscribe) {
						if (ownSubscribe !== undefined) Object.defineProperty(model, 'subscribe', ownSubscribe);
						else delete model.subscribe;
					}
				} catch (error) {
					console.warn('[closed-workspaces] 还原 workspaces.list 失败：', error);
				}
				state.modelListeners.clear();
				state.model = null;
				state.read = null;
				state.readSubscribe = null;
				state.viewCache = null;
				state.viewRaw = null;
				state.viewVersion = -1;
			};
		}

		/**
		 * Wrap `sessions.list` the same way, so the Sessions of closed Workspaces
		 * disappear from the list the sidebar builds its groups from.
		 */
		function installSessionsModel(model) {
			if (model === null || model === undefined) return null;
			const originalGetSnapshot = model.getSnapshot;
			const originalSubscribe = model.subscribe;
			if (typeof originalGetSnapshot !== 'function' || typeof originalSubscribe !== 'function') {
				console.warn('[closed-workspaces] sessions.list 缺少 getSnapshot/subscribe，跳过适配');
				return null;
			}

			state.sessionsRead = () => originalGetSnapshot.call(model);
			state.sessionsReadSubscribe = (listener) => originalSubscribe.call(model, listener);
			state.sessionsModel = model;

			const wrappedGetSnapshot = function () { return getSessionsViewSnapshot(); };
			const wrappedSubscribe = function (listener) {
				const off = originalSubscribe.call(model, listener);
				state.sessionsListeners.add(listener);
				return () => {
					state.sessionsListeners.delete(listener);
					if (typeof off === 'function') off();
				};
			};

			const ownGetSnapshot = Object.getOwnPropertyDescriptor(model, 'getSnapshot');
			const ownSubscribe = Object.getOwnPropertyDescriptor(model, 'subscribe');

			try {
				model.getSnapshot = wrappedGetSnapshot;
				model.subscribe = wrappedSubscribe;
			} catch (error) {
				console.warn('[closed-workspaces] 包装 sessions.list 失败：', error);
				return null;
			}
			if (model.getSnapshot !== wrappedGetSnapshot || model.subscribe !== wrappedSubscribe) {
				console.warn('[closed-workspaces] sessions.list 属性只读，侧边栏收起功能未启用');
				return null;
			}

			return function dispose() {
				try {
					if (model.getSnapshot === wrappedGetSnapshot) {
						if (ownGetSnapshot !== undefined) Object.defineProperty(model, 'getSnapshot', ownGetSnapshot);
						else delete model.getSnapshot;
					}
					if (model.subscribe === wrappedSubscribe) {
						if (ownSubscribe !== undefined) Object.defineProperty(model, 'subscribe', ownSubscribe);
						else delete model.subscribe;
					}
				} catch (error) {
					console.warn('[closed-workspaces] 还原 sessions.list 失败：', error);
				}
				state.sessionsListeners.clear();
				state.sessionsModel = null;
				state.sessionsRead = null;
				state.sessionsReadSubscribe = null;
				state.sessionsViewCache = null;
				state.sessionsViewRaw = null;
				state.sessionsViewVersion = -1;
			};
		}

		// ----------------------------------------------------------------- icons
		function FolderIcon(size) {
			const edge = size ?? 16;
			return h('svg', {
				width: edge,
				height: edge,
				viewBox: '0 0 16 16',
				fill: 'none',
				'aria-hidden': true,
				style: { display: 'block', flex: '0 0 auto' }
			},
				h('path', {
					d: 'M1.9 4.4c0-.72.58-1.3 1.3-1.3h2.46c.35 0 .68.14.92.38l1.02 1.02h5.5c.72 0 1.3.58 1.3 1.3v5.86c0 .72-.58 1.3-1.3 1.3H3.2c-.72 0-1.3-.58-1.3-1.3V4.4Z',
					stroke: 'currentColor',
					strokeWidth: 1.3,
					strokeLinejoin: 'round'
				}),
				h('path', { d: 'M5.6 9.1h4.8', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' })
			);
		}

		function MenuIcon() {
			return FolderIcon(14);
		}

		/** A closed folder: the footer glyph, distinct from a workspace row's. */
		function ClosedFolderIcon(size) {
			const edge = size ?? 16;
			return h('svg', {
				width: edge,
				height: edge,
				viewBox: '0 0 16 16',
				fill: 'none',
				'aria-hidden': true,
				style: { display: 'block', flex: '0 0 auto' }
			},
				h('path', {
					d: 'M1.9 4.4c0-.72.58-1.3 1.3-1.3h2.46c.35 0 .68.14.92.38l1.02 1.02h5.5c.72 0 1.3.58 1.3 1.3v5.86c0 .72-.58 1.3-1.3 1.3H3.2c-.72 0-1.3-.58-1.3-1.3V4.4Z',
					stroke: 'currentColor',
					strokeWidth: 1.3,
					strokeLinejoin: 'round'
				}),
				h('circle', { cx: 11.6, cy: 11.4, r: 2.9, fill: 'var(--dsw-specific-sidebar-fill, #fff)', stroke: 'currentColor', strokeWidth: 1.2 }),
				h('path', { d: 'M10.4 11.4h2.4', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' })
			);
		}

		const NO_PANEL = Object.freeze({ activePanelId: null });

		/** Stable subscribe/getSnapshot pair over the layout's panel selection. */
		function subscribePanelInfo(listener) {
			const source = state.ctx?.layout?.panelInfo;
			if (source === undefined) return () => {};
			return source.subscribe(listener);
		}

		function getPanelInfo() {
			const source = state.ctx?.layout?.panelInfo;
			return source === undefined ? NO_PANEL : source.getSnapshot();
		}

		/** The layout's panel selection; null-active when the shell has no layout. */
		function usePanelInfoSafe() {
			return useStore(subscribePanelInfo, getPanelInfo);
		}

		/** The Settings rail glyph, sized by the shell's `settings.section.icon` props. */
		function SettingsSectionIcon(props) {
			return ClosedFolderIcon(props?.size ?? 16);
		}

		// --------------------------------------------------------------- helpers
		function formatTime(timestamp) {
			try {
				const date = new Date(timestamp);
				// Date + minutes is enough for "when did I close this"; seconds only
				// make the line wider than the row can show.
				return date.toLocaleString(undefined, {
					year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit'
				});
			} catch {
				return String(timestamp);
			}
		}

		const useSyncExternalStore = typeof React.useSyncExternalStore === 'function'
			? React.useSyncExternalStore
			: null;

		function useStore(subscribe, getSnapshot) {
			if (useSyncExternalStore !== null) {
				return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
			}
			const [value, setValue] = React.useState(getSnapshot);
			React.useEffect(() => subscribe(() => { setValue(getSnapshot()); }), [subscribe, getSnapshot]);
			return value;
		}

		function useClosedList() {
			return useStore(subscribeOwn, getList);
		}

		function useKnownWorkspaces() {
			// Read the RAW list: a closed workspace is filtered out of the view
			// the sidebar sees, but it is still registered, and that is what
			// tells us whether "Restore" or "Forget entry" applies.
			// No early return: the hook must run on every render.
			return useStore(subscribeRaw, getKnownWorkspaces);
		}

		// ---------------------------------------------------------------- styles
		// Mirrors the shipped primitives so this page reads as part of the app:
		// `Button` (ghost/outline, 28px `sm`, radius-sm, 12px text) and the
		// plugin-manager page frame (clamp(24px,4vw,48px) inset, 960px column).
		const GHOST_HOVER = 'var(--dsw-alias-interactive-bg-hover, #2631480f)';
		const GHOST_ACTIVE = 'var(--dsw-alias-interactive-bg-active, #2631481a)';
		const HAIRLINE = 'var(--dsw-alias-border-l3, #0000001f)';
		const RULE = 'var(--dsw-alias-border-l2, #0000001a)';

		const S = {
			page: {
				boxSizing: 'border-box',
				display: 'flex',
				flexDirection: 'column',
				// Stretch by default: a page and a Settings section both lay their
				// children out at full width. The main panel centres its own column.
				alignItems: 'stretch',
				// The plugin manager's page frame: a 28px top inset plus the window
				// chrome clearance, and a fluid side inset that widens with the window.
				padding: 'calc(28px + var(--dsh-frame-top-clearance, 0px)) clamp(24px, 4vw, 48px) 40px',
				minHeight: '100%',
				flex: '1 1 auto',
				minWidth: 0,
				overflowY: 'auto',
				overflowX: 'hidden',
				color: 'var(--dsw-alias-label-primary)',
				fontFamily: 'inherit'
			},
			column: {
				boxSizing: 'border-box',
				display: 'flex',
				flexDirection: 'column',
				gap: 16,
				width: '100%',
				maxWidth: 960,
				marginInline: 'auto',
				minWidth: 0
			},
			head: { display: 'flex', flexDirection: 'column', gap: 4 },
			title: { margin: 0, fontSize: 20, fontWeight: 500, lineHeight: '28px' },
			desc: { margin: 0, fontSize: 13, lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)' },
			toolbar: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
			count: { flex: '1 1 auto', fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' },
			list: { display: 'flex', flexDirection: 'column' },
			row: {
				display: 'flex',
				alignItems: 'center',
				gap: 12,
				minHeight: 56,
				boxSizing: 'border-box',
				padding: '10px 2px',
				borderRadius: 'var(--dsw-radius-sm, 8px)',
				borderBottom: '1px solid ' + RULE
			},
			// The row itself is not a control, but it should respond like the
			// shipped list rows do.
			rowHover: { background: GHOST_HOVER },
			rowIcon: { display: 'flex', flex: '0 0 auto', color: 'var(--dsw-alias-label-tertiary)' },
			rowMeta: { display: 'flex', flexDirection: 'column', gap: 3, flex: '1 1 auto', minWidth: 0 },
			rowTitleLine: { display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 },
			rowName: { fontSize: 13, lineHeight: '20px', fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
			chip: {
				display: 'inline-flex',
				alignItems: 'center',
				flex: '0 0 auto',
				height: 18,
				padding: '0 6px',
				borderRadius: 4,
				border: '0.5px solid ' + HAIRLINE,
				color: 'var(--dsw-alias-label-tertiary)',
				fontSize: 11,
				lineHeight: '16px',
				whiteSpace: 'nowrap'
			},
			rowSub: {
				fontSize: 12,
				lineHeight: '18px',
				color: 'var(--dsw-alias-label-tertiary)',
				overflow: 'hidden',
				textOverflow: 'ellipsis',
				whiteSpace: 'nowrap'
			},
			rowActions: { display: 'flex', alignItems: 'center', gap: 8, flex: '0 0 auto' },
			empty: { padding: '24px 2px', fontSize: 13, lineHeight: '20px', color: 'var(--dsw-alias-label-secondary)' },
			// One preference row: label + hint on the left, the switch on the right.
			// Styled as a hairline card, the shape General settings uses for a group.
			preference: {
				display: 'flex',
				alignItems: 'center',
				gap: 16,
				boxSizing: 'border-box',
				padding: '12px 14px',
				border: '0.5px solid ' + HAIRLINE,
				borderRadius: 'var(--dsw-radius-md, 12px)',
				background: 'var(--dsw-alias-bg-layer-1)'
			},
			preferenceText: { display: 'flex', flexDirection: 'column', gap: 2, flex: '1 1 auto', minWidth: 0 },
			preferenceLabel: { fontSize: 13, lineHeight: '20px', fontWeight: 500 },
			preferenceHint: { fontSize: 12, lineHeight: '18px', color: 'var(--dsw-alias-label-tertiary)' }
		};

		/**
		 * The shipped `Button` primitive, copied: ghost by default (transparent
		 * until hover), `outline` for the toolbar, `sm` geometry (28px, 12px
		 * text, radius-sm), and the same disabled/hover/active token steps.
		 */
		function ActionButton(props) {
			const [hover, setHover] = React.useState(false);
			const [pressed, setPressed] = React.useState(false);
			const variant = props.variant ?? 'ghost';
			const danger = props.tone === 'danger';
			const disabled = props.disabled === true;
			const outlined = variant === 'outline';
			return h('button', {
				type: 'button',
				disabled,
				onClick: props.onClick,
				onMouseEnter: () => setHover(true),
				onMouseLeave: () => { setHover(false); setPressed(false); },
				onMouseDown: () => setPressed(true),
				onMouseUp: () => setPressed(false),
				style: {
					display: 'inline-flex',
					alignItems: 'center',
					justifyContent: 'center',
					gap: 4,
					boxSizing: 'border-box',
					height: 28,
					padding: '0 10px',
					borderRadius: 'var(--dsw-radius-sm, 8px)',
					border: outlined ? '0.5px solid ' + HAIRLINE : 'none',
					background: pressed && !disabled
						? GHOST_ACTIVE
						: hover && !disabled
							? GHOST_HOVER
							: 'transparent',
					color: danger
						? 'var(--dsw-alias-state-error-primary, #d4380d)'
						: 'var(--dsw-alias-label-primary)',
					fontFamily: 'inherit',
					fontSize: 12,
					lineHeight: '18px',
					whiteSpace: 'nowrap',
					cursor: disabled ? 'not-allowed' : 'pointer',
					opacity: disabled ? 0.4 : 1,
					transition: 'background-color 120ms ease'
				}
			}, props.children);
		}

		/**
		 * The shipped `Switch` primitive, copied: 36×20 pill, brand fill when
		 * checked, 16px thumb that slides 16px, focus ring on the business token.
		 */
		function Switch(props) {
			const checked = props.checked === true;
			return h('button', {
				type: 'button',
				role: 'switch',
				'aria-checked': checked,
				'aria-label': props.label,
				disabled: props.disabled === true,
				onClick: () => props.onChange?.(!checked),
				style: {
					boxSizing: 'border-box',
					position: 'relative',
					display: 'inline-flex',
					alignItems: 'center',
					flex: 'none',
					width: 36,
					height: 20,
					padding: 2,
					border: 'none',
					borderRadius: 999,
					background: checked ? 'var(--dsw-alias-brand-primary, #3b6ea5)' : HAIRLINE,
					cursor: props.disabled === true ? 'default' : 'pointer',
					opacity: props.disabled === true ? 0.5 : 1,
					transition: 'background-color 120ms ease'
				}
			}, h('span', {
				style: {
					display: 'block',
					width: 16,
					height: 16,
					borderRadius: '50%',
					background: checked
						? 'var(--dsw-alias-label-primary-foreground, #ffffff)'
						: 'var(--dsw-alias-switch-thumb, #ffffff)',
					transform: checked ? 'translateX(16px)' : 'none',
					transition: 'transform 120ms ease'
				}
			}));
		}

		// ----------------------------------------------------------- components
		function ClosedRow(props) {
			const record = props.record;
			const t = props.t;
			const known = props.known;
			const [hover, setHover] = React.useState(false);
			const present = known.some((row) => row.workspaceId === record.workspaceId);
			const canRecreate = !present && record.path !== '' && typeof getWorkspaceService()?.create === 'function';
			const live = present ? known.find((row) => row.workspaceId === record.workspaceId) : undefined;
			const name = present ? displayName(live, record.title) : record.title || record.path || record.workspaceId;
			const sessionCount = Array.isArray(live?.sessionIds) ? live.sessionIds.length : record.sessionIds.length;
			const path = present && typeof live?.path === 'string' && live.path !== '' ? live.path : record.path;

			const subtitleParts = [];
			if (path !== '') subtitleParts.push(path);
			subtitleParts.push(t('meta.sessions', { n: sessionCount }));
			subtitleParts.push(t('meta.closedAt', { time: formatTime(record.closedAt) }));

			return h('div', {
				style: hover ? { ...S.row, ...S.rowHover } : S.row,
				onMouseEnter: () => setHover(true),
				onMouseLeave: () => setHover(false)
			},
				h('span', { style: S.rowIcon }, FolderIcon(16)),
				h('div', { style: S.rowMeta },
					h('div', { style: S.rowTitleLine },
						h('span', { style: S.rowName, title: name }, name),
						// Keep the missing explanation visible; older rows can still be
						// restored by their saved path when the registration is absent.
						present ? null : h('span', { style: S.chip, title: t('meta.missingHint') }, t('meta.missing'))
					),
					h('div', {
						style: S.rowSub,
						title: present
							? subtitleParts.join(' · ')
							: subtitleParts.join(' · ') + ' · ' + t('meta.missingHint')
					}, subtitleParts.join(' · '))
				),
				h('div', { style: S.rowActions },
					present || canRecreate
						? h(ActionButton, { variant: 'outline', onClick: () => props.onRestore(record) }, t('action.restore'))
						: null,
					!present
						? h(ActionButton, { variant: 'outline', tone: 'danger', onClick: () => props.onForget(record) }, t('action.forget'))
						: null
				)
			);
		}

		function useNotify() {
			return (text, success, action) => {
				const ctx = state.ctx;
				if (ctx?.contextMenus?.notify === undefined) return;
				try { ctx.contextMenus.notify(text, success, action); } catch (error) { console.warn('[closed-workspaces]', error); }
			};
		}

		function ClosedList(props) {
			const items = useClosedList();
			const known = useKnownWorkspaces();
			const t = props.t;
			const notify = useNotify();

			const onRestore = async (record) => {
				let restored;
				try {
					restored = await restoreRecord(record);
				} catch (error) {
					console.warn('[closed-workspaces] 恢复工作区失败：', error);
				}
				if (restored === null || restored === undefined) {
					notify(t('toast.restoreFailed', { name: record.title || record.workspaceId, reason: '' }), false);
					return;
				}
				notify(t('toast.restored', { name: restored.title || restored.workspaceId }), true, {
					label: t('action.undo'),
					run: () => { closeWorkspace(restored.workspaceId, restored.title); },
					failureLabel: t('toast.undoFailed')
				});
			};

			const onForget = (record) => {
				const forgotten = forgetWorkspace(record.workspaceId);
				if (forgotten === null) return;
				notify(t('toast.forgotten', { name: forgotten.title || forgotten.workspaceId }), true, {
					label: t('action.undo'),
					run: () => { adoptRecord(forgotten); },
					failureLabel: t('toast.undoFailed')
				});
			};

			if (items.length === 0) {
				return h('div', { style: S.empty },
					h('div', null, t('panel.empty')),
					h('div', { style: { ...S.rowSub, whiteSpace: 'normal', marginTop: 6 } }, t('panel.emptyHint'))
				);
			}

			return h('div', { style: S.list },
				items.map((record) => h(ClosedRow, {
					key: record.workspaceId,
					record,
					known,
					t,
					onRestore,
					onForget
				}))
			);
		}

		function PanelToolbar(props) {
			const items = useClosedList();
			const t = props.t;
			const notify = useNotify();
			return h('div', { style: S.toolbar },
				h('span', { style: S.count }, t('panel.count', { n: items.length })),
				items.length > 1
					? h(ActionButton, {
						variant: 'outline',
						onClick: async () => {
							const result = await restoreAll();
							if (result.records.length === 0 && result.failed.length === 0) return;
							const text = result.failed.length === 0
								? t('toast.restoredAll', { n: result.records.length })
								: t('toast.restorePartial', { n: result.records.length, failed: result.failed.length });
							notify(text, result.failed.length === 0, result.records.length === 0 ? undefined : {
								label: t('action.undo'),
								run: () => { adoptMany(result.records); },
								failureLabel: t('toast.undoFailed')
							});
						}
					}, t('action.restoreAll'))
					: null,
				h(ActionButton, {
					variant: 'outline',
					onClick: () => {
						try { state.ctx?.layout?.selectPanel(null); } catch (error) { console.warn('[closed-workspaces]', error); }
					}
				}, t('panel.back'))
			);
		}

		function ClosedWorkspacesPage(props) {
			const t = props.t;
			return h('div', { style: S.page },
				// The plugin-manager page frame: one centred 960px column, the head
				// row on top, then the scrolling body.
				h('div', { style: S.column },
					h('div', { style: S.head },
						h('h1', { style: S.title }, t('panel.title')),
						h('p', { style: S.desc }, t('panel.desc'))
					),
					h(PanelToolbar, { t }),
					h(ClosedList, { t })
				)
			);
		}

		function ClosedWorkspacesSection(props) {
			const t = props.t;
			const items = useClosedList();
			const notify = useNotify();
			const shown = useStore(subscribeOwn, () => state.showFooter);
			// A Settings section is a plain block inside the shell's own padding: no
			// page frame, no vertical centring, no 100% min-height. `alignSelf`
			// keeps it from being stretched by the shell's flex column.
			return h('div', {
				style: {
					display: 'flex',
					flexDirection: 'column',
					gap: 12,
					padding: '8px 0',
					width: '100%',
					minWidth: 0,
					alignSelf: 'flex-start',
					color: 'var(--dsw-alias-label-primary)'
				}
			},
				h('div', { style: S.head },
					// Matches GeneralSection's own heading: 18/500/28.
					h('div', { style: { ...S.title, fontSize: 18, lineHeight: '28px', fontWeight: 500, marginBottom: 4 } }, t('settings.title')),
					h('p', { style: S.desc }, t('settings.desc'))
				),
				h('div', { style: S.preference },
					h('div', { style: S.preferenceText },
						h('div', { style: S.preferenceLabel }, t('settings.showFooter')),
						h('div', { style: S.preferenceHint }, t('settings.showFooterHint'))
					),
					h(Switch, {
						checked: shown,
						label: t('settings.showFooter'),
						onChange: (next) => setShowFooter(next)
					})
				),
				h('div', { style: S.toolbar },
					h('span', { style: S.count }, t('panel.count', { n: items.length })),
					items.length > 1
						? h(ActionButton, {
							variant: 'outline',
							onClick: async () => {
								const result = await restoreAll();
								if (result.records.length === 0 && result.failed.length === 0) return;
								const text = result.failed.length === 0
									? t('toast.restoredAll', { n: result.records.length })
									: t('toast.restorePartial', { n: result.records.length, failed: result.failed.length });
								notify(text, result.failed.length === 0, result.records.length === 0 ? undefined : {
									label: t('action.undo'),
									run: () => { adoptMany(result.records); },
									failureLabel: t('toast.undoFailed')
								});
							}
						}, t('action.restoreAll'))
						: null
				),
				h(ClosedList, { t })
			);
		}

		function SidebarFooterEntry(props) {
			const items = useClosedList();
			const t = props.t;
			const wide = props.wide !== false;
			const [hover, setHover] = React.useState(false);
			const panelInfo = usePanelInfoSafe();
			const shown = useStore(subscribeOwn, () => state.showFooter);
			const active = panelInfo?.activePanelId === PANEL_ID;
			const count = items.length;
			if (!shown) return null;
			return h('button', {
				type: 'button',
				title: count === 0 ? t('footer.tipEmpty') : t('footer.tip'),
				'aria-label': t('footer.tip'),
				'aria-pressed': active,
				onClick: () => {
					try { state.ctx?.layout?.selectPanel(PANEL_ID); } catch (error) { console.warn('[closed-workspaces]', error); }
				},
				onMouseEnter: () => setHover(true),
				onMouseLeave: () => setHover(false),
				style: {
					display: 'flex',
					position: 'relative',
					alignItems: 'center',
					justifyContent: wide ? 'flex-start' : 'center',
					gap: 8,
					width: wide ? '100%' : 36,
					height: 36,
					padding: wide ? '0 10px' : 0,
					border: 'none',
					borderRadius: 6,
					background: active || hover
						? 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,0.12))'
						: 'transparent',
					color: active ? 'var(--dsw-alias-label-primary)' : 'var(--dsw-alias-label-secondary)',
					fontFamily: 'inherit',
					fontSize: 13,
					cursor: 'pointer',
					transition: 'background-color 120ms ease'
				}
			},
				ClosedFolderIcon(16),
				wide
					? h('span', {
						style: { flex: '1 1 auto', minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }
					}, t('footer.label'))
					: null,
				count > 0
					? h('span', {
						style: wide
							? { fontSize: 11.5, color: 'var(--dsw-alias-label-tertiary)', flex: '0 0 auto' }
							: {
								position: 'absolute',
								top: 1,
								right: 2,
								minWidth: 14,
								height: 14,
								padding: '0 4px',
								borderRadius: 7,
								background: 'var(--dsw-alias-brand-primary, #3b6ea5)',
								color: 'var(--dsw-alias-label-inverse, #ffffff)',
								fontSize: 9.5,
								lineHeight: '14px',
								textAlign: 'center'
							}
					}, String(count))
					: null
			);
		}

		// ------------------------------------------------------------------ apply
		const inject = ['contextMenus', 'slots', 'workspaces', 'locale', 'layout'];

		function apply(ctx) {
			state.ctx = ctx;
			state.version = 0;
			const stored = load();
			state.closed = stored.closed;
			state.showFooter = stored.showFooter;
			state.listCache = state.closed.slice();

			const t = () => ctx.locale.bind(NS);
			const disposers = [];
			let rootBindingDispose = null;
			// The sidebar may have subscribed before this plugin was installed. A
			// root-prop revision republishes the public root binding so its consumers
			// reread the wrapped snapshot without private model invalidation APIs.
			const rebindRoot = () => {
				if (typeof ctx.slots?.provideRoot !== 'function') return;
				try {
					rootBindingDispose?.();
					rootBindingDispose = ctx.slots.provideRoot({
						props: { [ROOT_REVISION_PROP]: state.version }
					});
				} catch (error) {
					rootBindingDispose = null;
					console.warn('[closed-workspaces] 刷新侧边栏失败：', error);
				}
			};
			state.refreshRootBinding = rebindRoot;
			disposers.push(() => {
				if (state.refreshRootBinding === rebindRoot) state.refreshRootBinding = null;
				const dispose = rootBindingDispose;
				rootBindingDispose = null;
				dispose?.();
			});

			const workspaces = getWorkspaceService();
			const model = workspaces?.list;
			if (model === null || model === undefined) {
				console.warn('[closed-workspaces] 未找到 workspaces.list，侧边栏收起功能未启用');
			} else {
				const disposeModel = installModel(model);
				if (disposeModel !== null) disposers.push(disposeModel, installReopenOnAdd(workspaces));
			}

			// The Session list is what actually keeps a closed Workspace's rows out
			// of "Ungrouped": `groupByWorkspace()` builds its stray set from it.
			const sessionsModel = ctx.get('sessions')?.list;
			if (sessionsModel === null || sessionsModel === undefined) {
				console.warn('[closed-workspaces] 未找到 sessions.list，关闭的工作区可能仍会出现在「未分组」');
			} else {
				const disposeSessions = installSessionsModel(sessionsModel);
				if (disposeSessions !== null) disposers.push(disposeSessions);
			}
			rebindRoot();

			disposers.push(ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'closed-workspaces: dictionaries'));

			// Right-click / "..." on a Workspace row.
			disposers.push(ctx.effect(() => ctx.contextMenus.register({
				id: 'workspace.close',
				target: 'workspace',
				order: 290,
				observe: () => [ctx.workspaces.list],
				resolve: (target) => {
					if (state.closed.some((record) => record.workspaceId === target.workspaceId)) return [];
					const bound = t();
					return [{
						id: 'close',
						label: bound('action.close'),
						icon: { key: ICON_KEY },
						run: () => {
							const record = closeWorkspace(target.workspaceId, target.displayTitle);
							if (record === null) return;
							const sessionId = mainViewSessionId();
							const readingHere = sessionId !== undefined && record.sessionIds.includes(sessionId);
							ctx.contextMenus.notify(bound(readingHere ? 'toast.closedActive' : 'toast.closed', { name: record.title }), true, {
								label: bound('action.undo'),
								run: () => { restoreWorkspace(record.workspaceId); },
								failureLabel: bound('toast.undoFailed')
							});
						}
					}];
				}
			}), 'closed-workspaces: close menu action'));

			disposers.push(ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
				name: 'contextMenu.icon',
				key: ICON_KEY
			}, MenuIcon)));

			// Sidebar foot: always present, so the restore path exists before the
			// first close and the empty state can teach the context-menu action.
			disposers.push(ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({
				name: 'sidebar.footer.action',
				id: 'closed-workspaces',
				order: 10,
				locale: NS,
				inject: () => ({ t: t() })
			}, SidebarFooterEntry)));

			// The page the footer entry opens. `main` is declared by ui-layout, so
			// wait for that declaration and drop the entry when it collapses.
			disposers.push(ctx.slots.inject('main', () => ctx.slots.register({
				name: 'main',
				key: PANEL_ID,
				locale: NS,
				inject: () => ({ t: t() })
			}, ClosedWorkspacesPage)));

			// Same list inside Settings.
			disposers.push(ctx.slots.inject('settings.section', () => ctx.slots.register({
				name: 'settings.section',
				id: 'closed-workspaces',
				order: 46,
				label: () => ctx.locale.bind(NS)('settings.label'),
				locale: NS,
				inject: () => ({ t: t() })
			}, ClosedWorkspacesSection)));

			// Its own navigation glyph instead of the shell's default gear.
			disposers.push(ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
				name: 'settings.section.icon',
				id: 'closed-workspaces'
			}, SettingsSectionIcon)));

			return () => {
				try {
					if (ctx.layout?.panelInfo?.getSnapshot?.().activePanelId === PANEL_ID) ctx.layout.selectPanel(null);
				} catch (error) {
					console.warn('[closed-workspaces] 关闭面板失败：', error);
				}
				for (const dispose of disposers.reverse()) {
					try { if (typeof dispose === 'function') dispose(); } catch (error) { console.warn('[closed-workspaces]', error); }
				}
				state.ctx = null;
			};
		}

		exports.name = 'dsh-closed-workspaces';
		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	}
});
