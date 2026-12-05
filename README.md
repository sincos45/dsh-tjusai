# dsh-tjusai

天津大学人工智能学院算力服务平台（[tjusai.xzinfra.com](https://tjusai.xzinfra.com)）的 DeepSeek Harness 插件：**每天自动签到**、**额度刷新处理**、**订阅/额度面板**，以及子代理会话标题栏的**模型徽标**。

> 个人自用工具。请自行确认所在平台的服务条款是否允许自动化操作，风险自负（见文末）。

![面板](docs/screenshots/panel.png)

未登录时（刚装上，或点了「退出登录」）：底栏只显示 `TJU平台用量 未登录`，点开是配置引导。

![未登录](docs/screenshots/signed-out.png)

## 功能

- **自动签到**，两种时机
  - `启动 DSH 时`（默认）：插件启动后约 3 秒检查一次，今天还没签就签，已签就跳过
  - `每天定时`：到点（默认北京时间 08:30）自动签
  - 已签到再调用会被平台拒绝（`CHECKIN_ALREADY_TODAY`），插件识别为"已完成"而不是失败
- **额度刷新**：签到奖励的是"额度刷新次数"而非额度本身；插件会打开平台的 `auto-consume`，让刷新次数自动用掉
- **面板**：设置 → 天大算力
  - 账号（邮箱/密码，存本机凭据库）
  - 余额、连续签到、今日状态、可用刷新次数
  - 订阅套餐、剩余天数、本月已用/总额度、倍率、RPM
  - 自动签到开关、签到时机、签到时间、自动消费开关
- **底栏一句话 + 弹层**：输入框下方只显示 `天大算力 ¥5.00 · 本月 ¥0.47/¥18.00`，点开才是明细（不会再挤占输入框那一栏）
- **模型徽标**：只有**子代理会话**（DSH 故意不渲染模型选择器的那些会话）在标题栏右侧显示 `模型 GLM-5.3`，普通会话不显示
- **两个模型工具**：`tjusai_status`、`tjusai_checkin`

## 安装

```bash
# 1) 从本仓库目录安装（本地目录安装会链接该目录）
dsh plugin --profile <profile> add /path/to/dsh-tjusai
# 2) 或在 DeepSeek Harness 的 Plugins 页面用 “Add plugin” 选择本目录
```

安装后重启一次 Harness（宿主模块与客户端包都要重新加载），然后打开 **设置 → 天大算力** 填邮箱和密码。

## 模型接入（不在本仓库内）

插件**不**替你改 `llm-pi-ai` 的 provider 配置 —— 那会覆盖你已有的所有 provider。请二选一：

**A. 设置界面（推荐）**：设置 → 模型 → 添加提供方

| 字段 | 值 |
|---|---|
| Base URL | `https://tjusai.xzinfra.com/v1` |
| 协议 | OpenAI Responses |
| API Key | 在平台「API 密钥」页新建的 `sk-...` |

**B. 配置文件（高级）**：把 `docs/DETAIL.md` 里的 `tju` provider 片段合并进你 profile 的 `cordis.patch.yml`（注意 `llm-pi-ai` 的 `config` 是**整体替换**，要保留你已有的 provider）。

## 配置

bundle patch 里的默认值：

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

面板上的开关会通过 DSH 的 config editor 写回 profile 的 `cordis.patch.yml`。

## 凭据

邮箱与密码保存在本机 DSH 凭据库（`.credentials.yaml`）的两个 ref：`TJUSAI_EMAIL`、`TJUSAI_PASSWORD`。不写入配置文件，不随插件分发。

## 面板接口（同源 /tjusai-web）

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/state` | 是否已配置、设置项、平台实时状态（含订阅） |
| GET | `/models` | 已注册的 LLM provider 与 `tju` 的模型列表 |
| POST | `/checkin` | 立即签到（幂等） |
| POST | `/account` | 保存邮箱/密码到凭据库 |
| POST | `/logout` | 退出登录：清除 `TJUSAI_EMAIL` / `TJUSAI_PASSWORD` 并重置 token |
| POST | `/settings` | 保存 `autoCheckin` / `trigger` / `checkinAt` / `autoConsume` |

## 已知限制

- `trigger: startup` 只在 DSH 启动（或插件重载）时检查一次；DSH 连续开几天不重启就不会自动签，可切 `daily`
- 账号若被要求二次验证（`temp_token`），插件无法自动完成，会明确报错
- 平台改版（接口、验证码、必须指定订阅）会让插件失效，需要跟进
- 模型的实际上下文窗口以平台为准，`contextWindow` 是保守估计

## 风险声明

- 本插件会**自动化登录并调用签到/额度接口**。请先确认平台的用户协议与公告是否允许；由此产生的后果（限流、封号、额度收回等）由使用者自负
- 请只对自己的账号使用，不要拿它批量操作他人账号
- 插件会在本机保存邮箱与密码明文（DSH 凭据库文件），请自行评估

## License

[MIT](LICENSE)
