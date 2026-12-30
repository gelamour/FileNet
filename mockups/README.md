# FileNet · UI 设计稿（静态原型 + PNG 截图）

个人私有网盘 **FileNet** 的第一轮界面设计稿，覆盖「文件管理」与「共享剪贴板」两块功能，全部为简体中文界面。
纯原生 HTML / CSS / JS，无构建步骤、无 CDN、无任何外网资源；图标为内联 SVG，照片/视频缩略图与预览大图均为手写的内联 SVG 场景插画，可作为后续真实缩略图的占位。

> **怎么看**：直接双击 `index.html` 打开总览页，点击缩略图或链接进入各页面。
> 所有状态都通过 URL 参数切换（例如 `files-desktop.html?state=drag`），无需服务器。

---

## 1. 页面清单

| # | 成对页面 | 桌面端（1440×900） | 手机端（390×844） | 说明 |
|---|----------|--------------------|-------------------|------|
| 01 | 登录 | `login.html` | `login-mobile.html` | 访问口令、显示/隐藏、记住这台设备（默认勾选）、当前设备与连接状态、五台设备的私有网络示意 |
| 02 | 文件管理 | `files-desktop.html` | `files-mobile.html` | 顶部栏 / 侧边栏 / 面包屑 / 工具栏 / 文件列表与网格 / 上传进度浮层 / 拖拽上传 / 空文件夹 / 移动端上传选项与上传中状态 |
| 03 | 共享剪贴板 | `clipboard-desktop.html` | `clipboard-mobile.html` | 输入框 + 粘贴 + 发送、最近内容卡片、一键复制、删除、清空全部、24 小时 / 50 条规则说明、空状态 |
| 04 | 图片 / 视频预览 | `preview.html` | `preview-mobile.html` | 桌面灯箱（上一张/下一张、下载、1:1、删除、底部缩略图条）；视频播放封面与进度条；手机端全屏预览 |
| 05 | 弹窗与反馈 | `modals.html` | `modals-mobile.html` | 新建文件夹、重命名、删除确认、Toast 与上传进度；手机端底部弹层（新建文件夹 / 重命名 / 删除确认） |

其他文件：

- `index.html` — 总览页：按「桌面端 / 手机端」成对列出全部页面，附设计规范速览。
- `assets/styles.css` — 全部样式与设计变量（颜色、圆角、阴影、响应式）。
- `assets/icons.js` — 内联 SVG 图标库、FileNet Logo、`data-ic` 自动替换。
- `assets/art.js` — 5 组手写 SVG 场景插画（古镇灯笼、山湖、客厅、烟花、樱花），用作图片/视频缩略图与预览大图。
- `assets/app.js` — 示例数据、文件列表渲染、弹窗、菜单、Toast、拖拽、上传进度、剪贴板、预览、手机底部弹层等交互。
- `shots/` — 21 张 PNG 截图（清单见下）。
- `README.md` — 本文件。

### 可直接体验的演示状态（URL 参数）

| 状态 | 地址 |
|------|------|
| 桌面端 · 拖拽上传提示 | `files-desktop.html?state=drag` |
| 桌面端 · 空文件夹 | `files-desktop.html?state=empty` |
| 桌面端 · 网格视图 | `files-desktop.html?view=grid` |
| 手机端 · 上传选项弹层 | `files-mobile.html?sheet=1` |
| 手机端 · 上传中 | `files-mobile.html?upload=1` |
| 剪贴板 · 桌面空状态 | `clipboard-desktop.html?state=empty` |
| 剪贴板 · 手机空状态 | `clipboard-mobile.html?state=empty` |
| 预览 · 视频（桌面 / 手机） | `preview.html?type=video` / `preview-mobile.html?type=video` |
| 手机端弹层 · 重命名 / 删除确认 | `modals-mobile.html?type=rename` / `modals-mobile.html?type=delete` |

---

