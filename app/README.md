# FileNet · 我的私有网盘（自托管应用）

FileNet 是一款轻量、零第三方依赖、专为个人多设备私有网络（Tailscale）设计的自托管网盘、当天临时中转与跨设备共享剪贴板应用。界面采用 **「鼠尾草绿 + 米白」**（参考 `filenet-concept` 原型）浅色 / 深色（松墨绿）/ 跟随系统三态外观，纯原生 Node.js 运行，**无需执行 `npm install`**，断网内网环境开箱即用。

> 完整的 Tailscale 组网配置、手机端使用说明与常见问题排查，见仓库根目录 [`../README.md`](../README.md)。

---

## 运行环境

- **Node.js**：推荐 v20 及以上（当前验证环境：v24.18.0）
- **可选依赖**：`ffmpeg`（在 PATH 中自动检测，用于生成图片/视频缩略图与 HEIC 预览缓存；未安装时自动回退为高清 SVG 图标，不影响任何核心功能）

---

## 1. 启动与热更新

双击运行 [`start-filenet.bat`](start-filenet.bat)，或在 PowerShell 中执行：

```powershell
.\start-filenet.ps1
```

- 上述脚本在启动服务前会自动运行 `server/start-umi.mjs` 检测并拉起本机 **Umi-OCR**（按「主机配置 `ocrExePath` → `tools/Umi-OCR/` / `app/tools/` → `PATH`」顺序查找；Umi-OCR v2.1.5 默认开启 `127.0.0.1:1224` HTTP 服务，若已在运行或未安装则自动跳过，不阻塞 FileNet 启动）。
- 上述脚本默认启用 `node --watch --watch-path=server` 热启动：修改 `server/` 下代码会自动重启服务。
- 前端静态资源（`public/`）自动附带基于文件修改时间的 `?v=` 版本号，并返回 `Cache-Control: no-cache` + `ETag`/`304`，修改后浏览器刷新即生效。
- 如需关闭热启动，可直接运行：
  ```powershell
  node server\index.mjs
  ```

首次启动时，终端会打印本机访问地址与自动检测到的 Tailscale 内网地址：
- 本机访问：`http://127.0.0.1:3890`
- Tailscale 访问：`http://100.x.x.x:3890`

在**存储主机本机浏览器**打开 `http://127.0.0.1:3890` 完成首次初始化（设置存储根目录、访问口令、网络监听范围）。

> **安全说明**：首次初始化与后续「主机配置」页面均由服务端严格限制仅允许本机回环地址（`127.0.0.1` / `::1`）访问，防止其他设备修改存储路径或配置。

---

## 2. 核心功能概览

- **共享剪贴板（默认首页）**：
  - 支持文字与位图图片共享（PNG / JPG / GIF / WebP / BMP，单张 ≤ 15 MB，拒绝 SVG/HTML 等非位图格式），支持 `Ctrl+V` 粘贴、图片选择、拖拽上传、附加说明、大图预览与下载。
  - **微信式图片内直接选字复制 & 长按菜单（Umi-OCR）**：在灯箱打开剪贴板图片后，后台自动调用 Umi-OCR 获取文字与像素坐标（`blocks`）并在原图上叠加透明可选文字层，支持直接拖选/`Ctrl+C` 复制局部文字及顶部 **「框选」** 高亮切换；灯箱同时支持 **100%–500%** 缩放与拖拽平移（滚轮、双击/双指、`+`/`-`/`0` 及底部缩放按钮，文字层同步缩放）。同时支持长按图片（桌面端也支持右键）弹出 **`识别文字` / `查看大图` / `下载`** 小菜单，弹窗内支持结果缓存、编辑复制、一键「发到剪贴板」与「重新识别」。
  - 通过 SSE 实时同步到所有在线设备；默认保留 24 小时、最多 50 条，过期自动清理记录、图片文件及 OCR 缓存。
  - **进入网页自动读取设备剪贴板**：可作为全局配置项（`autoReadClipboard`）在任一设备切换，经 `PUT /api/preferences` 与 SSE 实时同步到全部端（仅在 `https://` 或 `localhost` / `127.0.0.1` 安全上下文生效，iOS Safari 可能仍限制无手势读取）。
