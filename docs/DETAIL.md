# Closed workspaces

Close a workspace you are not working on right now, and bring it back later. It behaves like closing a project in an IDE: the entry leaves the sidebar, nothing on disk changes.

## What it does

- **Right-click a workspace** in the sidebar and choose **Close workspace**. The row disappears from the sidebar immediately.
- Its sessions go with it. They do **not** spill into the "Ungrouped" bucket, which is what happens when a workspace is removed with the built-in Delete action.
- A **Closed workspaces** entry appears at the foot of the sidebar. It opens a page listing every closed workspace with its path, session count and close time.
- **Restore** puts the workspace back where it was, with its sessions, order and title unchanged.
- The same list is also available in **Settings → Closed workspaces**.

## What it never does

- It does not delete the workspace, the folder, the files, or any session.
- It does not archive your sessions on the Host. Closing and restoring are a pure display overlay on the sidebar's workspace list, so both are instant and always reversible.
- It writes nothing outside this browser: the closed list lives in `localStorage` under `dsh-closed-workspaces.v1`.

## Limitations

- The closed list is per browser origin. Another browser, or a cleared site-data store, sees the workspaces as open again — the sessions were never touched, so nothing is lost.
- While a workspace is closed, its sessions are treated as archived for the sidebar only. Opening the "Archived only" filter may list them, but the built-in Unarchive there does not affect this plugin's closed list; use **Closed workspaces → Restore** instead.
- Do not run this alongside `dsh-workspace-hide`: both wrap the same `workspaces` snapshot and would filter it twice.

## Uninstalling

Restore every workspace first (or clear the `dsh-closed-workspaces.v1` key). Removing the plugin restores the untouched sidebar model, so any workspace still marked closed simply reappears.