## 2. 文件 ↔ 截图对应表

全部截图位于 `shots/`，共 **21 张**，全部由本机浏览器实际渲染生成，无失败。

| 截图文件 | 尺寸 | 对应页面 / 状态 | 生成方式 |
|----------|------|-----------------|----------|
| `index.png` | 1440×900 | `index.html` 总览页 | Chrome Headless |
| `login.png` | 1440×900 | `login.html` 桌面端登录 | Chrome Headless |
| `login-mobile.png` | 390×844 | `login-mobile.html` 手机端登录 | Orca 内置浏览器（移动视口） |
| `files-desktop.png` | 1440×900 | `files-desktop.html` 默认：列表视图 + 上传进度浮层 | Chrome Headless |
| `files-desktop-drag.png` | 1440×900 | `files-desktop.html?state=drag` 拖拽上传提示 | Chrome Headless |
| `files-desktop-empty.png` | 1440×900 | `files-desktop.html?state=empty` 空文件夹 | Chrome Headless |
| `files-desktop-grid.png` | 1440×900 | `files-desktop.html?view=grid` 网格视图 | Chrome Headless |
| `files-mobile.png` | 390×844 | `files-mobile.html` 默认文件页 | Orca 内置浏览器（移动视口） |
| `files-mobile-upload.png` | 390×844 | `files-mobile.html?sheet=1` 上传选项（从相册选择 / 选择文件） | Orca 内置浏览器（移动视口） |
| `files-mobile-uploading.png` | 390×844 | `files-mobile.html?upload=1` 手机端上传进度 | Orca 内置浏览器（移动视口） |
| `clipboard-desktop.png` | 1440×900 | `clipboard-desktop.html` 默认 | Chrome Headless |
| `clipboard-desktop-empty.png` | 1440×900 | `clipboard-desktop.html?state=empty` 空状态 | Chrome Headless |
| `clipboard-mobile.png` | 390×844 | `clipboard-mobile.html` 默认 | Orca 内置浏览器（移动视口） |
| `clipboard-mobile-empty.png` | 390×844 | `clipboard-mobile.html?state=empty` 空状态 | Orca 内置浏览器（移动视口） |
| `preview.png` | 1440×900 | `preview.html` 图片灯箱（IMG_2043.HEIC） | Chrome Headless |
| `preview-video.png` | 1440×900 | `preview.html?type=video` 视频灯箱（VID_20260115.mp4） | Chrome Headless |
| `preview-mobile.png` | 390×844 | `preview-mobile.html` 手机端图片预览 | Orca 内置浏览器（移动视口） |
| `preview-mobile-video.png` | 390×844 | `preview-mobile.html?type=video` 手机端视频预览 | Orca 内置浏览器（移动视口） |
| `modals.png` | 1440×900 | `modals.html` 三个弹窗 + Toast / 上传进度反馈 | Chrome Headless |
| `modals-mobile.png` | 390×844 | `modals-mobile.html` 新建文件夹底部弹层 | Orca 内置浏览器（移动视口） |
| `modals-mobile-delete.png` | 390×844 | `modals-mobile.html?type=delete` 删除确认底部弹层 | Orca 内置浏览器（移动视口） |

**截图说明**：桌面截图使用本机 Chrome 159 Headless（`--window-size=1440,900`、`--force-device-scale-factor=1`）。Windows 上的 Chrome Headless 有约 500px 的最小布局宽度，无法直接得到真实的 390px 视口，因此手机截图改用 Orca 内置浏览器设置 `390×844` 移动视口（`--mobile`）逐页截取；工具输出为 390×843，脚本用底部最后一行像素补齐 1px 至 390×844，不影响画面内容。

---

## 3. 设计取舍

### 配色

