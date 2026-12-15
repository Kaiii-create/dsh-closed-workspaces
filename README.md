# dsh-closed-workspaces

Tuck a workspace away when you are not working on it, and bring it back later. Closing works like closing a project in an IDE: the entry leaves the sidebar, nothing on disk changes.

[中文说明](#中文)

## What it does

- **Right-click a workspace** in the sidebar and choose **Close workspace**. The row disappears immediately.
- Its sessions go with it — they do **not** spill into the "Ungrouped" bucket, which is what happens when a workspace is removed with the built-in Delete action.
- A **Closed workspaces** entry appears at the foot of the sidebar. It opens a page listing every closed workspace with its path, session count and close time.
- **Restore** puts the workspace back with its sessions, order and title unchanged. Restoring several at once is undoable.
- The same list is also available in **Settings → Closed**, where a switch decides whether the sidebar entry is shown at all.

## What it never does

- It does not delete the workspace, the folder, the files, or any session.
- It does not archive your sessions on the Host. Close and restore are a display overlay on the sidebar's workspace list, so both are instant and always reversible.
- It writes nothing outside this browser: the closed list lives in `localStorage` under `dsh-closed-workspaces.v1`.

## Install

From npm:

```sh
dsh plugin --profile <profile> add dsh-closed-workspaces
```

In the app: **Plugins → Add plugin**, enter `dsh-closed-workspaces`.

## Compatibility

- DSH `^0.3.0-rc.1` (declared as `engines.dsh`).
- Web and Desktop (both use the same web client).
- No dependencies, no build step, no install scripts.

## Limitations

- The closed list is per browser origin. Another browser, or a cleared site-data store, sees the workspaces as open again — the sessions were never touched, so nothing is lost.
- While a workspace is closed, its sessions are treated as archived for the sidebar only. The built-in "Archived only" filter may list them, but Unarchive there does not affect this plugin's closed list; use **Closed workspaces → Restore** instead.
- Do not run this alongside `dsh-workspace-hide`: both wrap the same `workspaces` snapshot and would filter it twice.

## Uninstalling

Restore every workspace first (or clear the `dsh-closed-workspaces.v1` key). Removing the plugin restores the untouched sidebar model, so any workspace still marked closed simply reappears.

## Development

The browser half is a hand-written `__ModuleLoader__` factory in `client.js`; the host half (`index.js`) is intentionally empty. No bundler is involved.

```sh
node --check client.js
node test/offline-check.mjs   # 42 assertions against a stubbed shell
```

The offline check stubs the module loader, React and a Cordis context, runs the real `apply()`, and exercises close/restore, the Settings switch, and the undo paths.

## License

MIT

---

## 中文

把暂时不开发的工作区收起来，需要时再放回来。关闭就像在 IDE 里关掉一个项目：条目从侧边栏消失，磁盘上什么都没变。

### 做什么

- **在侧边栏右键任意工作区**，选择「关闭工作区」，该行立刻消失。
- 它名下的会话跟着一起收起，**不会掉进「未分组」**——用内置的「删除工作区」才会那样。
- 侧边栏底部出现 **「已关闭的工作区」** 入口，点开是一个列表：标题、路径、会话数、关闭时间。
- **恢复** 会把工作区原样放回去，会话、顺序、标题都不变；「全部恢复」可以撤销。
- **设置 → 已关闭** 里有同一个列表，还有一个开关控制侧边栏底部入口是否显示。

### 不做什么

- 不删除工作区、文件夹、文件，也不删除任何会话。
- 不在宿主侧归档会话。关闭和恢复只是侧边栏工作区列表的显示层覆盖，所以是瞬时的、永远可逆的。
- 不在浏览器之外写任何东西：清单存在 `localStorage` 的 `dsh-closed-workspaces.v1`。

### 安装

```sh
dsh plugin --profile <profile> add dsh-closed-workspaces
```

或在应用里 **插件 → 添加插件**，输入 `dsh-closed-workspaces`。

### 兼容性

- DSH `^0.3.0-rc.1`（`engines.dsh` 已声明）。
- Web 与桌面端（共用同一个 Web 客户端）。
- 零依赖、零构建、无安装期脚本。

### 已知限制

- 清单按浏览器来源保存。换浏览器或清掉站点数据后，工作区会显示为未关闭——会话本身从没被动过，所以什么都没丢。
- 工作区关闭期间，它的会话只在侧边栏层面被当作已归档。内置的「只看归档」筛选可能列出它们，但那里的「取消归档」不影响本插件的清单，请用 **已关闭的工作区 → 恢复**。
- 不要和 `dsh-workspace-hide` 同时装：两者都包装同一个 `workspaces` 快照，会重复过滤。

### 卸载

先恢复所有工作区（或清掉 `dsh-closed-workspaces.v1`）。移除插件会还原未被改动的侧边栏模型，仍标记为关闭的工作区会直接重新出现。
