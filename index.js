/**
 * dsh-closed-workspaces — host half.
 *
 * Intentionally empty: every behaviour (the context-menu action, the sidebar
 * footer entry, the "closed workspaces" page and the Settings section) lives in
 * client.js. The host row exists so the Web client discovers and loads the
 * browser half.
 */

export const name = 'dsh-closed-workspaces'

export const inject = []

export function apply() {
  // No host-side behaviour: the feature is a client-side display layer.
}
