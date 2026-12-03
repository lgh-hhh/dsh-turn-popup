/**
 * Offline smoke test — runs without installing anything.
 *
 * Host half:
 *   1. exports apply(); every `ctx.*` it touches is declared in `inject`
 *   2. apply() on a broken ctx never throws
 *
 * Client half:
 *   3. loads through __ModuleLoader__ with the right id
 *   4. factory returns { apply, inject }; every `ctx.*` is declared
 *   5. apply() registers exactly shell.overlay + settings.section
 *   6. apply(null / {}) and throwing slots never escape
 *   7. pure policy functions cover the gating matrix
 *
 * Manifest:
 *   8. patch, exports, locales, icon and detail document exist and parse
 *
 * Run with: node scripts/smoke.mjs
 */
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const ok = []

/* ------------------------------------------------------------------ helpers */

const CORDIS_BUILTINS = new Set([
  'effect', 'on', 'inject', 'get', 'set', 'logger', 'emit', 'bail', 'waterfall',
  'parallel', 'scope', 'plugin', 'root', 'fiber', 'runtime', 'reflect', 'registry',
  'extend', 'isolate',
])

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
}

function servicesUsedIn(source) {
  const used = new Set()
  for (const match of stripComments(source).matchAll(/\bctx\.([A-Za-z_$][\w$]*)/g)) {
    if (!CORDIS_BUILTINS.has(match[1])) used.add(match[1])
  }
  return used
}

function fakeReact() {
  class Component {
    constructor(props) {
      this.props = props
      this.state = {}
    }
  }
  return {
    createElement: () => null,
    Component,
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useEffect: () => {},
    useRef: (value) => ({ current: value }),
  }
}

/* -------------------------------------------------------------------- host */

const host = await import(new URL('index.js', root))
assert.equal(typeof host.apply, 'function', 'host must export apply()')

{
  const source = await readFile(new URL('index.js', root), 'utf8')
  const used = servicesUsedIn(source)
  const declared = new Set(host.inject || [])
  for (const service of used) {
    assert.ok(
      declared.has(service),
      `host uses ctx.${service} but does not export it in inject (Cordis throws at startup; try/catch does not help)`,
    )
  }
  ok.push(`host: every ctx.* service is declared in inject (${[...used].join(', ') || 'none'})`)
}

{
  host.apply({})
  host.apply(null)
  ok.push('host: apply() on a broken ctx never throws')
}

/* ------------------------------------------------------------------ client */

let captured = null
const storage = new Map()
globalThis.localStorage = {
  getItem: (key) => (storage.has(key) ? storage.get(key) : null),
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
}
globalThis.window = {
  __ModuleLoader__: {
    load(definition) {
      captured = definition
    },
  },
  addEventListener() {},
  removeEventListener() {},
  focus() {},
  AudioContext: undefined,
  webkitAudioContext: undefined,
}
globalThis.document = {
  visibilityState: 'visible',
  hasFocus: () => true,
}

await import(new URL('client.js', root))
assert.ok(captured, 'client.js must call __ModuleLoader__.load')
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
assert.equal(captured.id, pkg.name, 'client loader id must equal the package name')
ok.push('client: loader id matches the package name')

const mod = captured.factory((name) => {
  if (name === 'react') return fakeReact()
  throw new Error(`unexpected require(${JSON.stringify(name)})`)
})

assert.equal(typeof mod.apply, 'function', 'client must export apply')
assert.deepEqual(mod.inject, ['slots', 'locale'], 'client inject must list service names')
ok.push('client: factory returns apply + inject service names')

{
  const source = await readFile(new URL('client.js', root), 'utf8')
  const used = servicesUsedIn(source)
  const declared = new Set(mod.inject || [])
  for (const service of used) {
    assert.ok(
      declared.has(service),
      `client uses ctx.${service} but does not declare it in inject (service name, not package name)`,
    )
  }
  ok.push(`client: every ctx.* service is declared in inject (${[...used].join(', ') || 'none'})`)
}

{
  const registrations = []
  const ctx = {
    locale: {
      bind: () => (key) => key,
      register: () => () => {},
    },
    slots: {
      inject(_key, callback) {
        return callback()
      },
      register(options, component) {
        registrations.push({ options, component })
        return () => {}
      },
    },
    effect(setup) {
      setup()
      return () => {}
    },
  }
  mod.apply(ctx)
  const names = registrations.map((entry) => entry.options.name).sort()
  assert.deepEqual(names, ['settings.section', 'shell.overlay'])
  assert.ok(registrations.every((entry) => typeof entry.component === 'function'))
  assert.ok(
    registrations.every(
      (entry) => typeof entry.options.id === 'string' && entry.options.id.length > 0,
    ),
  )
  ok.push('client: registers shell.overlay + settings.section with components')
}

{
  const warn = console.warn
  console.warn = () => {}
  try {
    mod.apply({})
    mod.apply(null)
    mod.apply({
      locale: { bind: () => (key) => key, register: () => () => {} },
      slots: {
        inject() {
          throw new Error('boom')
        },
        register() {
          return () => {}
        },
      },
      effect(setup) {
        setup()
        return () => {}
      },
    })
  } finally {
    console.warn = warn
  }
  ok.push('client: registration failures are contained')
}

/* --------------------------------------------------------------- pure policy */

const {
  DEFAULTS,
  normalizeConfig,
  decide,
  formatDuration,
  parseClock,
  inDnd,
  isSubagent,
  currentSessionId,
  isWatched,
} = mod.__test

