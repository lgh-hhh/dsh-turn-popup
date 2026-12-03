/**
 * dsh-task-popup — client half.
 *
 * A completion reminder for DeepSeek Harness. The Host half is a no-op; everything
 * lives here so the plugin can never take down the Host process:
 *
 * - detects a root session's `running: true -> false` edge from the standard slot
 *   prop `useSessionStatus` (falling back to "no data" when a host lacks it);
 * - shows a bottom-right card in the `shell.overlay` slot;
 * - shows a Windows system notification through the renderer `Notification` API
 *   when the window is not being watched (DSH Desktop grants non-media permissions);
 * - opens the finished session when the card or the notification is clicked;
 * - adds a `settings.section` page for switches, quiet hours and tests.
 *
 * Crash-safety rules (AGENTS.md): client `inject` lists service names; no package
 * imports beyond `react`; every registration is wrapped; each slot entry is inside
 * an ErrorBoundary; resources are released through `ctx.effect`.
 */
window.__ModuleLoader__.load({
  id: 'dsh-turn-popup',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'task-popup'
    const CONFIG_KEY = 'dsh-task-popup:config:v1'
    const LEADER_KEY = 'dsh-task-popup:leader:v1'
    const LEADER_TTL = 15000
    const LEADER_BEAT = 5000

    /* ------------------------------------------------------------------ copy */

    const zh = {
      'section.label': '完成提醒',
      'section.title': '完成提醒',
      'section.intro': '对话或任务一轮结束时提醒你。默认只在 DSH 不在前台时弹系统通知；点击可回到对应会话。',
      'row.enabled': '启用完成提醒',
      'row.enabledHint': '关闭后不弹卡片、不发通知、不响。',
      'row.mode': '提醒时机',
      'row.modeHint': '「仅后台」最接近 WorkBuddy：前台盯着看时不打扰。',
      'mode.background': '仅后台',
      'mode.smart': '智能',
      'mode.always': '总是',
      'row.system': '系统通知',
      'row.systemHint': '窗口失焦或最小化时用 Windows 通知提醒。',
      'row.card': '应用内卡片',
      'row.cardHint': '在 DSH 右下角显示卡片；窗口最小化时看不到。',
      'row.pending': '授权 / 提问提醒',
      'row.pendingHint': '需要你批准工具、回答提问或确认方案时也提醒。',
      'pending.approval': '需要你的授权',
      'pending.question': '需要你的回答',
      'pending.plan': '需要你确认方案',
      'pending.click': '点击回到会话',
      'row.permission': '通知权限',
      'permission.granted': '已授权',
      'permission.default': '未授权（需要点一次授权）',
      'permission.denied': '已拒绝（去系统设置里允许通知）',
      'permission.unsupported': '当前环境不支持',
      'btn.requestPermission': '请求权限',
      'btn.testCard': '测试卡片',
      'btn.testSystem': '测试系统通知',
      'btn.testSound': '试听',
      'btn.reset': '恢复默认',
      'row.sound': '提示音',
      'row.soundHint': '系统通知默认使用 Windows 自带提示音；开启后改用插件提示音，并把系统通知静音以避免双响。',
      'row.volume': '音量',
      'row.dnd': '免打扰时段',
      'row.dndHint': '留空即关闭；支持跨午夜（例如 22:00 到 08:00）。',
      'row.autoDismiss': '卡片停留',
      'row.maxStack': '最多卡片数',
      'row.merge': '合并窗口',
      'row.minRun': '最短运行时长',
      'row.minRunHint': '短于该时长的回合不提醒，0 表示不限制。',
      'row.privacy': '隐私模式',
      'row.privacyHint': '系统通知只显示「有会话完成」，不带标题。',
      'unit.ms': '毫秒',
      'unit.seconds': '秒',
      'unit.count': '条',
      'toast.open': '打开',
      'toast.close': '关闭提醒',
      'toast.done': '本轮已结束',
      'toast.many': '{count} 个会话已完成',
      'toast.manyMeta': '{count} 个会话已完成一轮',
      'toast.duration': '用时 {duration}',
      'toast.testTitle': '完成提醒测试',
      'label.unknown': '未命名会话',
      'region.label': '完成提醒',
      'notif.title': '{title}',
      'notif.body': '本轮已完成 · 用时 {duration} · 点击回到会话',
      'notif.privacyTitle': '有会话完成了',
      'notif.privacyBody': '点击回到 DSH',
      'notif.aggregateTitle': '{count} 个会话已完成',
      'notif.aggregateBody': '{names} · 点击回到 DSH',
      'notif.pendingPrivacyTitle': '有会话需要你处理',
      'notif.pendingPrivacyBody': '点击回到 DSH',
      'note.tip': '提示：系统通知需要 Windows 允许 DSH 发通知；专注助手可能会把横幅收起。',
    }

    const en = {
      'section.label': 'Completion popup',
      'section.title': 'Completion popup',
      'section.intro': 'Get a reminder when a conversation or task finishes a turn. By default it notifies only while DSH is not in front; click to return to that session.',
      'row.enabled': 'Enable reminders',
      'row.enabledHint': 'When off, no card, notification, or sound is produced.',
      'row.mode': 'When to remind',
      'row.modeHint': 'Background only matches WorkBuddy: no interruption while you are watching.',
      'mode.background': 'Background only',
      'mode.smart': 'Smart',
      'mode.always': 'Always',
      'row.system': 'System notifications',
      'row.systemHint': 'Use a Windows notification when the window is unfocused or minimized.',
      'row.card': 'In-app cards',
      'row.cardHint': 'Show a bottom-right card inside DSH; invisible while minimized.',
      'row.pending': 'Approval / question reminders',
      'row.pendingHint': 'Also remind when a tool needs approval, a question waits, or a plan needs review.',
      'pending.approval': 'Approval needed',
      'pending.question': 'Answer needed',
      'pending.plan': 'Plan review needed',
      'pending.click': 'Click to return',
      'row.permission': 'Notification permission',
      'permission.granted': 'Granted',
      'permission.default': 'Not granted (needs one click)',
      'permission.denied': 'Denied (allow notifications in system settings)',
      'permission.unsupported': 'Not supported here',
      'btn.requestPermission': 'Request permission',
      'btn.testCard': 'Test card',
      'btn.testSystem': 'Test system notification',
      'btn.testSound': 'Preview sound',
      'btn.reset': 'Restore defaults',
      'row.sound': 'Sound',
      'row.soundHint': 'System notifications use the Windows sound by default; enabling this plays the plugin chime and silences the system toast to avoid a double sound.',
      'row.volume': 'Volume',
      'row.dnd': 'Quiet hours',
      'row.dndHint': 'Leave empty to disable; overnight ranges such as 22:00 to 08:00 are supported.',
      'row.autoDismiss': 'Card duration',
      'row.maxStack': 'Max cards',
      'row.merge': 'Merge window',
      'row.minRun': 'Minimum run time',
      'row.minRunHint': 'Turns shorter than this are ignored; 0 disables the limit.',
      'row.privacy': 'Privacy mode',
      'row.privacyHint': 'System notifications say only that a session finished; no title.',
      'unit.ms': 'ms',
      'unit.seconds': 's',
      'unit.count': 'cards',
      'toast.open': 'Open',
      'toast.close': 'Dismiss reminder',
      'toast.done': 'Turn finished',
      'toast.many': '{count} sessions finished',
      'toast.manyMeta': '{count} sessions finished a turn',
      'toast.duration': 'took {duration}',
      'toast.testTitle': 'Completion popup test',
      'label.unknown': 'Untitled session',
      'region.label': 'Completion reminders',
      'notif.title': '{title}',
      'notif.body': 'Turn finished · took {duration} · click to return',
      'notif.privacyTitle': 'A session finished',
      'notif.privacyBody': 'Click to return to DSH',
      'notif.aggregateTitle': '{count} sessions finished',
      'notif.aggregateBody': '{names} · click to return to DSH',
      'notif.pendingPrivacyTitle': 'A session needs you',
      'notif.pendingPrivacyBody': 'Click to return to DSH',
      'note.tip': 'Tip: Windows must allow notifications for DSH; Focus Assist may suppress the banner.',
    }

    /* ---------------------------------------------------------------- config */

    const DEFAULTS = {
      enabled: true,
      mode: 'background',
      systemNotification: true,
      inAppCard: true,
      notifyPending: true,
      sound: false,
      volume: 50,
      dndStart: '',
      dndEnd: '',
      autoDismissMs: 8000,
      maxStack: 3,
      mergeMs: 2500,
      minRunMs: 0,
      privacy: false,
    }

    function clamp(value, min, max) {
      const n = Number(value)
      if (!Number.isFinite(n)) return min
      return Math.min(max, Math.max(min, Math.round(n)))
    }

    function storageGet(key) {
      try {
        return typeof localStorage === 'undefined' ? null : localStorage.getItem(key)
      } catch {
        return null
      }
    }

    function storageSet(key, value) {
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(key, value)
      } catch {
        /* storage may be unavailable in a sandboxed page */
      }
    }

    function normalizeConfig(raw) {
      const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
      const cfg = {}
      for (const [key, fallback] of Object.entries(DEFAULTS)) {
        const value = source[key]
        if (typeof fallback === 'boolean') cfg[key] = typeof value === 'boolean' ? value : fallback
        else if (typeof fallback === 'number') cfg[key] = Number.isFinite(value) ? value : fallback
        else cfg[key] = typeof value === 'string' ? value : fallback
      }
      cfg.mode = ['background', 'smart', 'always'].includes(cfg.mode) ? cfg.mode : DEFAULTS.mode
      cfg.volume = clamp(cfg.volume, 0, 100)
      cfg.maxStack = clamp(cfg.maxStack, 1, 5)
      cfg.mergeMs = clamp(cfg.mergeMs, 0, 10000)
      cfg.minRunMs = clamp(cfg.minRunMs, 0, 600000)
      cfg.autoDismissMs = clamp(cfg.autoDismissMs, 0, 30000)
      return cfg
    }

    function loadConfig() {
      try {
        const raw = storageGet(CONFIG_KEY)
        return normalizeConfig(raw ? JSON.parse(raw) : null)
      } catch {
        return { ...DEFAULTS }
      }
    }

    let currentConfig = loadConfig()
    const configListeners = new Set()

    function emitConfig() {
      for (const listener of configListeners) {
        try {
          listener()
        } catch {
          /* never let a listener break the others */
        }
      }
    }

    const configStore = {
      get() {
        return currentConfig
      },
      set(patch) {
        currentConfig = normalizeConfig({ ...currentConfig, ...patch })
        storageSet(CONFIG_KEY, JSON.stringify(currentConfig))
        emitConfig()
      },
      reset() {
        currentConfig = { ...DEFAULTS }
        storageSet(CONFIG_KEY, JSON.stringify(currentConfig))
        emitConfig()
      },
      subscribe(listener) {
        configListeners.add(listener)
        return () => configListeners.delete(listener)
      },
    }

    function useConfig() {
      const [cfg, setCfg] = React.useState(configStore.get)
      React.useEffect(() => configStore.subscribe(() => setCfg(configStore.get())), [])
      return cfg
    }

    /* ----------------------------------------------------------- pure policy */

    function isWatched() {
      try {
        if (typeof document === 'undefined') return true
        return document.visibilityState === 'visible' && document.hasFocus()
      } catch {
        return true
      }
    }

    function currentSessionId(byId) {
      try {
        for (const [id, summary] of Object.entries(byId || {})) {
          if ((summary?.retainedBy?.mainView ?? 0) > 0) return id
        }
      } catch {
        /* malformed snapshot */
      }
      return undefined
    }

    function isSubagent(summary) {
      if (!summary || typeof summary !== 'object') return false
      return summary.origin === 'subagent' || summary.parentSessionId != null
    }

    function formatDuration(ms, lang) {
      if (!Number.isFinite(ms) || ms < 0) return ''
      const locale = String(lang || '').toLowerCase()
      const zh = locale.indexOf('zh') === 0
      const seconds = Math.round(ms / 1000)
      if (seconds < 60) return zh ? `${seconds} 秒` : `${seconds}s`
      const minutes = Math.floor(seconds / 60)
      const rest = seconds % 60
      if (minutes < 60) {
        if (zh) return rest ? `${minutes} 分 ${rest} 秒` : `${minutes} 分`
        return rest ? `${minutes}m ${rest}s` : `${minutes}m`
      }
      const hours = Math.floor(minutes / 60)
      const minuteRest = minutes % 60
      if (zh) return minuteRest ? `${hours} 小时 ${minuteRest} 分` : `${hours} 小时`
      return minuteRest ? `${hours}h ${minuteRest}m` : `${hours}h`
    }

    function currentLang() {
      try {
        const lang = document.documentElement && document.documentElement.lang
        if (typeof lang === 'string' && lang !== '') return lang
      } catch {
        /* no document (tests) */
      }
      return 'zh'
    }

    function parseClock(text) {
      if (typeof text !== 'string') return null
      const match = text.trim().match(/^(\d{1,2}):(\d{2})$/)
      if (!match) return null
      const hours = Number(match[1])
      const minutes = Number(match[2])
      if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null
      return hours * 60 + minutes
    }

    function inDnd(cfg, now) {
      const start = parseClock(cfg?.dndStart)
      const end = parseClock(cfg?.dndEnd)
      if (start === null || end === null || start === end) return false
      const date = now instanceof Date ? now : new Date()
      const current = date.getHours() * 60 + date.getMinutes()
      return start < end ? current >= start && current < end : current >= start || current < end
    }

    function systemAvailable() {
      try {
        return typeof Notification === 'function' && Notification.permission === 'granted'
      } catch {
        return false
      }
    }

    /**
     * Decide which channels a finished turn may use.
     * Pure so smoke tests cover every branch without a DOM.
     */
    function decide(cfg, state) {
      if (!cfg || cfg.enabled !== true) return { card: false, system: false }
      const watched = state?.watched === true
      const isCurrent = state?.isCurrent === true
      const allowed =
        cfg.mode === 'always' ? true : cfg.mode === 'smart' ? !watched || !isCurrent : !watched
      if (!allowed) return { card: false, system: false }
      if (state?.dnd === true) return { card: false, system: false }
      if (watched) return { card: cfg.inAppCard === true, system: false }
      const system = cfg.systemNotification === true && state?.systemAvailable === true
      // A background completion with no usable system notification falls back to a
      // card, which is still there when the user returns to the window.
      return { card: cfg.inAppCard === true && !system, system }
    }

    /* ------------------------------------------------------------ test bus */

    const testListeners = new Set()
    let pendingTest = null

    function subscribeTest(listener) {
      testListeners.add(listener)
      return () => testListeners.delete(listener)
    }

    function consumePendingTest() {
      const kind = pendingTest
      pendingTest = null
      return kind
    }

    function emitTest(kind) {
      if (testListeners.size === 0) {
        // Settings is a separate route and may not mount shell.overlay. Keep the
        // request so the card appears as soon as the user returns to a conversation.
        pendingTest = kind
        return
      }
      for (const listener of testListeners) {
        try {
          listener(kind)
        } catch {
          /* a test listener must not break the page */
        }
      }
    }

    /* ---------------------------------------------------------------- sound */

    let audioContext = null

    function ensureAudio() {
      try {
        const Ctor =
          typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : undefined
        if (!Ctor) return null
        if (!audioContext) audioContext = new Ctor()
        if (audioContext.state === 'suspended') void audioContext.resume()
        return audioContext
      } catch {
        return null
      }
    }

    function playChime(volume) {
      const audio = ensureAudio()
      if (!audio) return
      try {
        const now = audio.currentTime
        const master = audio.createGain()
        master.gain.value = Math.max(0, Math.min(1, Number(volume) / 100)) * 0.14
        master.connect(audio.destination)
        const notes = [
          { at: 0, freq: 880, length: 0.18 },
          { at: 0.16, freq: 1174.66, length: 0.24 },
        ]
        for (const note of notes) {
          const osc = audio.createOscillator()
          const gain = audio.createGain()
          osc.type = 'sine'
          osc.frequency.setValueAtTime(note.freq, now + note.at)
          gain.gain.setValueAtTime(0.0001, now + note.at)
          gain.gain.exponentialRampToValueAtTime(0.9, now + note.at + 0.02)
          gain.gain.exponentialRampToValueAtTime(0.0001, now + note.at + note.length)
          osc.connect(gain)
          gain.connect(master)
          osc.start(now + note.at)
          osc.stop(now + note.at + note.length + 0.05)
        }
      } catch {
        /* audio is best effort */
      }
    }

    /* ----------------------------------------------------------- leadership */

    const LEADER_ID = Math.random().toString(36).slice(2)

    function readLeader() {
      try {
        const raw = storageGet(LEADER_KEY)
        const parsed = raw ? JSON.parse(raw) : null
        return parsed && typeof parsed.id === 'string' ? parsed : null
      } catch {
        return null
      }
    }

    function claimLeader() {
      const now = Date.now()
      const current = readLeader()
      if (!current || current.id === LEADER_ID || now - Number(current.ts || 0) > LEADER_TTL) {
        storageSet(LEADER_KEY, JSON.stringify({ id: LEADER_ID, ts: now }))
        return true
      }
      return false
    }

    /* --------------------------------------------------------- notifications */

    const openNotifications = new Map()

    function closeNotification(key) {
      const note = openNotifications.get(key)
      if (!note) return
      try {
        note.close()
      } catch {
        /* already closed */
      }
      openNotifications.delete(key)
    }

    function closeAllNotifications() {
      for (const key of [...openNotifications.keys()]) closeNotification(key)
    }

    function activateWindow() {
      try {
        window.focus()
      } catch {
        /* focus can be denied */
      }
      // A second try after the notification click settles raises the window on some
      // Electron/Windows combinations where the first focus call is ignored.
      try {
        setTimeout(() => {
          try {
            window.focus()
          } catch {
            /* ignore */
          }
        }, 120)
      } catch {
        /* ignore */
      }
    }

    function openSession(ctx, sessionId) {
      if (!sessionId) {
        activateWindow()
        return
      }
      activateWindow()
      try {
        const workspace = ctx && typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : undefined
        if (workspace && typeof workspace.openSession === 'function') workspace.openSession(sessionId)
      } catch {
        /* archived or unknown session */
      }
      activateWindow()
    }

    function showSystemNotification(ctx, cfg, t, item) {
      try {
        if (typeof Notification !== 'function') return false
        if (Notification.permission !== 'granted') return false
        const first = Array.isArray(item.sessionIds) ? item.sessionIds[0] : undefined
        const count = Number(item.count) || 1
        const name =
          count > 1 ? t('toast.many', { count }) : String(item.title || t('label.unknown'))
        let title
        let body
        if (item.pendingTitle) {
          title = cfg.privacy ? t('notif.pendingPrivacyTitle') : item.pendingTitle
          body = cfg.privacy ? t('notif.pendingPrivacyBody') : item.pendingBody
        } else if (cfg.privacy) {
          title = t('notif.privacyTitle')
          body = t('notif.privacyBody')
        } else if (count > 1) {
          title = t('notif.aggregateTitle', { count })
          const names = Array.isArray(item.items)
            ? item.items.map((entry) => entry.title).slice(0, 2).join(' · ')
            : name
          body = t('notif.aggregateBody', { names })
        } else {
          title = t('notif.title', { title: name })
          body = t('notif.body', {
            duration: item.durationMs ? formatDuration(item.durationMs, currentLang()) : '—',
          })
        }
        const key = item.pendingTitle
          ? `p:${first || 'any'}`
          : count === 1 && first
            ? `s:${first}`
            : 'aggregate'
        closeNotification(key)
        // The system toast carries the Windows sound unless the plugin plays its own
        // chime; never both.
        const notification = new Notification(title, { body, silent: cfg.sound === true })
        openNotifications.set(key, notification)
        notification.onclick = () => {
          closeNotification(key)
          openSession(ctx, first)
        }
        notification.onclose = () => openNotifications.delete(key)
        return true
      } catch {
        return false
      }
    }

    /* ---------------------------------------------------------------- style */

    const CSS = `
.dtp-stack{position:fixed;right:24px;bottom:24px;z-index:60;display:flex;flex-direction:column-reverse;gap:10px;width:min(360px,calc(100vw - 48px));pointer-events:none}
.dtp-card{pointer-events:auto;box-sizing:border-box;display:flex;gap:10px;align-items:flex-start;padding:12px 12px 12px 14px;border-radius:12px;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));box-shadow:0 10px 30px rgba(0,0,0,.18);color:var(--dsw-alias-label-primary,#111);animation:dtp-in .16s ease-out}
@keyframes dtp-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion: reduce){.dtp-card{animation:none}}
.dtp-icon{flex:none;width:22px;height:22px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.06));border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));color:var(--dsw-alias-label-primary,#111);font-size:12px;font-weight:700;line-height:1;margin-top:1px}
.dtp-main{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
.dtp-title{font-size:14px;font-weight:600;line-height:20px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dtp-meta{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary,#666)}
.dtp-sub{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary,#666);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.dtp-actions{flex:none;display:flex;align-items:center;gap:4px}
.dtp-open{appearance:none;border:0;border-radius:7px;padding:4px 9px;font-size:12px;line-height:18px;cursor:pointer;color:#fff;background:var(--dsw-alias-brand-primary,#2f6ae0);font-weight:500}
.dtp-open:hover{filter:brightness(1.05)}
.dtp-close{appearance:none;border:0;background:transparent;color:var(--dsw-alias-label-secondary,#666);width:22px;height:22px;border-radius:6px;cursor:pointer;font-size:16px;line-height:1}
.dtp-close:hover{background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.06))}
.dtp-settings{max-width:760px;padding:8px 4px 40px;font-size:14px;line-height:1.55;color:var(--dsw-alias-label-primary,#111)}
.dtp-settings h2{font-size:18px;line-height:26px;margin:0 0 6px}
.dtp-settings .dtp-intro{margin:0 0 8px;color:var(--dsw-alias-label-secondary,#666)}
.dtp-settings .dtp-note{margin:0 0 18px;font-size:12px;color:var(--dsw-alias-label-secondary,#666)}
.dtp-row{display:flex;align-items:center;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08))}
.dtp-row:last-of-type{border-bottom:0}
.dtp-row-label{display:flex;flex-direction:column;gap:2px;min-width:0}
.dtp-row-title{font-weight:500}
.dtp-row-hint{font-size:12px;line-height:17px;color:var(--dsw-alias-label-secondary,#666)}
.dtp-row-control{flex:none;display:flex;align-items:center;gap:8px}
.dtp-switch{appearance:none;border:0;padding:2px;width:40px;height:22px;border-radius:11px;cursor:pointer;background:var(--dsw-alias-state-idle-primary,#c9cdd4);position:relative;transition:background .15s ease}
.dtp-switch.is-on{background:var(--dsw-alias-brand-primary,#2f6ae0)}
.dtp-knob{display:block;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 2px rgba(0,0,0,.25);transform:translateX(0);transition:transform .15s ease}
.dtp-switch.is-on .dtp-knob{transform:translateX(18px)}
.dtp-modes{display:flex;gap:6px;flex-wrap:wrap}
.dtp-mode{appearance:none;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111);border-radius:8px;padding:4px 10px;font-size:12px;line-height:18px;cursor:pointer}
.dtp-mode.is-active{border-color:var(--dsw-alias-brand-primary,#2f6ae0);color:var(--dsw-alias-brand-primary,#2f6ae0);font-weight:600}
.dtp-input{box-sizing:border-box;height:28px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#111);padding:0 8px;font-size:13px}
.dtp-input.dtp-time{width:104px}
.dtp-input.dtp-num{width:84px}
.dtp-input.dtp-range{width:140px;accent-color:var(--dsw-alias-brand-primary,#2f6ae0)}
.dtp-actions-row{display:flex;gap:8px;flex-wrap:wrap;padding:16px 0 6px}
.dtp-btn{appearance:none;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.12));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#111);border-radius:8px;padding:6px 12px;font-size:13px;cursor:pointer}
.dtp-btn:hover{background:var(--dsw-alias-bg-layer-2,rgba(0,0,0,.04))}
.dtp-btn.dtp-primary{border-color:var(--dsw-alias-brand-primary,#2f6ae0);color:#fff;background:var(--dsw-alias-brand-primary,#2f6ae0)}
.dtp-status{font-size:12px;color:var(--dsw-alias-label-secondary,#666)}
`

    function Styles() {
      return h('style', { 'data-dsh-plugin': 'dsh-task-popup' }, CSS)
    }

    /* ----------------------------------------------------------- boundaries */

    class Boundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { failed: false }
      }
      static getDerivedStateFromError() {
        return { failed: true }
      }
      componentDidCatch(error) {
        try {
          console.warn('[dsh-task-popup] slot entry failed:', error)
        } catch {
          /* ignore */
        }
      }
      render() {
        return this.state.failed ? null : this.props.children
      }
    }

    function guarded(Component) {
      return function Guarded(props) {
        return h(Boundary, null, h(Component, props))
      }
    }

    /* --------------------------------------------------------------- overlay */

    function TaskPopupOverlay(props) {
      const { t, ctx } = props
      const cfg = useConfig()
      const cfgRef = React.useRef(cfg)
      cfgRef.current = cfg
      const tRef = React.useRef(t)
      tRef.current = t
      const ctxRef = React.useRef(ctx)
      ctxRef.current = ctx

      const byId = typeof props.useSessions === 'function' ? props.useSessions((state) => state.byId) : {}
      const byIdRef = React.useRef(byId)
      byIdRef.current = byId
      const statusMap =
        typeof props.useSessionStatus === 'function'
          ? props.useSessionStatus((status) => status)
          : new Map()

      const prevStatusRef = React.useRef(null)
      const startedRef = React.useRef(new Map())
      const pendingNotifiedRef = React.useRef(new Map())
      const pendingRef = React.useRef([])
      const mergeTimerRef = React.useRef(null)
      const timersRef = React.useRef(new Map())
      const seqRef = React.useRef(0)
      const [toasts, setToasts] = React.useState([])
      const [leader, setLeader] = React.useState(() => claimLeader())
      const leaderRef = React.useRef(leader)
      leaderRef.current = leader

      function clearDismiss(id) {
        const timer = timersRef.current.get(id)
        if (timer) {
          clearTimeout(timer)
          timersRef.current.delete(id)
        }
      }

      function dismiss(id) {
        clearDismiss(id)
        setToasts((prev) => prev.filter((item) => item.id !== id))
      }

      function scheduleDismiss(id, delay) {
        clearDismiss(id)
        if (delay > 0) {
          timersRef.current.set(
            id,
            setTimeout(() => dismiss(id), delay),
          )
        }
      }

      function pushToast(item) {
        const entry = { ...item, id: ++seqRef.current }
        setToasts((prev) => [...prev, entry])
        const delay = entry.test ? 15000 : entry.sticky ? 0 : cfgRef.current.autoDismissMs
        scheduleDismiss(entry.id, delay)
      }

      function interactionKey(interaction) {
        if (!interaction || typeof interaction !== 'object') return ''
        if (typeof interaction.key === 'string' && interaction.key !== '') return interaction.key
        if (typeof interaction.callId === 'string' && interaction.callId !== '') {
          return `call:${interaction.callId}`
        }
        return String(interaction)
      }

      function clearPending(sessionId) {
        closeNotification(`p:${sessionId}`)
        setToasts((prev) =>
          prev.filter((item) => {
            if (item.pendingSession !== sessionId) return true
            clearDismiss(item.id)
            return false
          }),
        )
      }

      function notifyPending(sessionId, interaction) {
        const c = cfgRef.current
        if (!c.enabled || !c.notifyPending) return
        if (!leaderRef.current) return
        const summary = byIdRef.current ? byIdRef.current[sessionId] : undefined
        if (isSubagent(summary)) return
        const decision = decide(c, {
          watched: isWatched(),
          isCurrent: currentSessionId(byIdRef.current || {}) === sessionId,
          systemAvailable: systemAvailable(),
          dnd: inDnd(c),
        })
        if (!decision.card && !decision.system) return
        const kind = interaction && interaction.kind
        const label =
          kind === 'approval'
            ? tRef.current('pending.approval')
            : kind === 'plan-review'
              ? tRef.current('pending.plan')
              : tRef.current('pending.question')
        const detail =
          kind === 'approval' && interaction && interaction.toolName
            ? ` · ${String(interaction.toolName)}`
            : ''
        const title = (summary && summary.title) || tRef.current('label.unknown')
        const item = {
          sessionIds: [sessionId],
          title,
          count: 1,
          durationMs: 0,
          sticky: true,
          pendingSession: sessionId,
          pendingLabel: label,
          pendingDetail: detail,
          pendingTitle: label,
          pendingBody: `${title}${detail} · ${tRef.current('pending.click')}`,
        }
        let shown = false
        if (decision.system) {
          shown = showSystemNotification(ctxRef.current, c, tRef.current, item) || shown
        }
        if (decision.card || (decision.system && !shown && c.inAppCard)) {
          pushToast(item)
          shown = true
        }
        if (shown && c.sound) playChime(c.volume)
      }

      function flush() {
        mergeTimerRef.current = null
        const items = pendingRef.current
        pendingRef.current = []
        if (items.length === 0) return
        const c = cfgRef.current
        if (!c.enabled) return
        const watched = isWatched()
        const sessions = byIdRef.current || {}
        const current = currentSessionId(sessions)
        const first = items[items.length - 1]
        const decision = decide(c, {
          watched,
          isCurrent: current === first.sessionId,
          systemAvailable: systemAvailable(),
          dnd: inDnd(c),
        })
        if (!decision.card && !decision.system) return
        const merged =
          items.length === 1
            ? {
                sessionIds: [first.sessionId],
                title: first.title,
                count: 1,
                durationMs: first.durationMs,
              }
            : {
                sessionIds: items.map((entry) => entry.sessionId),
                items: items.slice(0, 3),
                title: tRef.current('toast.many', { count: items.length }),
                count: items.length,
                durationMs: Math.max(...items.map((entry) => entry.durationMs || 0)),
              }
        let shown = false
        if (decision.system) {
          shown = showSystemNotification(ctxRef.current, c, tRef.current, merged) || shown
        }
        if (decision.card || (decision.system && !shown && c.inAppCard)) {
          pushToast(merged)
          shown = true
        }
        if (shown && c.sound) playChime(c.volume)
      }

      function enqueue(sessionId, durationMs, options) {
        const c = cfgRef.current
        const test = options && options.test === true
        if (!c.enabled && !test) return
        if (!test && Number.isFinite(durationMs) && durationMs < c.minRunMs) return
        const summary = byIdRef.current ? byIdRef.current[sessionId] : undefined
        if (!test && isSubagent(summary)) return
        if (!leaderRef.current && !test) return
        pendingRef.current.push({
          sessionId,
          title: (summary && summary.title) || tRef.current('label.unknown'),
          durationMs: Number.isFinite(durationMs) ? durationMs : 0,
        })
        if (mergeTimerRef.current === null) {
          mergeTimerRef.current = setTimeout(flush, Math.max(0, c.mergeMs))
        }
      }

      React.useEffect(() => {
        const previous = prevStatusRef.current
        prevStatusRef.current = statusMap
        if (!previous) {
          if (statusMap && typeof statusMap.forEach === 'function') {
            statusMap.forEach((status, id) => {
              if (status && status.running === true) startedRef.current.set(id, Date.now())
              if (status && status.pendingInteraction) {
                pendingNotifiedRef.current.set(id, interactionKey(status.pendingInteraction))
              }
            })
          }
          return
        }
        if (!statusMap || typeof statusMap.forEach !== 'function') return
        statusMap.forEach((next, id) => {
          const before = previous.get ? previous.get(id) : undefined
          const wasRunning = before && before.running === true
          const nowRunning = next && next.running === true
          if (!wasRunning && nowRunning) startedRef.current.set(id, Date.now())
          if (wasRunning && !nowRunning) {
            const started = startedRef.current.get(id) || Date.now()
            startedRef.current.delete(id)
            if (next && next.pendingInteraction != null) return
            enqueue(id, Date.now() - started)
          }
          const previousPending = before ? before.pendingInteraction : undefined
          const nextPending = next ? next.pendingInteraction : undefined
          if (nextPending && nextPending !== previousPending) {
            const key = interactionKey(nextPending)
            if (pendingNotifiedRef.current.get(id) !== key) {
              clearPending(id)
              pendingNotifiedRef.current.set(id, key)
              notifyPending(id, nextPending)
            }
          } else if (!nextPending && previousPending) {
            pendingNotifiedRef.current.delete(id)
            clearPending(id)
          }
        })
      }, [statusMap])

      React.useEffect(() => {
        const handle = (kind) => {
          if (kind === 'card') {
            pushToast({
              sessionIds: [],
              title: tRef.current('toast.testTitle'),
              count: 1,
              durationMs: 4200,
              test: true,
            })
            return
          }
          if (kind === 'system') {
            const ok = showSystemNotification(ctxRef.current, cfgRef.current, tRef.current, {
              sessionIds: [],
              title: tRef.current('toast.testTitle'),
              count: 1,
              durationMs: 4200,
            })
            if (!ok) {
              pushToast({
                sessionIds: [],
                title: tRef.current('toast.testTitle'),
                count: 1,
                durationMs: 4200,
                test: true,
              })
            }
          }
        }
        const unsubscribe = subscribeTest(handle)
        const pending = consumePendingTest()
        if (pending) handle(pending)
        return unsubscribe
      }, [])

      React.useEffect(() => {
        const beat = () => setLeader(claimLeader())
        beat()
        const timer = setInterval(beat, LEADER_BEAT)
        return () => clearInterval(timer)
      }, [])

      React.useEffect(() => {
        if (toasts.length <= cfg.maxStack) return
        const overflow = toasts.slice(0, toasts.length - cfg.maxStack)
        for (const item of overflow) clearDismiss(item.id)
        setToasts(toasts.slice(-cfg.maxStack))
      }, [toasts, cfg.maxStack])

      React.useEffect(
        () => () => {
          if (mergeTimerRef.current !== null) clearTimeout(mergeTimerRef.current)
          for (const timer of timersRef.current.values()) clearTimeout(timer)
          timersRef.current.clear()
        },
        [],
      )

      if (toasts.length === 0) return null

      return h(
        React.Fragment,
        null,
        h(Styles),
        h(
          'div',
          { className: 'dtp-stack', role: 'region', 'aria-label': t('region.label') },
          toasts.map((item) =>
            h(
              'div',
              {
                key: item.id,
                className: 'dtp-card',
                role: 'status',
                'aria-live': 'polite',
                onMouseEnter: () => clearDismiss(item.id),
                onMouseLeave: () => scheduleDismiss(item.id, cfg.autoDismissMs),
                onClick: () => {
                  dismiss(item.id)
                  if (item.sessionIds && item.sessionIds.length > 0) {
                    openSession(ctxRef.current, item.sessionIds[0])
                  }
                },
              },
              h('span', { className: 'dtp-icon', 'aria-hidden': 'true' }, item.pendingLabel ? '!' : '✓'),
              h(
                'div',
                { className: 'dtp-main' },
                h('div', { className: 'dtp-title', title: item.title }, item.title),
                h(
                  'div',
                  { className: 'dtp-meta' },
                  item.pendingLabel
                    ? `${item.pendingLabel}${item.pendingDetail || ''}`
                    : item.count > 1
                      ? t('toast.manyMeta', { count: item.count })
                      : item.durationMs
                        ? `${t('toast.done')} · ${t('toast.duration', {
                            duration: formatDuration(item.durationMs, currentLang()),
                          })}`
                        : t('toast.done'),
                ),
                item.count > 1 && Array.isArray(item.items)
                  ? h(
                      'div',
                      { className: 'dtp-sub' },
                      item.items.map((entry) => entry.title).join(' · '),
                    )
                  : null,
              ),
              h(
                'div',
                { className: 'dtp-actions' },
                item.sessionIds && item.sessionIds.length > 0
                  ? h(
                      'button',
                      {
                        type: 'button',
                        className: 'dtp-open',
                        onClick: (event) => {
                          if (event && typeof event.stopPropagation === 'function') {
                            event.stopPropagation()
                          }
                          dismiss(item.id)
                          openSession(ctxRef.current, item.sessionIds[0])
                        },
                      },
                      t('toast.open'),
                    )
                  : null,
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dtp-close',
                    'aria-label': t('toast.close'),
                    onClick: (event) => {
                      if (event && typeof event.stopPropagation === 'function') {
                        event.stopPropagation()
                      }
                      dismiss(item.id)
                    },
                  },
                  '×',
                ),
              ),
            ),
          ),
        ),
      )
    }

    /* --------------------------------------------------------------- settings */

    function Row(props) {
      return h(
        'div',
        { className: 'dtp-row' },
        h(
          'div',
          { className: 'dtp-row-label' },
          h('span', { className: 'dtp-row-title' }, props.title),
          props.hint ? h('span', { className: 'dtp-row-hint' }, props.hint) : null,
        ),
        h('div', { className: 'dtp-row-control' }, props.children),
      )
    }

    function Switch(props) {
      return h(
        'button',
        {
          type: 'button',
          role: 'switch',
          'aria-checked': props.checked,
          'aria-label': props.label,
          className: 'dtp-switch' + (props.checked ? ' is-on' : ''),
          onClick: () => props.onChange(!props.checked),
        },
        h('span', { className: 'dtp-knob' }),
      )
    }

    function TaskPopupSettings(props) {
      const { t } = props
      const cfg = useConfig()
      const [permission, setPermission] = React.useState(() => {
        try {
          return typeof Notification === 'function' ? Notification.permission : 'unsupported'
        } catch {
          return 'unsupported'
        }
      })

      const update = (patch) => configStore.set(patch)

      async function requestPermission() {
        try {
          if (typeof Notification !== 'function') {
            setPermission('unsupported')
            return
          }
          const result = await Notification.requestPermission()
          setPermission(result || Notification.permission)
        } catch {
          setPermission('unsupported')
        }
      }

      async function testSystem() {
        if (permission !== 'granted') await requestPermission()
        emitTest('system')
      }

      const permissionText =
        permission === 'granted'
          ? t('permission.granted')
          : permission === 'denied'
            ? t('permission.denied')
            : permission === 'unsupported'
              ? t('permission.unsupported')
              : t('permission.default')

      return h(
        'section',
        { className: 'dtp-settings' },
        h(Styles),
        h('h2', null, t('section.title')),
        h('p', { className: 'dtp-intro' }, t('section.intro')),
        h('p', { className: 'dtp-note' }, t('note.tip')),

        h(
          Row,
          { title: t('row.enabled'), hint: t('row.enabledHint') },
          h(Switch, {
            checked: cfg.enabled,
            label: t('row.enabled'),
            onChange: (value) => update({ enabled: value }),
          }),
        ),

        h(
          Row,
          { title: t('row.mode'), hint: t('row.modeHint') },
          h(
            'div',
            { className: 'dtp-modes' },
            ...['background', 'smart', 'always'].map((mode) =>
              h(
                'button',
                {
                  key: mode,
                  type: 'button',
                  className: 'dtp-mode' + (cfg.mode === mode ? ' is-active' : ''),
                  'aria-pressed': cfg.mode === mode,
                  onClick: () => update({ mode }),
                },
                t('mode.' + mode),
              ),
            ),
          ),
        ),

        h(
          Row,
          { title: t('row.system'), hint: t('row.systemHint') },
          h(Switch, {
            checked: cfg.systemNotification,
            label: t('row.system'),
            onChange: (value) => update({ systemNotification: value }),
          }),
        ),

        h(
          Row,
          { title: t('row.permission') },
          h('span', { className: 'dtp-status' }, permissionText),
          h(
            'button',
            { type: 'button', className: 'dtp-btn', onClick: requestPermission },
            t('btn.requestPermission'),
          ),
        ),

        h(
          Row,
          { title: t('row.card'), hint: t('row.cardHint') },
          h(Switch, {
            checked: cfg.inAppCard,
            label: t('row.card'),
            onChange: (value) => update({ inAppCard: value }),
          }),
        ),

        h(
          Row,
          { title: t('row.pending'), hint: t('row.pendingHint') },
          h(Switch, {
            checked: cfg.notifyPending,
            label: t('row.pending'),
            onChange: (value) => update({ notifyPending: value }),
          }),
        ),

        h(
          Row,
          { title: t('row.autoDismiss') },
          h(
            'select',
            {
              className: 'dtp-input',
              value: String(cfg.autoDismissMs),
              onChange: (event) => update({ autoDismissMs: Number(event.target.value) }),
            },
            ...[5000, 8000, 12000].map((ms) =>
              h('option', { key: ms, value: String(ms) }, `${ms / 1000}${t('unit.seconds')}`),
            ),
          ),
        ),

        h(
          Row,
          { title: t('row.maxStack') },
          h('input', {
            type: 'number',
            className: 'dtp-input dtp-num',
            min: 1,
            max: 5,
            step: 1,
            value: cfg.maxStack,
            onChange: (event) => update({ maxStack: Number(event.target.value) }),
          }),
        ),

        h(
          Row,
          { title: t('row.merge') },
          h('input', {
            type: 'number',
            className: 'dtp-input dtp-num',
            min: 0,
            max: 10000,
            step: 500,
            value: cfg.mergeMs,
            onChange: (event) => update({ mergeMs: Number(event.target.value) }),
          }),
        ),

        h(
          Row,
          { title: t('row.minRun'), hint: t('row.minRunHint') },
          h('input', {
            type: 'number',
            className: 'dtp-input dtp-num',
            min: 0,
            max: 600000,
            step: 1000,
            value: cfg.minRunMs,
            onChange: (event) => update({ minRunMs: Number(event.target.value) }),
          }),
        ),

        h(
          Row,
          { title: t('row.privacy'), hint: t('row.privacyHint') },
          h(Switch, {
            checked: cfg.privacy,
            label: t('row.privacy'),
            onChange: (value) => update({ privacy: value }),
          }),
        ),

        h(
          Row,
          { title: t('row.sound'), hint: t('row.soundHint') },
          h(Switch, {
            checked: cfg.sound,
            label: t('row.sound'),
            onChange: (value) => update({ sound: value }),
          }),
        ),

        h(
          Row,
          { title: t('row.volume') },
          h('input', {
            type: 'range',
            className: 'dtp-input dtp-range',
            min: 0,
            max: 100,
            step: 5,
            value: cfg.volume,
            onChange: (event) => update({ volume: Number(event.target.value) }),
          }),
          h('span', { className: 'dtp-status' }, String(cfg.volume)),
        ),

        h(
          Row,
          { title: t('row.dnd'), hint: t('row.dndHint') },
          h('input', {
            type: 'time',
            className: 'dtp-input dtp-time',
            value: cfg.dndStart,
            onChange: (event) => update({ dndStart: event.target.value }),
          }),
          h('span', { className: 'dtp-status' }, '—'),
          h('input', {
            type: 'time',
            className: 'dtp-input dtp-time',
            value: cfg.dndEnd,
            onChange: (event) => update({ dndEnd: event.target.value }),
          }),
        ),

        h(
          'div',
          { className: 'dtp-actions-row' },
          h(
            'button',
            { type: 'button', className: 'dtp-btn dtp-primary', onClick: () => emitTest('card') },
            t('btn.testCard'),
          ),
          h(
            'button',
            { type: 'button', className: 'dtp-btn', onClick: testSystem },
            t('btn.testSystem'),
          ),
          h(
            'button',
            {
              type: 'button',
              className: 'dtp-btn',
              onClick: () => {
                ensureAudio()
                playChime(cfg.volume)
              },
            },
            t('btn.testSound'),
          ),
          h(
            'button',
            { type: 'button', className: 'dtp-btn', onClick: () => configStore.reset() },
            t('btn.reset'),
          ),
        ),
      )
    }

    /* ------------------------------------------------------------------ apply */

    function apply(ctx) {
      let t = (key) => key
      try {
        t = ctx.locale.bind(NS)
      } catch {
        /* fall back to raw keys */
      }

      try {
        ctx.effect(
          () => ctx.locale.register(NS, { zh, en }),
          'task-popup: locale dictionaries',
        )
      } catch (error) {
        console.warn('[dsh-task-popup] locale registration skipped:', error)
      }

      try {
        ctx.effect(
          () =>
            ctx.slots.inject('shell.overlay', () =>
              ctx.slots.register(
                {
                  name: 'shell.overlay',
                  id: 'task-popup-toasts',
                  order: 60,
                  inject: () => ({ t, ctx }),
                },
                guarded(TaskPopupOverlay),
              ),
            ),
          'task-popup: overlay cards',
        )
      } catch (error) {
        console.warn('[dsh-task-popup] overlay registration skipped:', error)
      }

      try {
        ctx.effect(
          () =>
            ctx.slots.inject('settings.section', () =>
              ctx.slots.register(
                {
                  name: 'settings.section',
                  id: 'task-popup',
                  order: 70,
                  label: () => t('section.label'),
                  inject: () => ({ t }),
                },
                guarded(TaskPopupSettings),
              ),
            ),
          'task-popup: settings section',
        )
      } catch (error) {
        console.warn('[dsh-task-popup] settings registration skipped:', error)
      }

      try {
        ctx.effect(() => {
          const onStorage = (event) => {            if (event && event.key !== null && event.key !== CONFIG_KEY) return
            currentConfig = loadConfig()
            emitConfig()
          }
          const unlock = () => {
            ensureAudio()
            try {
              if (typeof Notification === 'function' && Notification.permission === 'default') {
                void Notification.requestPermission()
              }
            } catch {
              /* permission request is best effort */
            }
          }
          if (typeof window !== 'undefined') {
            window.addEventListener('storage', onStorage)
            window.addEventListener('pointerdown', unlock, { once: true })
            window.addEventListener('keydown', unlock, { once: true })
          }
          return () => {
            if (typeof window !== 'undefined') {
              window.removeEventListener('storage', onStorage)
              window.removeEventListener('pointerdown', unlock)
              window.removeEventListener('keydown', unlock)
            }
            closeAllNotifications()
          }
        }, 'task-popup: window listeners')
      } catch (error) {
        console.warn('[dsh-task-popup] window listeners skipped:', error)
      }
    }

    const moduleExports = {
      apply,
      inject: ['slots', 'locale'],
    }

    moduleExports.__test = {
      DEFAULTS,
      normalizeConfig,
      decide,
      formatDuration,
      parseClock,
      inDnd,
      isSubagent,
      currentSessionId,
      isWatched,
    }

    return moduleExports
  },
})
