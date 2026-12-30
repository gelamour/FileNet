# FileNet

个人多设备私有网盘、当天临时中转与跨设备实时共享剪贴板（基于 Node.js 零第三方依赖 + Tailscale 内网访问）。

> 仓库仅包含源码、空白配置模板与 UI 原型，已通过 `.gitignore` 排除 `app/config.json`、`app/state/`、`app/data/` 等个人运行数据。

## 目录结构

- [`app/`](app/) — 完整可运行的 FileNet 服务端与前端（零依赖 Node.js，直接运行 `start-filenet.bat` / `start-filenet.ps1`）
  - 首次启动会在本机浏览器打开 `http://127.0.0.1:3890` 完成初始化向导（详见 [`app/README.md`](app/README.md)）
  - 配置结构参考 [`app/config.example.json`](app/config.example.json)
- [`agvUI/`](agvUI/) — 「静谧书房 · Calm Vault」浅色 / 深色双主题 UI 原型与截图（当前应用采用的视觉基准）
- [`mockups/`](mockups/) — 第一版静态 HTML 原型与截图
- [`prompts/`](prompts/) — 模型横向对比用的 UI 提示词与评分清单

## 快速启动

```powershell
cd app
.\start-filenet.ps1
# 或直接双击 app\start-filenet.bat
```
