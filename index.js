/**
 * Host half of dsh-task-popup.
 *
 * This plugin is client-only: completion detection, the bottom-right card and the
 * system notification all live in `client.js`. The Loader still needs a Host row,
 * so this module exports an empty `apply()` and touches no service.
 *
 * If a future version needs Host work (for example exact turn/end reasons), every
 * `ctx.X` it uses must be declared here as `export const inject = ['X']`; a missing
 * declaration throws inside Cordis and can take the whole Host process down.
 */
export function apply() {}
