/**
 * Browser half of the TJUSAI companion plugin.
 *
 * Registers
 *  - `settings.section` "tjusai"  : account form, live platform state, settings
 *  - `conversation.composer.dock` : one-line status strip with a check-in action
 *
 * Both surfaces read the host JSON API at /tjusai-web/*.
 */

window.__ModuleLoader__.load({
  id: 'dsh-tjusai',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const useEffect = React.useEffect
    const useState = React.useState
    const useCallback = React.useCallback
    const useRef = React.useRef

    const API = '/tjusai-web'
    const NS = 'tjusai-plugin'

    const zh = {
      settingsTitle: '天大算力',
      heading: '天大算力平台',
      subheading: '每天自动签到、额度刷新与模型接入由本插件负责。',
      account: '账号',
      email: '邮箱',
      password: '密码',
      passwordHint: '密码已保存，留空则保持不变',
      saveAccount: '保存并登录',
      status: '平台状态',
      balance: '余额',
      streak: '连续签到',
      today: '今日',
      checked: '已签到',
      notChecked: '未签到',
      credits: '额度刷新',
      actions: '操作',
      checkin: '立即签到',
      refresh: '刷新状态',
      preferences: '自动签到',
      trigger: '签到时机',
      triggerStartup: '启动 DSH 时',
      triggerDaily: '每天定时',
      enabled: '开启',
      disabled: '关闭',
      checkinAt: '每天签到时间（北京时间）',
      autoConsume: '自动消费额度刷新',
      saveSettings: '保存设置',
      notConfigured: '还没配置账号，请先填写邮箱和密码。',
      loading: '读取中…',
      saved: '已保存',
      pending: '待生效',
      times: '次',
      signInFailed: '操作失败',
    }
    const en = {
      settingsTitle: 'TJUSAI',
      heading: 'TJUSAI compute platform',
      subheading: 'Daily auto check-in, quota refresh and the model route are handled by this plugin.',
      account: 'Account',
      email: 'Email',
      password: 'Password',
      passwordHint: 'A password is stored; leave blank to keep it',
      saveAccount: 'Save and sign in',
      status: 'Platform state',
      balance: 'Balance',
      streak: 'Streak',
      today: 'Today',
      checked: 'checked in',
      notChecked: 'not checked in',
      credits: 'Quota refresh',
      actions: 'Actions',
      checkin: 'Check in now',
      refresh: 'Refresh',
      preferences: 'Auto check-in',
      trigger: 'When to check in',
      triggerStartup: 'When DSH starts',
      triggerDaily: 'Daily at a time',
      enabled: 'On',
      disabled: 'Off',
      checkinAt: 'Daily time (Asia/Shanghai)',
      autoConsume: 'Auto-consume refresh credits',
      saveSettings: 'Save settings',
      notConfigured: 'No account yet — enter your email and password.',
      loading: 'Loading…',
      saved: 'Saved',
      pending: 'pending',
      times: '',
      signInFailed: 'Failed',
    }

    const dicts = { zh, en }
    let activeDict = 'zh'
    try {
      const lang = (typeof navigator !== 'undefined' && (navigator.language || '')) || ''
      if (/^en/i.test(lang)) activeDict = 'en'
    } catch {}
    function t(key) {
      return dicts[activeDict][key] ?? dicts.zh[key] ?? key
    }

    /** 北洋蓝 — 天津大学标准色 C100 M70 Y0 K0 / PANTONE 2955 C / #00468C */
    const PEIYANG_BLUE = '#00468C'

    const styles = {
      card: {
        background: 'var(--dsw-alias-bg-layer-1)',
        border: '1px solid var(--dsw-alias-border-l1)',
        borderRadius: 12,
        padding: '14px 16px',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
      },
      title: { fontSize: 15, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      subtitle: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.6 },
      sectionTitle: { fontSize: 12, fontWeight: 600, color: 'var(--dsw-alias-label-secondary)', letterSpacing: '0.02em' },
      row: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
      label: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)', minWidth: 96 },
      input: {
        flex: '1 1 180px',
        minWidth: 140,
        height: 32,
        padding: '0 10px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-base)',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 13,
        outline: 'none',
      },
      button: {
        height: 32,
        padding: '0 14px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-border-l2)',
        background: 'var(--dsw-alias-bg-layer-2)',
        color: 'var(--dsw-alias-label-primary)',
        fontSize: 13,
        cursor: 'pointer',
      },
      buttonPrimary: {
        height: 32,
        padding: '0 14px',
        borderRadius: 8,
        border: '1px solid var(--dsw-alias-brand-primary)',
        background: 'var(--dsw-alias-brand-primary)',
        color: '#ffffff',
        fontSize: 13,
        cursor: 'pointer',
      },
      buttonDisabled: { opacity: 0.55, cursor: 'default' },
      metrics: { display: 'flex', gap: 22, flexWrap: 'wrap' },
      metric: { display: 'flex', flexDirection: 'column', gap: 2 },
      metricLabel: { fontSize: 11, color: 'var(--dsw-alias-label-secondary)' },
      metricValue: { fontSize: 15, fontWeight: 600, color: 'var(--dsw-alias-label-primary)' },
      ok: { color: 'var(--dsw-alias-state-success-primary)' },
      warn: { color: 'var(--dsw-alias-state-warn-primary)' },
      error: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 12 },
      note: { fontSize: 12, color: 'var(--dsw-alias-label-secondary)' },
      switch: (on) => ({
        width: 38,
        height: 22,
        borderRadius: 999,
        border: 'none',
        padding: 2,
        cursor: 'pointer',
        background: on ? 'var(--dsw-alias-brand-primary)' : 'var(--dsw-alias-state-idle-primary)',
        display: 'flex',
        justifyContent: on ? 'flex-end' : 'flex-start',
        alignItems: 'center',
      }),
      knob: { width: 18, height: 18, borderRadius: '50%', background: '#ffffff' },
      strip: {
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
        padding: '6px 10px',
        borderRadius: 10,
        border: '1px solid var(--dsw-alias-border-l1)',
        background: 'var(--dsw-alias-bg-layer-1)',
        fontSize: 12,
        color: 'var(--dsw-alias-label-secondary)',
      },
      stripStrong: { color: 'var(--dsw-alias-label-primary)', fontWeight: 600 },
      stripButton: {
        height: 24,
        padding: '0 10px',
        borderRadius: 6,
        border: '1px solid var(--dsw-alias-brand-primary)',
        background: 'var(--dsw-alias-brand-primary)',
        color: '#ffffff',
        fontSize: 12,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        flexShrink: 0,
      },
      trigger: {
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        border: 'none',
        background: 'transparent',
        padding: '0 2px',
        margin: 0,
        font: 'inherit',
        fontSize: 12,
        lineHeight: '18px',
        color: 'var(--dsw-alias-label-secondary)',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
      },
      caret: { fontSize: 9, opacity: 0.6 },
      detailRow: {
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 12,
      },
      detailLabel: { color: '#6b7280', fontSize: 12 },
      detailValue: { color: '#1f2329', fontSize: 12, fontWeight: 500, textAlign: 'right' },
      brandLabel: { color: PEIYANG_BLUE, fontWeight: 700, letterSpacing: '0.2px' },
    }

    async function request(path, body) {
      const init = body === undefined ? {} : {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }
      let response
      try {
        response = await fetch(API + path, init)
      } catch (error) {
        return { ok: false, error: String(error && error.message ? error.message : error) }
      }
      if (!response.ok) return { ok: false, error: 'HTTP ' + response.status }
      try {
        return await response.json()
      } catch {
        return { ok: false, error: '空响应' }
      }
    }


    function money(value) {
      if (value === null || value === undefined) return '—'
      const n = Number(value)
      if (!Number.isFinite(n)) return '—'
      return '¥' + n.toFixed(n !== 0 && n < 1 ? 4 : 2)
    }

    function maskEmail(address) {
      const value = String(address || '')
      const at = value.indexOf('@')
      if (at <= 0) return value
      const name = value.slice(0, at)
      const domain = value.slice(at)
      if (name.length <= 2) return name[0] + '***' + domain
      return name[0] + '***' + name[name.length - 1] + domain
    }

    function moneyCompact(value) {
      if (value === null || value === undefined) return '—'
      const n = Number(value)
      if (!Number.isFinite(n)) return '—'
      return '¥' + n.toFixed(2)
    }

    function SubscriptionLine(props) {
      const sub = props.sub
      if (!sub) return null
      const parts = []
      if (sub.plan) parts.push(sub.plan)
      if (sub.daysLeft !== null && sub.daysLeft !== undefined) parts.push('剩余 ' + sub.daysLeft + ' 天')
      if (sub.monthlyLimit !== null && sub.monthlyLimit !== undefined) {
        parts.push('本月 ' + money(sub.monthlyUsage) + ' / ' + money(sub.monthlyLimit))
      }
      if (sub.rate !== null && sub.rate !== undefined) parts.push('×' + sub.rate)
      if (sub.rpm !== null && sub.rpm !== undefined) parts.push(sub.rpm + ' RPM')
      return h('div', { style: styles.note }, parts.join(' · '))
    }

    function metric(label, value, tone) {
      return h(
        'div',
        { style: styles.metric },
        h('span', { style: styles.metricLabel }, label),
        h('span', { style: tone ? { ...styles.metricValue, ...tone } : styles.metricValue }, value),
      )
    }

    function Switch(props) {
      return h(
        'button',
        {
          type: 'button',
          role: 'switch',
          'aria-checked': props.on ? 'true' : 'false',
          onClick: () => props.onChange(!props.on),
          style: styles.switch(props.on),
        },
        h('span', { style: styles.knob }),
      )
    }

    function usePlatformState() {
      const [state, setState] = useState({ loading: true })
      const reload = useCallback(async () => {
        const next = await request('/state')
        setState({ loading: false, ...next })
      }, [])
      useEffect(() => {
        let alive = true
        request('/state').then((next) => {
          if (alive) setState({ loading: false, ...next })
        })
        return () => {
          alive = false
        }
      }, [])
      return [state, setState, reload]
    }

    function LiveMetrics(props) {
      const live = props.live
      if (!live) return null
      return h(
        'div',
        { style: styles.metrics },
        metric(t('balance'), live.balance === null ? '—' : '¥' + Number(live.balance).toFixed(2)),
        metric(t('streak'), live.streakDays === null ? '—' : String(live.streakDays) + ' 天'),
        metric(
          t('today'),
          live.checkedInToday ? t('checked') : t('notChecked'),
          live.checkedInToday ? styles.ok : styles.warn,
        ),
        metric(
          t('credits'),
          String(live.available) + ' / ' + (live.maxAvailable === null ? '—' : live.maxAvailable) +
            (live.pending ? '（' + t('pending') + ' ' + live.pending + '）' : ''),
        ),
      )
    }

    function SettingsPage() {
      const [state, setState, reload] = usePlatformState()
      const [email, setEmail] = useState('')
      const [password, setPassword] = useState('')
      const [checkinAt, setCheckinAt] = useState('08:30')
      const [busy, setBusy] = useState('')
      const [notice, setNotice] = useState(null)
      const [confirmingLogout, setConfirmingLogout] = useState(false)

      useEffect(() => {
        if (state.email && !email) setEmail(state.email)
        if (state.settings && state.settings.checkinAt && checkinAt === '08:30') setCheckinAt(state.settings.checkinAt)
      }, [state.email, state.settings])

      const configured = Boolean(state.configured)

      const run = async (key, action) => {
        setBusy(key)
        setNotice(null)
        try {
          const result = await action()
          if (result && result.ok === false) {
            setNotice({ kind: 'error', text: result.error || t('signInFailed') })
          } else {
            setNotice({ kind: 'ok', text: (result && result.message) || t('saved') })
          }
          await reload()
        } finally {
          setBusy('')
        }
      }

      const saveAccount = () =>
        run('account', async () => {
          const result = await request('/account', { email, password })
          if (result.ok !== false) setPassword('')
          return result
        })

      const checkin = () =>
        run('checkin', async () => {
          // A body is required for the POST this route expects.
          const result = await request('/checkin', {})
          if (result.ok === false) return result
          return { ok: true, message: result.message || t('saved') }
        })

      const logout = () => {
        if (!confirmingLogout) {
          setConfirmingLogout(true)
          setTimeout(() => setConfirmingLogout(false), 4000)
          return
        }
        setConfirmingLogout(false)
        run('logout', async () => {
          const result = await request('/logout', {})
          if (result.ok === false) return result
          setPassword('')
          return { ok: true, message: '已退出登录，凭据已从本机清除' }
        })
      }

      const saveSettings = (patch) =>        run('settings', async () => {
          const result = await request('/settings', patch)
          if (result.ok !== false) setNotice({ kind: 'ok', text: t('saved') })
          return result
        })

      const settings = state.settings || {}
      const autoCheckin = settings.autoCheckin !== false
      const autoConsume = settings.autoConsume !== false
      const mode = settings.trigger === 'daily' ? 'daily' : 'startup'
      const modeButton = (value, text) =>
        h(
          'button',
          {
            type: 'button',
            style:
              mode === value
                ? { ...styles.buttonPrimary, height: 28, padding: '0 12px' }
                : { ...styles.button, height: 28, padding: '0 12px' },
            onClick: () => {
              if (mode !== value) saveSettings({ trigger: value })
            },
          },
          text,
        )

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', gap: 14, padding: '4px 2px 24px' } },
        h(
          'div',
          { style: styles.card },
          h('div', { style: styles.title }, t('heading')),
          h('div', { style: styles.subtitle }, t('subheading')),
          !configured ? h('div', { style: { ...styles.note, ...styles.warn } }, t('notConfigured')) : null,
          state.loading ? h('div', { style: styles.note }, t('loading')) : null,
          state.error ? h('div', { style: styles.error }, state.error) : null,
          h(LiveMetrics, { live: state.live }),
          state.live && state.live.subscription
            ? h(SubscriptionLine, { sub: state.live.subscription })
            : null,
          notice
            ? h('div', { style: notice.kind === 'error' ? styles.error : styles.note }, notice.text)
            : null,
          h(
            'div',
            { style: styles.row },
            h(
              'button',
              {
                type: 'button',
                style: { ...styles.buttonPrimary, ...(busy || !configured ? styles.buttonDisabled : {}) },
                disabled: Boolean(busy) || !configured,
                onClick: checkin,
              },
              busy === 'checkin' ? '…' : t('checkin'),
            ),
            h(
              'button',
              {
                type: 'button',
                style: { ...styles.button, ...(busy ? styles.buttonDisabled : {}) },
                disabled: Boolean(busy),
                onClick: () => run('refresh', async () => ({ ok: true })),
              },
              t('refresh'),
            ),
          ),
        ),

        h(
          'div',
          { style: styles.card },
          h('div', { style: styles.sectionTitle }, t('account')),
          h(
            'div',
            { style: styles.row },
            h('span', { style: styles.label }, t('email')),
            h('input', {
              style: styles.input,
              type: 'email',
              value: email,
              placeholder: 'your-tju-email@tju.edu.cn',
              onChange: (event) => setEmail(event.target.value),
            }),
          ),
          h(
            'div',
            { style: styles.row },
            h('span', { style: styles.label }, t('password')),
            h('input', {
              style: styles.input,
              type: 'password',
              value: password,
              placeholder: t('passwordHint'),
              onChange: (event) => setPassword(event.target.value),
            }),
          ),
          h(
            'div',
            { style: styles.row },
            h(
              'button',
              {
                type: 'button',
                style: { ...styles.button, ...(busy ? styles.buttonDisabled : {}) },
                disabled: Boolean(busy),
                onClick: saveAccount,
              },
              busy === 'account' ? '…' : t('saveAccount'),
            ),
            configured
              ? h(
                  'button',
                  {
                    type: 'button',
                    style: {
                      ...styles.button,
                      color: confirmingLogout ? '#ffffff' : 'var(--dsw-alias-state-error-primary)',
                      background: confirmingLogout ? 'var(--dsw-alias-state-error-primary)' : undefined,
                      borderColor: 'var(--dsw-alias-state-error-primary)',
                      ...(busy ? styles.buttonDisabled : {}),
                    },
                    disabled: Boolean(busy),
                    onClick: logout,
                  },
                  busy === 'logout' ? '…' : confirmingLogout ? '确认退出？' : '退出登录',
                )
              : null,
            h('span', { style: styles.note }, '凭据保存在本机 DSH 凭据库（TJUSAI_EMAIL / TJUSAI_PASSWORD）。'),
          ),
        ),

        h(
          'div',
          { style: styles.card },
          h('div', { style: styles.sectionTitle }, t('preferences')),
          h(
            'div',
            { style: styles.row },
            h('span', { style: styles.label }, t('preferences')),
            h(Switch, {
              on: autoCheckin,
              onChange: (next) => saveSettings({ autoCheckin: next }),
            }),
            h('span', { style: styles.note }, autoCheckin ? t('enabled') : t('disabled')),
          ),
          h(
            'div',
            { style: styles.row },
            h('span', { style: styles.label }, t('trigger')),
            modeButton('startup', t('triggerStartup')),
            modeButton('daily', t('triggerDaily')),
          ),
          mode === 'daily'
            ? h(
                'div',
                { style: styles.row },
                h('span', { style: styles.label }, t('checkinAt')),
                h('input', {
                  style: { ...styles.input, flex: '0 0 100px', minWidth: 100 },
                  type: 'time',
                  value: checkinAt,
                  onChange: (event) => setCheckinAt(event.target.value),
                }),
                h(
                  'button',
                  {
                    type: 'button',
                    style: { ...styles.button, ...(busy ? styles.buttonDisabled : {}) },
                    disabled: Boolean(busy),
                    onClick: () => saveSettings({ checkinAt }),
                  },
                  t('saveSettings'),
                ),
              )
            : null,
          h(
            'div',
            { style: styles.row },
            h('span', { style: styles.label }, t('autoConsume')),
            h(Switch, {
              on: autoConsume,
              onChange: (next) => saveSettings({ autoConsume: next }),
            }),
            h('span', { style: styles.note }, autoConsume ? t('enabled') : t('disabled')),
          ),
          h(
            'div',
            { style: styles.note },
            '模型路由：设置 → 模型 中的 “天津大学人工智能学院算力平台”（provider ' + 'tju）。',
          ),
        ),
      )
    }

    function StatusStrip(props) {
      const [state, setState] = useState({ loading: true })
      const [busy, setBusy] = useState(false)
      const [open, setOpen] = useState(false)
      const [anchor, setAnchor] = useState(null)
      const triggerRef = useRef(null)
      const panelRef = useRef(null)

      const reload = useCallback(async () => {
        const next = await request('/state')
        setState({ loading: false, ...next })
      }, [])

      useEffect(() => {
        let alive = true
        const load = () =>
          request('/state').then((next) => {
            if (alive) setState({ loading: false, ...next })
          })
        load()
        const timer = setInterval(load, 10 * 60 * 1000)
        return () => {
          alive = false
          clearInterval(timer)
        }
      }, [])

      // 一轮对话结束后刷新一次 —— 信号来自会话本身，不靠定时轮询：
      //   chat.order.length 增加 = 会话推进了（新消息/新步骤）
      //   input.phase === 'plain' = 输入区空闲，即这一轮已经结束
      const chatSnapshot = typeof props.useChat === 'function' ? props.useChat((value) => value) : null
      const inputSnapshot = typeof props.useInput === 'function' ? props.useInput((value) => value) : null
      const nodeCount = chatSnapshot && Array.isArray(chatSnapshot.order) ? chatSnapshot.order.length : 0
      const inputPhase = inputSnapshot ? String(inputSnapshot.phase || '') : ''
      const lastSyncRef = useRef({ count: -1, at: 0 })

      useEffect(() => {
        if (!state.configured) return undefined
        if (inputPhase && inputPhase !== 'plain') return undefined
        if (nodeCount === lastSyncRef.current.count) return undefined
        const timer = setTimeout(() => {
          const current = Date.now()
          if (current - lastSyncRef.current.at < 3000) return
          lastSyncRef.current = { count: nodeCount, at: current }
          reload()
        }, 1200)
        return () => clearTimeout(timer)
      }, [nodeCount, inputPhase, state.configured, reload])

      // Dismiss the details on an outside click or Escape.
      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = (event) => {
          const target = event.target
          if (panelRef.current && panelRef.current.contains(target)) return
          if (triggerRef.current && triggerRef.current.contains(target)) return
          setOpen(false)
        }
        const onKeyDown = (event) => {
          if (event.key === 'Escape') setOpen(false)
        }
        document.addEventListener('mousedown', onPointerDown, true)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('mousedown', onPointerDown, true)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])

      const checkin = async () => {
        setBusy(true)
        try {
          await request('/checkin', {})
          await reload()
        } finally {
          setBusy(false)
        }
      }

      const toggle = () => {
        try {
          const rect = triggerRef.current ? triggerRef.current.getBoundingClientRect() : null
          setAnchor(rect ? { left: rect.left, top: rect.top } : null)
        } catch {
          setAnchor(null)
        }
        setOpen((value) => !value)
      }

      if (state.loading) return null

      const live = state.live
      const configured = Boolean(state.configured)
      const sub = live && live.subscription ? live.subscription : null

      // One line only: balance plus the single most useful quota number.
      let summary
      let summaryTone = null
      if (!configured) {
        summary = '未登录'
        summaryTone = { color: 'var(--dsw-alias-state-warn-primary)' }
      } else if (!live) {
        summary = '连接失败'
        summaryTone = { color: 'var(--dsw-alias-state-error-primary)' }
      } else {
        const bits = [moneyCompact(live.balance)]
        if (sub && sub.monthlyLimit !== null) bits.push('本月 ' + moneyCompact(sub.monthlyUsage) + '/' + moneyCompact(sub.monthlyLimit))
        else bits.push('额度 ' + live.available + '/' + (live.maxAvailable === null ? '—' : live.maxAvailable))
        summary = bits.join(' · ')
      }

      const detailRow = (label, value, tone) =>
        h(
          'div',
          { style: styles.detailRow },
          h('span', { style: styles.detailLabel }, label),
          h('span', { style: tone ? { ...styles.detailValue, ...tone } : styles.detailValue }, value),
        )

      const panel =
        open && anchor
          ? ReactDOM.createPortal(
              h(
                'div',
                {
                  ref: panelRef,
                  role: 'dialog',
                  'aria-label': '天大算力平台状态',
                  style: {
                    position: 'fixed',
                    left: Math.max(8, Math.min(anchor.left, (window.innerWidth || 1200) - 316)),
                    bottom: Math.max(8, (window.innerHeight || 800) - anchor.top + 8),
                    width: 300,
                    boxSizing: 'border-box',
                    zIndex: 2147483000,
                    background: '#ffffff',
                    border: '1px solid #e5e7eb',
                    borderRadius: 12,
                    boxShadow: '0 10px 30px rgba(15, 23, 42, 0.16)',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 7,
                    fontSize: 12,
                    color: '#1f2329',
                  },
                },
                h(
                  'div',
                  { style: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 2 } },
                  h('span', { style: { fontWeight: 700, fontSize: 13, color: PEIYANG_BLUE } }, 'TJU平台用量'),
                  h(
                    'span',
                    { style: { fontSize: 11, color: '#6b7280' } },
                    state.email ? maskEmail(state.email) : '',
                  ),
                ),
                !configured
                  ? h(
                      'div',
                      { style: { display: 'flex', flexDirection: 'column', gap: 6 } },
                      h('div', { style: { color: '#b45309', fontWeight: 600, fontSize: 12 } }, '还没配置账号'),
                      h(
                        'div',
                        { style: { color: '#6b7280', lineHeight: 1.7 } },
                        '打开 设置 → 天大算力，填邮箱和密码，点「保存并登录」。',
                      ),
                      h(
                        'div',
                        { style: { color: '#6b7280', lineHeight: 1.7 } },
                        '插件用这份凭据自动签到；凭据只存在本机 DSH 凭据库，不会上传。',
                      ),
                    )
                  : null,
                live
                  ? detailRow(t('balance'), money(live.balance))
                  : state.error
                    ? h('div', { style: { color: 'var(--dsw-alias-state-error-primary)' } }, state.error)
                    : null,
                live && live.streakDays !== null ? detailRow(t('streak'), live.streakDays + ' 天') : null,
                live
                  ? detailRow(
                      t('today'),
                      live.checkedInToday ? t('checked') : t('notChecked'),
                      live.checkedInToday ? styles.ok : styles.warn,
                    )
                  : null,
                live
                  ? detailRow(
                      t('credits'),
                      live.available +
                        ' / ' +
                        (live.maxAvailable === null ? '—' : live.maxAvailable) +
                        (live.pending ? '（' + t('pending') + ' ' + live.pending + '）' : ''),
                    )
                  : null,
                sub
                  ? detailRow(
                      '套餐',
                      sub.plan +
                        (sub.daysLeft !== null && sub.daysLeft !== undefined ? ' · 剩余 ' + sub.daysLeft + ' 天' : ''),
                    )
                  : null,
                sub && sub.monthlyLimit !== null
                  ? detailRow(
                      '本月额度',
                      money(sub.monthlyUsage) + ' / ' + money(sub.monthlyLimit) +
                        (sub.rate !== null && sub.rate !== undefined ? ' · ×' + sub.rate : '') +
                        (sub.rpm !== null && sub.rpm !== undefined ? ' · ' + sub.rpm + ' RPM' : ''),
                    )
                  : null,
                h(
                  'div',
                  { style: { display: 'flex', gap: 8, marginTop: 6, flexWrap: 'wrap', alignItems: 'center' } },
                  live && !live.checkedInToday
                    ? h(
                        'button',
                        {
                          type: 'button',
                          style: { ...styles.stripButton, ...(busy ? styles.buttonDisabled : {}) },
                          disabled: busy,
                          onClick: checkin,
                        },
                        busy ? '…' : t('checkin'),
                      )
                    : null,
                  h(
                    'button',
                    {
                      type: 'button',
                      style: {
                        ...styles.stripButton,
                        background: '#ffffff',
                        color: '#1f2329',
                        borderColor: '#d0d5dd',
                      },
                      disabled: busy,
                      onClick: reload,
                    },
                    t('refresh'),
                  ),
                  h(
                    'span',
                    { style: { marginLeft: 'auto', fontSize: 11, color: '#6b7280', alignSelf: 'center', whiteSpace: 'nowrap' } },
                    '设置 → 天大算力',
                  ),
                ),
              ),
              document.body,
            )
          : null

      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            ref: triggerRef,
            type: 'button',
            onClick: toggle,
            title: '天大算力平台：点击查看余额、签到与额度明细',
            style: styles.trigger,
          },
          h('span', { style: styles.brandLabel }, 'TJU平台用量'),
          h('span', summaryTone ? summaryTone : null, summary),
          h('span', { style: styles.caret }, open ? '▾' : '▴'),
        ),
        panel,
      )
    }

    function TjusaiIcon() {
      return h(
        'svg',
        {
          viewBox: '0 0 24 24',
          width: 16,
          height: 16,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.8,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('rect', { x: 3, y: 5, width: 18, height: 16, rx: 3 }),
        h('path', { d: 'M8 3v4M16 3v4M3 10h18' }),
        h('path', { d: 'M9 15.5l2 2 3.5-4' }),
      )
    }

    // The client context, kept for services that are only resolvable at read time.
    let clientContext = null
    function readModelDirectories() {
      try {
        return clientContext ? clientContext.get('modelDirectories') : null
      } catch {
        return null
      }
    }

    // Same predicate the model-selection plugin uses to hide its seat: an
    // addressed subagent session gets no model selector, so it gets this badge.
    function isAddressedSubagent(sessionId) {
      try {
        const sessions = clientContext ? clientContext.get('sessions') : null
        if (!sessions || typeof sessions.subagentAddress !== 'function') return false
        return sessions.subagentAddress(sessionId) !== undefined
      } catch {
        return false
      }
    }

    function ModelChip(props) {
      const sessionId = props.sessionId || (props.session && props.session.id) || ''
      const [current, setCurrent] = useState(null)
      useEffect(() => {
        if (!sessionId) return undefined
        let alive = true
        let unsubscribe = null
        try {
          const models = readModelDirectories()
          if (!models) return undefined
          const directory = models.directoryFor(sessionId)
          const read = () => {
            try {
              const snapshot = directory.store.getSnapshot()
              if (alive && snapshot && snapshot.current) setCurrent(snapshot.current)
            } catch {}
          }
          read()
          if (typeof directory.store.subscribe === 'function') {
            try {
              unsubscribe = directory.store.subscribe(read)
            } catch {}
          }
          queueMicrotask(() => {
            try {
              const pending = directory.load()
              if (pending && typeof pending.then === 'function') pending.then(read).catch(() => {})
            } catch {}
          })
        } catch {}
        return () => {
          alive = false
          if (typeof unsubscribe === 'function') {
            try {
              unsubscribe()
            } catch {}
          }
        }
      }, [sessionId])

      if (!current || !current.model) return null
      // Only where the model selector is absent; the parent conversation already
      // shows its own route in the composer.
      if (!isAddressedSubagent(sessionId)) return null
      return h(
        'span',
        {
          title: current.provider + '/' + current.model +
            (current.reasoningEffort ? ' · ' + current.reasoningEffort : ''),
          style: {
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            height: 22,
            padding: '0 8px',
            borderRadius: 999,
            border: '1px solid var(--dsw-alias-border-l1)',
            background: 'var(--dsw-alias-bg-layer-2)',
            color: 'var(--dsw-alias-label-secondary)',
            fontSize: 11,
            whiteSpace: 'nowrap',
          },
        },
        h('span', { style: { color: 'var(--dsw-alias-brand-primary)', fontWeight: 600 } }, '模型'),
        h('span', null, current.model),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        clientContext = ctx
        // A real string label: this build renders a function label as an empty row.
        ctx.slots.inject('settings.section.icon', () =>
          ctx.slots.register({ name: 'settings.section.icon', id: 'tjusai', order: 48 }, TjusaiIcon),
        )

        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'tjusai',
              order: 48,
              label: '天大算力',
            },
            SettingsPage,
          ),
        )

        ctx.slots.inject('conversation.session.header.utilities', () =>
          ctx.slots.register(
            { name: 'conversation.session.header.utilities', id: 'tjusai-model', order: 20 },
            ModelChip,
          ),
        )

        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            { name: 'conversation.composer.dock', id: 'tjusai-status', order: 6 },
            StatusStrip,
          ),
        )
      },
    }
  },
})