| 角色 | 色值 | 用途 |
|------|------|------|
| 主色（宝石蓝） | `#1D6FF2` | 主按钮、当前导航项、进度条、链接、Logo 渐变起点 |
| 辅助青 | `#12B3B0` | Logo 渐变终点、上传条终点、次级强调（重命名图标等） |
| 墨色 / 正文 | `#101828` / `#1D2939` | 标题与正文 |
| 次要文字 | `#667085` / `#98A2B3` | 辅助信息、时间、占位符 |
| 背景 / 卡片 | `#F5F7FB` / `#FFFFFF` | 页面底色与卡片，浅色为主 |
| 描边 | `#E7EBF2` | 卡片、输入框、分割线 |
| 危险 | `#D92D20` | 删除按钮、危险提示（只出现在危险操作） |

- 主色只用于「主操作 + 当前状态 + 进度」，大面积留给白与浅灰蓝，接近阿里云盘 / Google Drive 的克制感；文档类型（PDF 红、文本灰、Excel 绿）用低饱和底色区分。
- 上传进度使用「蓝 → 青」渐变，与 Logo 一致；成功/在线状态使用绿色小圆点 + 浅绿底。

### 字体

- 不加载任何外部字体：`MiSans → HarmonyOS Sans SC → PingFang SC → 微软雅黑 → Noto Sans SC → system-ui`，Windows 截图实际落到微软雅黑，macOS / iOS 会自动使用苹方。
- 桌面端：页面标题 24px、正文 14–15px、辅助信息 12–12.5px；行高 1.5–1.65。
- 手机端：最小字号 **14px**（包括卡片元信息、时间、说明文字），标题 23–24px，输入框 16px（避免 iOS Safari 聚焦时自动放大）。

### 布局要点

- **桌面端（1440×900）**：64px 顶栏 + 236px 侧边栏 + 流式主区（左右 32px 留白）。文件列表 10 行在首屏完整展示，行高 60px，兼顾信息密度与呼吸感；面包屑三级结构（全部文件 › 照片 › 2026 春节）。
- **上传进度浮层**：固定在右下角，宽 372px，展示 2 个进行中的大文件（`VID_20260115.mp4 42% · 3.2 MB/s`、`春节视频合集.zip 78% · 5.8 MB/s`），可暂停/取消/收起。
- **拖拽上传提示**：覆盖顶栏以下区域，半透明模糊背景 + 居中虚线卡片，明确提示目标文件夹与「仅通过 Tailscale 传输」。
- **空状态**：文件夹使用暖色文件夹插画 + 上传/新建两个动作；剪贴板使用剪贴板插画，分别给出可执行的下一步。
- **手机端（390×844）**：顶部「标题 + 面包屑 + 搜索框」，两列文件夹 / 文件网格，右下角 54px 高的胶囊悬浮「上传」按钮，底部 66px 双标签导航（文件 / 剪贴板）。所有可点区域 ≥ 44×44px（卡片、更多按钮、复制/删除、底部导航项、弹层选项）。
- **安全区适配**：`viewport-fit=cover`，顶栏、底部导航、FAB、弹层、预览操作栏均用 `env(safe-area-inset-top / bottom)` 预留安全区；页面禁止横向溢出。
- **手机端弹窗**：桌面端是居中弹窗（396px 宽），手机端统一改为底部弹层（顶部圆角 24px + 抓手条），缩小纵向空间占用并便于单手操作。
- **预览灯箱**：桌面端保留真实文件页作为压暗、模糊背景，顶部文件信息 + 下载 / 1:1 / 删除 / 关闭，左右 48px 圆形切换按钮，底部 8 张缩略图条 + `+4`；视频状态额外提供居中播放按钮、进度条、音量、1080P 与全屏控件。
- **交互演示**（均为前端内存模拟，不写入任何数据）：
  - 文件页：列表/网格切换、4 种排序、按名称过滤、更多菜单（下载 / 重命名 / 移动到… / 删除）、新建文件夹、重命名、删除确认、移动弹窗、上传面板暂停/取消/收起、真实拖拽事件提示、点击图片/视频进入预览。
  - 登录页：显示/隐藏口令、空值校验；点击「进入 FileNet」约 0.6 秒后跳转到 `files-desktop.html`（手机端跳转 `files-mobile.html`）。
  - 剪贴板：粘贴（读取系统剪贴板，失败则提示）、发送（插入「刚刚 · 书房主机」）、复制（真实写入剪贴板并提示「已复制」）、删除、清空全部二次确认。
  - 手机端：上传选项弹层（调用相册 `accept="image/*,video/*"` 与文件选择器）、上传进度条、卡片「更多」底部菜单（下载 / 重命名 / 移动 / 删除确认）。