- **临时中转（仅保留当天）**：
  - 隐藏保存在 `<storageRoot>/.filenet-temp/`，不出现在正式文件夹列表中；按存储主机本地日期判定，**次日 00:00 自动清理**。
  - 支持多选/拖拽上传、手机端「从相册中转」、缩略图与视频灯箱预览（`Range 206`）、SSE 实时同步，以及一键「转存」到「我的文件」。
- **我的文件**：
  - 整页拖拽与多选大文件流式上传（同名自动重命名）、新建文件夹、重命名、移动、删除、图片/视频灯箱预览。
  - **存储空间显示**：仅计算并显示 `storageRoot` 所在磁盘分区的盘符（如 `D盘`）、剩余空间、剩余百分比及总计/已用容量（支持 `TB` 单位，≥85% 警告色、≥95% 红色）。
- **主机配置（仅本机回环）**：
  - 在本机登录点击「主机配置」，可修改存储根目录（含唤起资源管理器按钮）、访问口令、监听模式与端口、剪贴板保留时长/最大条数、自动读取剪贴板开关、缩略图开关、**Umi-OCR 接口地址**（含「测试连接」按钮）与 **Umi-OCR 程序路径**（`ocrExePath`）。

---

## 3. 防火墙与网络监听说明

- **默认模式（`tailscale-local`，推荐）**：仅绑定 `127.0.0.1` 和检测到的 Tailscale IPv4（`100.64.0.0/10`）网卡，不会监听普通局域网或公网接口。
- **全接口模式（`all`）**：绑定 `0.0.0.0`，如需同一 Wi-Fi 下免 Tailscale 访问，可在主机配置中切换并重启。
- **Windows 防火墙**：以管理员身份运行 PowerShell 放行 TCP `3890`：
  ```powershell
  New-NetFirewallRule -DisplayName "FileNet (Tailscale)" -Direction Inbound -Protocol TCP -LocalPort 3890 -Action Allow
  ```

---

## 4. 目录结构与自动化测试

```text
app/
├── server/
│   ├── index.mjs         # HTTP 服务、路由、鉴权、Tailscale 绑定、动态资源版本、优雅退出
│   ├── config.mjs        # config.json 原子读写、scrypt 口令、HMAC 会话、磁盘盘符/剩余空间统计
│   ├── files.mjs         # 安全路径防护、流式上传、Range 206 视频流、ffmpeg 缩略图缓存
│   ├── clipboard.mjs     # 剪贴板文字/图片持久化、魔数校验、OCR 缓存、TTL/数量裁剪、SSE 实时广播
│   ├── ocr.mjs           # Umi-OCR HTTP 客户端（地址校验、连通检测、结果解析）
│   ├── start-umi.mjs     # 启动脚本调用的 Umi-OCR 自动检测与拉起助手
│   └── tempfiles.mjs     # 当天临时中转文件存储、次日自动清理、转存、SSE 实时广播
├── public/
│   ├── index.html        # 单页入口
│   ├── styles.css        # 鼠尾草绿（浅色 / 松墨绿深色）双主题 + 响应式手机样式
│   ├── icons.js          # 统一线条内联 SVG 图标库
│   └── app.js            # 前端状态管理、XHR 流式上传队列、灯箱、主机配置弹窗
├── test/
│   └── smoke.mjs         # 端到端自动化测试（node:test）
├── config.example.json   # 空白配置模板
├── start-filenet.bat     # Windows 双击启动脚本（纯 ASCII + CRLF，含热启动）
├── start-filenet.ps1     # PowerShell 启动脚本（含热启动）
└── README.md             # 本说明文档
```

运行自动化测试（使用独立临时目录和随机端口，不会污染正式配置）：

```powershell
node --test test/smoke.mjs
```
