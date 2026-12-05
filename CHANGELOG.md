# Changelog

## 1.0.1 — 2026-12-05

- 底栏标签改为 **TJU平台用量**，使用北洋蓝 `#00468C`（天大标准色 C100 M70 Y0 K0 / PANTONE 2955 C）加粗显示
- 明细弹层改为**纯白卡片**（`#ffffff` + `#e5e7eb` 描边 + 柔和投影），文字与按钮配色同步调整为深灰，不再依赖主题 token
- 弹层标题同样使用北洋蓝

## 1.0.0 — 2026-12-05

首个公开版本，整理自个人安装版 1.4.1。

- 自动签到：`trigger: startup`（启动时）与 `trigger: daily`（每天定时）两种时机
- 签到后自动打开平台的额度刷新自动消费（`quota-refresh/auto-consume`）
- 设置 → 天大算力：账号、余额、连续签到、今日状态、刷新次数、订阅套餐/剩余天数/本月额度/倍率/RPM
- 输入框下方压缩为一行 `天大算力 ¥5.00 · 本月 ¥0.47/¥18.00`，点开为明细弹层（Esc/点外关闭）
- 子代理会话标题栏显示模型徽标（普通会话不显示，避免与输入框模型控件重复）
- 模型工具：`tjusai_status`、`tjusai_checkin`
- 面板接口：`/tjusai-web/{state,models,checkin,account,settings}`
- 邮箱在界面上做掩码显示（`3***1@tju.edu.cn`）
- 移除未使用的 `/session-model` 宿主路由（模型徽标改为客户端直读 `ctx.modelDirectories`）
