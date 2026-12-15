# 天大算力平台（TJUSAI）companion

管理 https://tjusai.xzinfra.com 的两件事：**每天自动签到**，以及**把平台当前模型清单接进 DSH（如 18 个）**。

## 它做什么

- **自动签到（两种时机）**
  - `启动 DSH 时`（默认）：插件启动后约 3 秒检查一次，今天还没签就签；已签就跳过。不看钟点、不轮询。
  - `每天定时`：到了设定时间（默认 08:30，北京时间）自动签，适合长期不关 DSH 的情况。
  - 已签到再调用会返回 `CHECKIN_ALREADY_TODAY`，插件识别为「已完成」而不是失败，所以重启、多次触发都不会重复出错。
- **额度刷新**：签到奖励的是「额度刷新次数」，必须被消费掉才会真正恢复当日额度（否则 `/v1/chat/completions` 会返回 `403 SUBSCRIPTION_NOT_FOUND`）。插件会调用 `PUT /api/v1/quota-refresh/auto-consume` 打开平台的自动消费。
- **状态面板**
  - 设置 → 天大算力：账号表单（邮箱/密码）、余额、连续签到天数、今日是否已签到、可用额度刷新次数、自动签到开关、签到时机（启动时 / 每天定时）、自动消费开关、立即签到按钮。
  - 输入框上方的一条状态条：余额 / 连续签到 / 今日状态 / 可用次数，未签到时带「立即签到」按钮。
- **模型工具**
  - `tjusai_status`：读取账户与签到状态。
  - `tjusai_checkin`：立刻签到（幂等），返回签到后的状态。

## 凭据

邮箱与密码保存在本机 DSH 凭据库（`.credentials.yaml`）的 refs：`TJUSAI_EMAIL`、`TJUSAI_PASSWORD`，与 API Key（`TJU_API_KEY`）放在同一处，不写进配置文件，也不出现在对话里。

登录走 `POST /api/v1/auth/login`，access token 20 分钟缓存，401 时自动重新登录。

## 模型接入

本插件**不**替你改 `llm-pi-ai` 的 provider 配置：bundle patch 一旦指向 `llm-pi-ai`，整个 `config` 会被替换，用户已有的其他 provider 会被清掉。

### A. 设置界面（推荐）

设置 → 模型 → 添加提供方：

| 字段 | 值 |
|---|---|
| Base URL | `https://tjusai.xzinfra.com/v1` |
| 协议 | OpenAI Responses（`/v1/responses` 与 `/v1/chat/completions` 平台都支持） |
| API Key | 平台「API 密钥」页新建的 `sk-...` |

### B. 配置文件（高级，需自行合并）

在 profile 的 `cordis.patch.yml` 里，把下面这个 provider **合并进**你已有的 `llm-pi-ai` 配置（保留原有 provider）：

```yaml
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  disabled: false
  config:
    providers:
      tju:
        displayName: 天津大学人工智能学院算力平台
        apiKeyEnv: TJU_API_KEY
        api: openai-responses
        baseURL: https://tjusai.xzinfra.com/v1
        models:
          - { id: DeepSeek-V4-Flash, name: DeepSeek-V4-Flash, contextWindow: 200000, input: [text, image] }
          - { id: DeepSeek-V4.1-Flash, name: DeepSeek-V4.1-Flash, contextWindow: 200000, input: [text, image] }
          - { id: GLM-5.3, name: GLM-5.3, contextWindow: 200000, input: [text, image] }
          - { id: kimi-k3, name: Kimi-K3, contextWindow: 256000, input: [text, image] }
          - { id: Qwen3.8-27B, name: Qwen3.8-27B, contextWindow: 128000, input: [text, image] }
          - { id: MiniMax-M3, name: MiniMax-M3, contextWindow: 200000, input: [text, image] }
          - { id: glm-5.4, name: GLM-5.4, contextWindow: 200000, input: [text, image] }
          - { id: MiniMax-M4, name: MiniMax-M4, contextWindow: 200000, input: [text, image] }
      # ...保留你原有的其他 provider...
```

`GET /tjusai-web/models` 可以核对已经注册了多少个模型（返回 `hasTju` 与 model id 列表）。

## 配置项（bundle patch 中）

```yaml
- insert:
    - id: tjusai
      name: '@local/tjusai-companion'
      config:
        baseURL: https://tjusai.xzinfra.com
        autoCheckin: true         # 关掉就只保留手动签到
        trigger: startup          # startup = 启动 DSH 时签到；daily = 每天定时
        checkinAt: '08:30'        # 仅 trigger: daily 时使用
        autoConsume: true         # 自动打开平台的额度刷新自动消费
```

面板上的开关会通过 DSH 的 config editor 写回 profile 的 `cordis.patch.yml`。

## 面板接口

宿主插件在同源 `/tjusai-web` 下提供：

- `GET /state` — 账号是否已配置、设置项、平台实时状态
- `GET /models` — 已注册的 LLM provider 与 `tju` 的模型列表
- `POST /checkin` — 立即签到（幂等）
- `POST /account` — 保存邮箱/密码到凭据库
- `POST /settings` — 保存 `autoCheckin` / `trigger` / `checkinAt` / `autoConsume`

## 已知限制

- `trigger: startup` 只在 DSH 启动（或插件重载）时检查一次；如果 DSH 连续开好几天不重启，那几天不会自动签到，需要切成 `daily` 或手动点「立即签到」。
- 账号若被要求二次验证（`temp_token`），插件无法自动完成，会明确报错。
- 具体模型的实际上下文窗口以平台为准，`contextWindow` 是保守估计，可在 `cordis.patch.yml` 里调整。
- 自动消费开关依赖平台的 `quota-refresh/auto-consume` 接口；若平台改成必须指定订阅，需要在网页端确认。
- 改了插件代码后要重启 DSH 才会装载新的宿主模块（只刷新页面只会更新界面代码）。