### 示例数据

- 桌面文件页（2026 春节）：文件夹 `视频原片`、`除夕夜`、`返程与账单`；文件 `IMG_2043.HEIC`、`IMG_2044.HEIC`、`VID_20260115.mp4`（1.24 GB · 02:14）、`客厅效果图.jpg`、`装修图纸.pdf`、`会议纪要.txt`、`春节预算表.xlsx`。
- 侧边栏快捷文件夹：`2026 春节照片`、`装修图纸`、`工作资料`、`待整理`；存储空间 168 GB / 512 GB（33%）。
- 剪贴板 6 条：`明天下午三点老地方见`（iPhone · 2 分钟前）、`https://example.com/2026-spring-photos`（公司电脑 · 18 分钟前）、装修师傅电话、取件码、返程车次、Wi-Fi 密码。

---

## 4. 留给用户确认的开放问题

1. **主色与风格**：目前是宝石蓝 `#1D6FF2` + 青绿 `#12B3B0`，浅色为主。是否想换主色（例如更偏青绿或深蓝）？这一轮是否需要同时出深色模式？
2. **登录与设备管理**：「记住这台设备」默认 30 天，是否合适？需不需要一个「已登录设备列表 / 踢掉某台设备」的设置页？
3. **删除与回收站**：当前设计是「二次确认后彻底删除，不可恢复」。是否要改为回收站（保留 30 天 / 手动清空）？这会增加一个回收站入口与页面。
4. **同名文件与上传细节**：上传遇到同名文件时，是自动重命名（如 `IMG_2043 (1).HEIC`）、覆盖前询问，还是保留两者？桌面拖拽提示里写了「整个文件夹」，是否需要真正支持文件夹上传？超大视频断点续传 / 暂停后刷新是否保留队列？
5. **剪贴板边界**：本轮仅纯文本；是否需要支持图片或小文件？50 条满时是「自动清除最早一条」（当前文案）还是禁止继续发送？来源设备名（书房主机 / 公司电脑 / iPhone / iPad）是由每台设备首次访问时自己填写，还是从 Tailscale 设备名自动读取？
6. **预览与视频**：视频是否保持现在的「灯箱内播放」，还是允许在列表/网格里静音预览？HEIC 在非 Safari 浏览器（如 Windows Chrome）下无法直接显示，是否由服务端统一转码为 JPEG 缩略图与预览图？手机端预览大图目前是 4:3 完整展示，是否希望改为铺满屏幕的裁切预览？
7. **「最近」与全局搜索**：设计稿里侧边栏「最近」和顶栏搜索目前只做入口/当前文件夹过滤演示；本轮实际范围是否需要「最近上传/修改」列表与跨文件夹全局搜索？
8. **手机端导航与设置**：底部导航目前只有「文件 / 剪贴板」两项，设置放在文件页右上角；是否需要把「设置 / 我的」加成第三个 Tab？
9. **视图偏好**：桌面端默认「列表视图 + 最近修改」，是否需要按设备记住上次选择的列表/网格与排序方式？
10. **手机元信息字号**：为满足「字号不小于 14px」，卡片的大小/时长元信息也用了 14px，会让卡片略高；是否接受，还是允许元信息降到 12–13px 以换取更紧凑的网格？