assert.deepEqual(normalizeConfig(null), DEFAULTS)
assert.equal(DEFAULTS.notifyPending, true)
assert.equal(normalizeConfig({ mode: 'bogus' }).mode, 'background')
assert.equal(normalizeConfig({ volume: 999 }).volume, 100)
assert.equal(normalizeConfig({ maxStack: 99 }).maxStack, 5)
assert.equal(normalizeConfig({ mergeMs: 999999 }).mergeMs, 10000)
assert.equal(normalizeConfig({ enabled: 'yes' }).enabled, true)
ok.push('config: defaults merge and invalid values clamp')

assert.equal(formatDuration(1000, 'en'), '1s')
assert.equal(formatDuration(65000, 'en'), '1m 5s')
assert.equal(formatDuration(3600000, 'en'), '1h')
assert.equal(formatDuration(1000, 'zh'), '1 秒')
assert.equal(formatDuration(65000, 'zh'), '1 分 5 秒')
assert.equal(formatDuration(Number.NaN), '')
ok.push('formatDuration: seconds, minutes, hours (en/zh)')

assert.equal(parseClock('22:00'), 1320)
assert.equal(parseClock('7:05'), 425)
assert.equal(parseClock('25:00'), null)
assert.equal(inDnd({ dndStart: '22:00', dndEnd: '08:00' }, new Date(2026, 0, 1, 23, 30)), true)
assert.equal(inDnd({ dndStart: '22:00', dndEnd: '08:00' }, new Date(2026, 0, 1, 7, 30)), true)
assert.equal(inDnd({ dndStart: '22:00', dndEnd: '08:00' }, new Date(2026, 0, 1, 12, 0)), false)
assert.equal(inDnd({ dndStart: '09:00', dndEnd: '09:00' }, new Date(2026, 0, 1, 9, 30)), false)
ok.push('quiet hours: overnight range and invalid input')

assert.equal(isSubagent({ origin: 'subagent' }), true)
assert.equal(isSubagent({ parentSessionId: 'p' }), true)
assert.equal(isSubagent({ origin: 'user' }), false)
assert.equal(
  currentSessionId({
    a: { retainedBy: { mainView: 0 } },
    b: { retainedBy: { mainView: 1 } },
  }),
  'b',
)
ok.push('session helpers: subagent and current session')

const base = { ...DEFAULTS }
const states = {
  backgroundWatched: decide(base, { watched: true, isCurrent: true, systemAvailable: true }),
  backgroundAway: decide(base, { watched: false, isCurrent: true, systemAvailable: true }),
  backgroundAwayNoSystem: decide(base, {
    watched: false,
    isCurrent: true,
    systemAvailable: false,
  }),
  smartOther: decide({ ...base, mode: 'smart' }, {
    watched: true,
    isCurrent: false,
    systemAvailable: true,
  }),
  smartCurrent: decide({ ...base, mode: 'smart' }, {
    watched: true,
    isCurrent: true,
    systemAvailable: true,
  }),
  alwaysWatched: decide({ ...base, mode: 'always' }, {
    watched: true,
    isCurrent: true,
    systemAvailable: true,
  }),
  dnd: decide(base, { watched: false, isCurrent: true, systemAvailable: true, dnd: true }),
  disabled: decide({ ...base, enabled: false }, {
    watched: false,
    isCurrent: true,
    systemAvailable: true,
  }),
}
assert.deepEqual(states.backgroundWatched, { card: false, system: false })
assert.deepEqual(states.backgroundAway, { card: false, system: true })
assert.deepEqual(states.backgroundAwayNoSystem, { card: true, system: false })
assert.deepEqual(states.smartOther, { card: true, system: false })
assert.deepEqual(states.smartCurrent, { card: false, system: false })
assert.deepEqual(states.alwaysWatched, { card: true, system: false })
assert.deepEqual(states.dnd, { card: false, system: false })
assert.deepEqual(states.disabled, { card: false, system: false })
ok.push('decide: background / smart / always / dnd / disabled matrix')

globalThis.document.visibilityState = 'hidden'
assert.equal(isWatched(), false)
globalThis.document.visibilityState = 'visible'
globalThis.document.hasFocus = () => false
assert.equal(isWatched(), false)
globalThis.document.hasFocus = () => true
assert.equal(isWatched(), true)
ok.push('isWatched: visibility + focus')

/* ----------------------------------------------------------------- manifest */

{
  const manifest = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
  assert.equal(manifest.name, 'dsh-turn-popup')
  assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(manifest.dsh.client.platform, 'web')
  assert.ok(manifest.exports['./client'])
  assert.ok(manifest.exports['./locale/*.json'])
  assert.ok(manifest.exports['./icon'])

  const patch = await readFile(new URL('cordis.patch.yml', root), 'utf8')
  assert.match(patch, /id:\s*turn-popup/)
  assert.match(patch, /name:\s*dsh-turn-popup/)

  for (const locale of ['zh', 'en']) {
    const dict = JSON.parse(await readFile(new URL(`locale/${locale}.json`, root), 'utf8'))
    assert.ok(dict.meta.title)
    assert.ok(dict.meta.description)
    assert.ok(dict.meta.detail)
    await readFile(new URL(dict.meta.detail, root), 'utf8')
  }

  const icon = await readFile(new URL('icon.svg', root), 'utf8')
  assert.match(icon, /^<svg[\s>]/)
  await readFile(new URL('docs/preview.svg', root), 'utf8')
  ok.push('manifest: patch, exports, locale metadata, icon and detail document')
}

console.log(`\nsmoke ok (${ok.length} checks)\n${rootDir}`)
for (const line of ok) console.log(`  ✓ ${line}`)
