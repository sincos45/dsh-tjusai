# dsh-tjusai

> DeepSeek Harness 插件：把「天津大学人工智能学院算力服务平台」（[tjusai.xzinfra.com](https://tjusai.xzinfra.com)）的每日签到、额度刷新、订阅用量做成一个常驻小面板，并给子代理会话补上「这个子代理用的哪个模型」的标识。

**English TL;DR** — A DeepSeek Harness plugin for the TJUSAI compute platform: daily check-in (on DSH start or at a fixed time), quota-refresh handling, an at-a-glance usage popover above the composer, a settings page, and a model badge for subagent sessions. MIT. Chinese docs below.

> 个人自用工具。请先确认平台的服务条款是否允许自动化操作，风险自负（见 [风险声明](#风险声明)）。

---

## 截图

正常状态（点底栏那一行展开明细）：

![面板](docs/screenshots/panel.png)

未登录状态（刚装上，或点了「退出登录」）：

![未登录](docs/screenshots/signed-out.png)

设置页（设置 → 天大算力）：

![设置页](docs/screenshots/settings.png)

---

## 功能

- **自动签到**，两种时机
  - `启动 DSH 时`（默认）：插件启动后约 3 秒检查一次，今天没签就签，已签跳过
  - `每天定时`：到点（默认北京时间 08:30）自动签
  - 平台对重复签到返回 `CHECKIN_ALREADY_TODAY`，插件识别为「已完成」而不是失败，所以重启、多次触发都不会报错
- **额度刷新**：签到奖励的是「额度刷新次数」而非额度本身；插件会把平台的 `auto-consume` 打开，让次数到账后自动用掉
- **底栏一条 + 明细弹层**：`TJU平台用量 ¥5.00 · 本月 ¥0.47/¥18.00`，点开才是余额、连续签到、今日状态、刷新次数、套餐与月度额度
- **设置页**：账号（邮箱/密码）、各项开关、退出登录、立即签到
- **子代理标题栏模型徽标**：只有子代理会话（DSH 故意不渲染模型选择器的那些）显示 `模型 GLM-5.3`
- **两个模型工具**：`tjusai_status`、`tjusai_checkin`

---

## 安装

装完**重启一次 Harness**（宿主模块与客户端包都要重新加载；只刷新页面只会更新界面部分）。

### A. 本地目录

```bash
dsh plugin --profile <profile> add /path/to/dsh-tjusai
```

或在 DeepSeek Harness 的 **Plugins** 页面用 **Add plugin** 选择本目录。

### B. 预构建 tgz（Release 附件，无需 npm）

```bash
dsh plugin --profile <profile> add https://github.com/sincos45/dsh-tjusai/releases/download/v1.0.5/dsh-tjusai-1.0.5.tgz
```

### C. 从 npm（发布后）

```bash
dsh plugin --profile <profile> add dsh-tjusai
```

---

## 快速开始

1. 安装插件并重启 Harness
2. 打开 **设置 → 天大算力**，填邮箱与密码，点 **保存并登录**
3. 输入框下方的底栏出现 `TJU平台用量 ¥5.00 · 本月 …` —— 点它能看到全部明细
4. **设置 → 模型 → 添加提供方**：Base URL `https://tjusai.xzinfra.com/v1`、协议 `OpenAI Responses`、API Key 填平台「API 密钥」页的 `sk-...`
5. 在输入框的模型选择器里切到该提供方的模型即可

---

## 界面说明

### 底栏（输入框上方）

三种状态，都是一行：

| 状态 | 显示 |
|---|---|
| 没配置账号 | `TJU平台用量 未登录`（琥珀色） |
| 配置了但请求失败 | `TJU平台用量 连接失败`（红色） |
| 正常 | `TJU平台用量 ¥5.00 · 本月 ¥0.47/¥18.00` |

点它打开明细弹层（再点一次 / 点面板外 / 按 `Esc` 关闭）。

### 明细弹层

余额、连续签到、今日是否已签到、可用刷新次数（含「待生效」）、套餐名与剩余天数、本月已用/总额度、倍率、RPM，以及 `刷新状态`（未签到时还会多一个 `立即签到`）。纯白卡片，不占用输入框那一栏。

### 设置 → 天大算力

- 账号：邮箱、密码、`保存并登录`、`退出登录`（两次点击确认）
- 自动签到开关、签到时机（启动时 / 每天定时）、签到时间、自动消费额度刷新
- 模型路由提示

### 子代理会话标题栏

子代理会话的标题栏右侧会出现 `模型 <model>` 徽标。普通会话不显示——那里输入框本来就有模型控件，避免重复。

---

## 自动签到是怎么工作的

- 每个北京时间自然日最多签一次：`trigger: startup` 在插件启动（DSH 启动或插件重载）后约 3 秒检查；`trigger: daily` 每 5 分钟检查一次是否到了 `checkinAt`
- 签到成功后立即调用平台 `PUT /api/v1/quota-refresh/auto-consume {enabled:true}`
- 登录态用 `POST /api/v1/auth/login` 获取，缓存 20 分钟，遇到 401 自动重登
- 账号若被要求二次验证（`temp_token`），插件会明确报错，不会硬试

---

## 模型接入

本插件**不**改你的 `llm-pi-ai` 配置：bundle patch 一旦指向 `llm-pi-ai`，整份 `config` 会被替换，你已有的所有 provider 都会被清掉。

### A. 设置界面（推荐）

设置 → 模型 → 添加提供方：

| 字段 | 值 |
|---|---|
| Base URL | `https://tjusai.xzinfra.com/v1` |
| 协议 | OpenAI Responses（`/v1/responses` 与 `/v1/chat/completions` 平台都支持） |
| API Key | 平台「API 密钥」页新建的 `sk-...` |

### B. 配置文件（高级）

把下面这段 **合并进** 你 profile 的 `cordis.patch.yml` 里已有的 `llm-pi-ai` 配置（保留原有 provider）：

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

核对是否生效：`GET /tjusai-web/models` 返回 `hasTju: true` 与模型 id 列表。

---

## 配置项

bundle patch 的默认值（可在 profile 的 `cordis.patch.yml` 覆盖，面板上的开关也会写回那里）：

```yaml
- insert:
    - id: tjusai
      name: 'dsh-tjusai'
      config:
        baseURL: https://tjusai.xzinfra.com
        autoCheckin: true      # false = 只保留手动签到
        trigger: startup       # startup = 启动时签到；daily = 每天定时
        checkinAt: '08:30'     # 仅 trigger: daily 时使用
        autoConsume: true      # 自动打开平台的额度刷新自动消费
```

---

## 面板接口

宿主插件在同源 `/tjusai-web` 下提供：

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/state` | 是否已配置、设置项、平台实时状态（含订阅） |
| GET | `/models` | 已注册的 LLM provider 与 `tju` 的模型列表 |
| POST | `/checkin` | 立即签到（幂等） |
| POST | `/account` | 保存邮箱/密码到凭据库 |
| POST | `/logout` | 退出登录：清除 `TJUSAI_EMAIL` / `TJUSAI_PASSWORD` 并重置 token |
| POST | `/settings` | 保存 `autoCheckin` / `trigger` / `checkinAt` / `autoConsume` |

---

## 模型工具

| 工具 | 说明 |
|---|---|
| `tjusai_status` | 读取余额、连续签到、今日状态、可用刷新次数、订阅信息 |
| `tjusai_checkin` | 立刻签到（幂等），返回签到后的状态 |

---

## 常见问题

**底栏显示「未登录」** — 还没填账号，或点了退出登录。打开弹层按提示到 设置 → 天大算力 填写。

**调用模型返回 `403 SUBSCRIPTION_NOT_FOUND`** — 账号没有生效中的订阅。到「钱包与套餐」领免费套餐（学院补贴，30 天，可重复领），或确认你的 API Key 属于订阅对应的服务分组。

**模型列表里没有 tju** — 说明 provider 没配好：按 [模型接入](#模型接入) 检查 Base URL、协议、API Key；`GET /tjusai-web/models` 里看 `hasTju`。

**子代理页面看不到模型徽标** — 徽标只在「被寻址的子代理会话」显示；普通会话故意不显示（输入框里已有模型控件）。

**改了代码没反应** — 只改 `client.js` 刷新页面即可；改了 `index.js`（宿主）必须重启 Harness。

**密码存在哪里** — 本机 DSH 凭据库 `.credentials.yaml` 的 `TJUSAI_EMAIL` / `TJUSAI_PASSWORD` 两个 ref；不写配置文件，不上传。

---

## 已知限制

- `trigger: startup` 只在插件启动时检查一次；DSH 连续开几天不重启就不会自动签，需要切 `daily`
- 账号若被要求二次验证，插件无法自动完成
- 平台改版（接口、验证码、必须指定订阅）会让插件失效，需要跟进
- 模型的实际上下文窗口以平台为准，示例里的 `contextWindow` 是保守估计

---

## 风险声明

- 本插件会**自动化登录并调用签到/额度接口**。请先确认平台的用户协议与公告是否允许；由此产生的后果（限流、封号、额度收回等）由使用者自负
- 请只对自己的账号使用
- 插件会在本机保存邮箱与密码明文（DSH 凭据库文件），请自行评估

---

## 开发

```
index.js            宿主：登录、签到调度、平台 API、/tjusai-web 路由、模型工具
client.js           客户端：设置页、底栏 + 弹层、子代理标题栏徽标
cordis.patch.yml    bundle patch（只插入 tjusai 一行）
locale/{zh,en}.json Plugin Manager 的标题/描述/详情
docs/DETAIL.md      详情页文档
docs/screenshots/   README 用图
```

本地调试安装：

```bash
dsh plugin --profile <profile> add /path/to/dsh-tjusai
```

宿主代码改动后需要重启 Harness 才生效；客户端改动刷新页面即可。

---

## License

[MIT](LICENSE)
