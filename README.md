# dsh-closed-workspaces

Tuck a workspace away when you are not working on it, and bring it back later. Closing works like closing a project in an IDE: the entry leaves the sidebar, nothing on disk changes.

[中文说明](#中文)

## What it does

- **Right-click a workspace** in the sidebar and choose **Close workspace**. The row disappears immediately.
- Its sessions go with it — they do **not** spill into the "Ungrouped" bucket, which is what happens when a workspace is removed with the built-in Delete action.
- A **Closed workspaces** entry appears at the foot of the sidebar. It opens a page listing every closed workspace with its path, session count and close time.
- **Restore** puts the workspace back with its sessions, order and title unchanged. Restoring several at once is undoable.
- **Re-adding a closed folder** with DSH's normal "Add workspace" flow reopens it automatically with its existing sessions; a failed add keeps the closed entry.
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

- DSH `>=0.2.2-0 <0.5.0-0`, segmented by minor (`>=0.2.2-0 <0.2.3-0 || >=0.2.3-0 <0.3.0-0 || >=0.3.0-0 <0.4.0-0 || >=0.4.0-0 <0.5.0-0`). The segmentation is deliberate: a semver range only matches prereleases of the same `major.minor.patch` as one of its comparators, so a plain `>=0.2.2-rc.1 <0.5.0` would reject prereleases from later patch and minor versions.
- Verified plugin composition, Web startup, boot-graph inclusion and client-bundle serving on DSH 0.2.2-rc.5, 0.3.0-rc.2 and 0.3.0-rc.4. The API contract check passes on 0.4.0-rc.1.
- Web and Desktop (both use the same web client).
- No dependencies, no build step, no install scripts.

## Limitations

- The closed list is per browser origin. Another browser, or a cleared site-data store, sees the workspaces as open again — the sessions were never touched, so nothing is lost.
- While a workspace is closed, its sessions are removed from the sidebar's session list only. The built-in "Archived only" filter is unaffected, and the Archive page still shows them as open; that is the trade-off that keeps close/restore instant and reversible.
- Do not run this alongside `dsh-workspace-hide`: both wrap the same `workspaces` snapshot and would filter it twice.

## Uninstalling

Restore every workspace first (or clear the `dsh-closed-workspaces.v1` key). Removing the plugin restores the untouched sidebar model, so any workspace still marked closed simply reappears.

## Development

The browser half is a hand-written `__ModuleLoader__` factory in `client.js`; the host half (`index.js`) is intentionally empty. No bundler is involved.

```sh
node --check client.js
node test/offline-check.mjs   # 85 assertions against a stubbed shell
```

The offline check stubs the module loader, React and a Cordis context, runs the real `apply()`, and exercises close/restore, re-adding closed folders, the Settings switch, and the undo paths.

`test/dsh-contract.mjs` is a different kind of check: it installs a real `@deepseek-ai/dsh` release and asserts that every DSH surface the plugin touches still exists. That is what catches a DSH change before a user does.

```sh
node test/dsh-contract.mjs              # latest DSH on npm
node test/dsh-contract.mjs 0.4.0-rc.1    # one exact version
```

CI runs both on every push, plus the contract check daily against the latest DSH release. Releases are published by pushing a `v*` tag. See [MAINTENANCE.md](MAINTENANCE.md) for what to do when the contract check fails.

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
- **重新添加已关闭的文件夹**时，DSH 原生添加流程会自动恢复它和原有会话；添加失败则保留关闭记录。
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

- DSH `>=0.2.2-0 <0.5.0-0`，按小版本分段声明。分段是必要的：semver 只匹配与某个比较器相同 `major.minor.patch` 的预发布版本，写成 `>=0.2.2-rc.1 <0.5.0` 会拒绝后续补丁和小版本的预发布版。
- 已在 DSH 0.2.2-rc.5、0.3.0-rc.2 和 0.3.0-rc.4 上验证插件加载流程（编入配置树、Web 服务启动、启动图包含该条目、客户端 bundle 可正常下载）；0.4.0-rc.1 的插件 API 契约检查通过。
- Web 与桌面端（共用同一个 Web 客户端）。
- 零依赖、零构建、无安装期脚本。

### 已知限制

- 清单按浏览器来源保存。换浏览器或清掉站点数据后，工作区会显示为未关闭——会话本身从没被动过，所以什么都没丢。
- 工作区关闭期间，它的会话只是从侧边栏的会话列表里移除。内置的「只看归档」筛选不受影响，「归档」页仍显示它们为未归档；这是让关闭/恢复保持瞬时且可逆的代价。
- 不要和 `dsh-workspace-hide` 同时装：两者都包装同一个 `workspaces` 快照，会重复过滤。

### 卸载

先恢复所有工作区（或清掉 `dsh-closed-workspaces.v1`）。移除插件会还原未被改动的侧边栏模型，仍标记为关闭的工作区会直接重新出现。

### 开发

浏览器半边是 `client.js` 里手写的 `__ModuleLoader__` 工厂；宿主半边（`index.js`）故意留空。不涉及任何打包工具。

```sh
node --check client.js
node test/offline-check.mjs   # 85 项断言，桩化外壳
node test/dsh-contract.mjs    # 用真实 DSH 包检查依赖的 API
```

离线测试桩化模块加载器、React 和 Cordis 上下文，跑真实的 `apply()`，覆盖关闭/恢复、重新添加已关闭目录、设置开关和撤销路径。

契约测试是另一类检查：它安装真实的 `@deepseek-ai/dsh` 包，断言插件依赖的每个 DSH 接口仍然存在——这是在用户之前发现 DSH 变更的手段。

CI 在每次 push 时跑这两类测试，并每天对最新 DSH 发布跑一次契约检查。发布方式：推送 `v*` 标签。契约检查失败时该怎么做，见 [MAINTENANCE.md](MAINTENANCE.md)。
