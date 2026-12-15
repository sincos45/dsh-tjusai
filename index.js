/**
 * TJUSAI (天津大学人工智能学院算力服务平台) companion plugin.
 *
 * Responsibilities
 *  - keep a login session against https://tjusai.xzinfra.com
 *  - perform the daily check-in once per Shanghai day, after the configured time
 *  - turn on the platform's "quota-refresh auto consume" so the reward is usable
 *  - expose `tjusai_status` / `tjusai_checkin` agent tools
 *  - serve a small JSON API for the Web panel (/tjusai-web/*)
 *
 * Credentials live in the DSH credential store as refs TJUSAI_EMAIL / TJUSAI_PASSWORD.
 */

const DEFAULT_BASE = 'https://tjusai.xzinfra.com'
const TIME_ZONE = 'Asia/Shanghai'
const EMAIL_REF = 'TJUSAI_EMAIL'
const PASSWORD_REF = 'TJUSAI_PASSWORD'
const TICK_MS = 5 * 60 * 1000

function zoneNow(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const pick = (type) => {
    const found = parts.find((p) => p.type === type)
    return found ? found.value : ''
  }
  const hour = Number(pick('hour'))
  return {
    date: `${pick('year')}-${pick('month')}-${pick('day')}`,
    minutes: (Number.isFinite(hour) ? hour : 0) * 60 + Number(pick('minute') || 0),
  }
}

function parseClock(value, fallbackMinutes) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(value ?? '').trim())
  if (!match) return fallbackMinutes
  const minutes = Number(match[1]) * 60 + Number(match[2])
  return Number.isFinite(minutes) ? minutes : fallbackMinutes
}

function errorText(error) {
  if (!error) return 'unknown error'
  return String(error.message || error)
}

// Hard dependency only on the tool registry; webServer / credentials / configEditor
// are looked up with ctx.get() so the plugin stays inactive-safe without them.
export const inject = ['tools']

export function apply(ctx, rawConfig) {
  const config = { autoCheckin: true, trigger: 'startup', checkinAt: '08:30', autoConsume: true, ...(rawConfig || {}) }
  const baseURL = String(config.baseURL || DEFAULT_BASE).replace(/\/+$/, '')
  const triggersAtStartup = () => String(config.trigger || 'startup') !== 'daily'

  const state = {
    token: null,
    tokenExpiresAt: 0,
    lastLive: null,
    lastError: null,
    lastRunAt: null,
    doneDate: null,
    busy: false,
  }

  const credentials = () => ctx.get('credentials')

  async function readAccount() {
    const store = credentials()
    if (!store) return { email: null, password: null }
    let email = null
    let password = null
    try {
      email = (await store.resolve(EMAIL_REF))?.value ?? null
    } catch {}
    try {
      password = (await store.resolve(PASSWORD_REF))?.value ?? null
    } catch {}
    return { email: email || null, password: password || null }
  }

  async function writeAccount(email, password) {
    const store = credentials()
    if (!store) throw new Error('credential store is unavailable')
    if (email) await store.set(EMAIL_REF, email)
    if (password) await store.set(PASSWORD_REF, password)
  }

  async function clearAccount() {
    const store = credentials()
    if (!store) throw new Error('credential store is unavailable')
    try {
      await store.unset(EMAIL_REF)
    } catch {}
    try {
      await store.unset(PASSWORD_REF)
    } catch {}
    state.token = null
    state.tokenExpiresAt = 0
    state.lastLive = null
    state.lastRunAt = null
    state.doneDate = null
    return snapshot()
  }

  async function login() {
    const account = await readAccount()
    if (!account.email || !account.password) {
      throw new Error('未配置账号：请在「设置 → 天大算力」里填写邮箱和密码')
    }
    const response = await fetch(`${baseURL}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: account.email, password: account.password }),
      signal: AbortSignal.timeout(20000),
    })
    const payload = await response.json().catch(() => null)
    if (!response.ok || !payload || payload.code !== 0) {
      const message = (payload && (payload.message || payload.error)) || `登录失败 HTTP ${response.status}`
      throw new Error(message)
    }
    const data = payload.data || {}
    if (data.temp_token) throw new Error('账号需要二次验证，无法自动签到，请在网页端完成验证')
    if (!data.access_token) throw new Error('登录响应缺少 access_token')
    state.token = data.access_token
    state.tokenExpiresAt = Date.now() + 20 * 60 * 1000
    return state.token
  }

  async function callApi(path, options = {}) {
    const { method = 'GET', body, retry = true } = options
    let token = state.token && Date.now() < state.tokenExpiresAt ? state.token : await login()

    const send = async (bearer) => {
      const response = await fetch(`${baseURL}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${bearer}`,
          'content-type': 'application/json',
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(25000),
      })
      const text = await response.text()
      let payload = null
      try {
        payload = text ? JSON.parse(text) : null
      } catch {}
      return { response, payload, text }
    }

    let result = await send(token)
    if (result.response.status === 401 && retry) {
      state.token = null
      state.tokenExpiresAt = 0
      token = await login()
      result = await send(token)
    }
    const { response, payload, text } = result
    if (!response.ok) {
      const message = (payload && (payload.message || payload.code)) || text.slice(0, 200) || `HTTP ${response.status}`
      const error = new Error(String(message))
      error.status = response.status
      error.reason = payload && payload.reason
      throw error
    }
    if (!payload || typeof payload !== 'object') return null
    if (typeof payload.code === 'number' && payload.code !== 0) {
      const error = new Error(String(payload.message || payload.code))
      error.reason = payload.reason
      throw error
    }
    return Object.prototype.hasOwnProperty.call(payload, 'data') ? payload.data : payload
  }

  async function readSubscription() {
    try {
      const subscriptions = await callApi('/api/v1/subscriptions/active?timezone=Asia%2FShanghai')
      const current = Array.isArray(subscriptions) ? subscriptions[0] : null
      if (!current) return null
      const group = current.group || {}
      const expiresAt = current.expires_at || null
      let daysLeft = null
      if (expiresAt) {
        const diff = new Date(expiresAt).getTime() - Date.now()
        daysLeft = Number.isFinite(diff) ? Math.max(0, Math.ceil(diff / 86400000)) : null
      }
      const num = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null)
      return {
        plan: group.name || '',
        platform: group.platform || '',
        rate: num(group.rate_multiplier),
        expiresAt,
        daysLeft,
        monthlyLimit: num(group.monthly_limit_usd),
        monthlyUsage: num(current.monthly_usage_usd),
        dailyLimit: num(group.daily_limit_usd),
        dailyUsage: num(current.daily_usage_usd),
        rpm: num(group.rpm_limit),
      }
    } catch {
      return null
    }
  }

  async function readLive() {
    const quota = await callApi('/api/v1/quota-refresh?timezone=Asia%2FShanghai')
    const me = await callApi('/api/v1/auth/me?timezone=Asia%2FShanghai')
    const subscription = await readSubscription()
    const checkin = (quota && quota.checkin) || {}
    const live = {
      email: (me && me.email) || null,
      balance: me && typeof me.balance === 'number' ? me.balance : null,
      checkedInToday: Boolean(checkin.checked_in_today),
      rewardedToday: Boolean(checkin.rewarded_today),
      streakDays: Number.isFinite(checkin.streak_days) ? checkin.streak_days : null,
      available: Number.isFinite(quota?.available) ? quota.available : 0,
      pending: Number.isFinite(quota?.pending) ? quota.pending : 0,
      maxAvailable: Number.isFinite(checkin.max_available) ? checkin.max_available : null,
      blockReason: (quota && quota.block_reason) || null,
      autoConsume: Boolean(quota && quota.auto_consume),
      subscription,
    }
    state.lastLive = live
    state.lastError = null
    return live
  }

  async function enableAutoConsume() {
    if (!config.autoConsume) return
    try {
      await callApi('/api/v1/quota-refresh/auto-consume', { method: 'PUT', body: { enabled: true } })
    } catch (error) {
      ctx.logger?.warn?.('tjusai: enabling auto-consume failed: %s', errorText(error))
    }
  }

  async function performCheckin() {
    if (state.busy) return { ok: false, error: '签到正在进行中' }
    state.busy = true
    try {
      let already = false
      let message = '签到成功'
      try {
        await callApi('/api/v1/checkin', { method: 'POST', body: {} })
      } catch (error) {
        if (error.reason === 'CHECKIN_ALREADY_TODAY' || error.status === 409) {
          already = true
          message = errorText(error)
        } else {
          throw error
        }
      }
      await enableAutoConsume()
      let live = null
      try {
        live = await readLive()
      } catch (error) {
        state.lastError = errorText(error)
      }
      state.lastRunAt = new Date().toISOString()
      const today = zoneNow(TIME_ZONE).date
      state.doneDate = today
      return { ok: true, already, message, live }
    } finally {
      state.busy = false
    }
  }

  async function snapshot() {
    const account = await readAccount()
    const configured = Boolean(account.email && account.password)
    let live = null
    let error = null
    if (configured) {
      try {
        live = await readLive()
      } catch (caught) {
        error = errorText(caught)
        state.lastError = error
      }
    }
    return {
      ok: true,
      configured,
      email: account.email,
      settings: {
        baseURL,
        autoCheckin: config.autoCheckin !== false,
        trigger: triggersAtStartup() ? 'startup' : 'daily',
        checkinAt: config.checkinAt || '08:30',
        autoConsume: config.autoConsume !== false,
      },
      live,
      error,
      lastRunAt: state.lastRunAt,
      checkinError: state.lastError || null,
      doneDate: state.doneDate || null,
    }
  }

  async function providerInfo() {
    const llm = ctx.get('llm')
    if (!llm) return { ok: false, error: 'llm service is unavailable', providers: [], models: [] }
    try {
      const providers = await llm.listProviders()
      const ids = (providers || []).map((entry) => entry.id)
      let models = []
      if (ids.includes('tju')) {
        try {
          models = (await llm.listModels('tju')) || []
        } catch (error) {
          return { ok: false, error: errorText(error), providers: ids, models: [] }
        }
      }
      return { ok: true, providers: ids, hasTju: ids.includes('tju'), models: models.map((m) => m.id) }
    } catch (error) {
      return { ok: false, error: errorText(error), providers: [], models: [] }
    }
  }

  async function saveSettings(patch) {    const editor = ctx.get('configEditor')
    const entry = ctx.fiber && ctx.fiber.entry
    if (!editor || !entry) throw new Error('当前环境不支持保存设置，请直接编辑 cordis.patch.yml')
    const next = {}
    if (typeof patch.autoCheckin === 'boolean') next.autoCheckin = patch.autoCheckin
    if (typeof patch.autoConsume === 'boolean') next.autoConsume = patch.autoConsume
    if (patch.trigger === 'startup' || patch.trigger === 'daily') next.trigger = patch.trigger
    if (typeof patch.checkinAt === 'string' && /^\d{1,2}:\d{2}$/.test(patch.checkinAt)) next.checkinAt = patch.checkinAt
    if (Object.keys(next).length === 0) throw new Error('没有可保存的设置')
    await editor.edit(entry, (current) => ({ ...(current || {}), ...next }))
    return { ...config, ...next }
  }

  // ---- check-in trigger ------------------------------------------------
  // `startup`: try as soon as the plugin is up. If that attempt fails (network
  //            not ready, credentials not loaded yet) keep retrying with
  //            backoff, and also catch a day roll-over while DSH stays open.
  // `daily`  : same loop, but only once the local clock reaches `checkinAt`.
  ctx.effect(() => {
    let stopped = false
    let failures = 0
    let nextAttemptAt = 0

    const alreadyDoneToday = async () => {
      try {
        const live = await readLive()
        return live.checkedInToday
      } catch {
        return false
      }
    }

    const attempt = async () => {
      if (stopped) return
      if (config.autoCheckin === false) return
      if (Date.now() < nextAttemptAt) return
      const account = await readAccount()
      if (!account.email || !account.password) return
      const now = zoneNow(TIME_ZONE)
      if (state.doneDate === now.date) return
      if (!triggersAtStartup() && now.minutes < parseClock(config.checkinAt, 8 * 60 + 30)) return
      try {
        if (await alreadyDoneToday()) {
          state.doneDate = zoneNow(TIME_ZONE).date
          failures = 0
          return
        }
        const result = await performCheckin()
        failures = 0
        ctx.logger?.info?.('tjusai: auto check-in %s', result.already ? 'already done' : 'done')
      } catch (error) {
        state.lastError = errorText(error)
        failures += 1
        const backoff = Math.min(30 * 60 * 1000, 60 * 1000 * 2 ** Math.min(failures - 1, 5))
        nextAttemptAt = Date.now() + backoff
        ctx.logger?.warn?.('tjusai: auto check-in failed (attempt %d): %s', failures, state.lastError)
      }
    }

    const kickoff = setTimeout(() => { attempt().catch(() => {}) }, triggersAtStartup() ? 3000 : 8000)
    const timer = setInterval(() => { attempt().catch(() => {}) }, TICK_MS)
    return () => {
      stopped = true
      clearTimeout(kickoff)
      clearInterval(timer)
    }
  }, 'tjusai: check-in trigger')

  // ---- agent tools -----------------------------------------------------
  const statusTool = {
    name: 'tjusai_status',
    description:
      'Read the Tianjin University compute platform (tjusai.xzinfra.com) account state: balance, check-in streak, whether today is checked in, and available quota-refresh credits.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute() {
      return snapshot()
    },
  }

  const checkinTool = {
    name: 'tjusai_checkin',
    description:
      'Perform the daily check-in on the Tianjin University compute platform and report the resulting balance, streak and quota status. Idempotent: reports when today is already checked in.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: { type: 'object' },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute() {
      try {
        const result = await performCheckin()
        return result
      } catch (error) {
        return { ok: false, error: errorText(error) }
      }
    },
  }

  ctx.effect(() => {
    const disposers = [ctx.tools.register(statusTool), ctx.tools.register(checkinTool)]
    return () => {
      for (const dispose of disposers) {
        try {
          dispose()
        } catch {}
      }
    }
  }, 'tjusai: agent tools')

  // ---- web panel API ---------------------------------------------------
  ctx.effect(() => {
    let stopped = false
    let disposeRoute = null
    let attempts = 0

    const attach = () => {
      if (stopped || disposeRoute) return true
      const server = ctx.get('webServer')
      if (!server) return false
      disposeRoute = server.register({ kind: 'prefix', path: '/tjusai-web', handler })
      return true
    }

    const timer = setInterval(() => {
      attempts += 1
      if (attach() || attempts > 240) clearInterval(timer)
    }, 500)

    return () => {
      stopped = true
      clearInterval(timer)
      try {
        if (disposeRoute) disposeRoute()
      } catch {}
      disposeRoute = null
    }
  }, 'tjusai: web panel api')

  function sendJson(res, code, payload) {
    const body = JSON.stringify(payload)
      res.writeHead(code, {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'no-store',
        'content-length': Buffer.byteLength(body),
      })
      res.end(body)
    }

    const readBody = async (req) => {
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 64 * 1024) throw new Error('请求体过大')
        chunks.push(chunk)
      }
      if (chunks.length === 0) return {}
      try {
        return JSON.parse(Buffer.concat(chunks).toString('utf8'))
      } catch {
        throw new Error('请求体不是合法 JSON')
      }
    }

    const handler = async (req, res) => {
      const url = new URL(req.url || '/', 'http://127.0.0.1')
      const route = url.pathname.replace(/^\/tjusai-web/, '') || '/'
      try {
        if (req.method === 'GET' && route === '/state') {
          sendJson(res, 200, await snapshot())
          return
        }
        if (req.method === 'GET' && route === '/models') {
          sendJson(res, 200, await providerInfo())
          return
        }
        if (req.method === 'POST' && route === '/checkin') {
          sendJson(res, 200, await performCheckin())
          return
        }
        if (req.method === 'POST' && route === '/account') {
          const body = await readBody(req)
          const email = String(body.email || '').trim()
          const password = String(body.password || '')
          if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('请输入有效的邮箱地址')
          if (!password) {
            const current = await readAccount()
            if (!current.password) throw new Error('请输入密码')
          }
          await writeAccount(email, password)
          state.token = null
          state.tokenExpiresAt = 0
          sendJson(res, 200, await snapshot())
          return
        }
        if (req.method === 'POST' && route === '/settings') {
          const body = await readBody(req)
          const settings = await saveSettings(body)
          sendJson(res, 200, { ok: true, settings })
          return
        }
        if (req.method === 'POST' && route === '/logout') {
          sendJson(res, 200, await clearAccount())
          return
        }
        sendJson(res, 404, { ok: false, error: 'not found' })
      } catch (error) {
        sendJson(res, 200, { ok: false, error: errorText(error) })
      }
  }
}
