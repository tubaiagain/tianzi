# 天资 · 私人空间

天资是一个以文字为主的个人知识与创作空间，提供知识库、小记、技能点、财产概览、小说创作和待办。网页适配桌面和手机；登录 Supabase 后可在网页和安卓外壳之间同步云端记录。

## 当前功能

- **知识库：** 保存、搜索和整理文字记录。
- **小记：** 富文本正文支持图标栏与快捷键设置加粗（`Ctrl/Cmd+B`）、序号排列（`Ctrl/Cmd+Shift+7`）、点排列（`Ctrl/Cmd+Shift+8`）、斜体（`Ctrl/Cmd+I`）和中间划线（`Ctrl/Cmd+Shift+X`）；在排列模式下换行会自动续接列表项（序号自动递增），连续两次换行退出排列。按创建时间从新到旧排列（最新在最上，最早在最底）。小记卡片内容超过 6 行时会自动收起下方内容并显示「展开」按钮，点击可展开完整内容或再次「收起」；小记卡片单击可选中文本不触发编辑，双击卡片进入编辑模式并在退出时自动保存；新建小记输入内容后若直接切换页面、关闭弹窗或意外中断，会自动保存并附加“草稿”标签。未选标签且正常保存时归入“随笔”，可创建和管理标签。
- **技能点：** 记录技能及掌握进度。
- **财产管理：** 手动记录资产分类、估值和币种，不连接银行账户。
- **小说创作：** 书架管理作品；作品内管理卷、章节、顺序和范围。章节正文自动保存，支持加粗和斜体。大纲、章纲、灵感可以作为项目素材管理。
- **待办：** 位于工作空间导航末尾，可管理任务、清单及子任务；支持收集箱、回收站、智能日期视图、列表/日历/看板、拖动排期、中文相对日期快速输入和站内提醒。总览首页只显示今天到期的未完成任务。提醒仅在网站或安卓应用打开时检查，不提供关闭后的后台通知。
- **备份：** 网页可导出 JSON，包含记录、小记标签和切换到云端前的本机记录快照。请定期下载并安全保存备份。

## 网页运行与发布

### 本机预览

在项目根目录打开 PowerShell，运行：

```powershell
python -m http.server 8000
```

保持该窗口运行，并在同一台电脑的浏览器打开 <http://127.0.0.1:8000/>。停止预览时回到 PowerShell 按 `Ctrl+C`。若电脑未安装 Python，可用其他能提供静态文件服务的工具预览。

### GitHub Pages 正式网站

- 正式域名：<https://2633310.xyz>
- 当前 Pages 发布源：GitHub 仓库 `main` 分支的根目录 `/(root)`。
- 网站入口 `index.html`、`app.js`、`styles.css`、`config.js`、`manifest.webmanifest` 和图标等静态资源应保持在发布目录中。资源链接采用相对路径，以兼容 GitHub Pages 项目路径。
- 更新网站：修改项目文件后，将变更提交到 GitHub 的 `main` 分支；Pages 完成部署后检查正式域名。若通过 GitHub 网页上传文件，请上传文件本身至仓库根目录，避免多套一层文件夹。
- 域名 DNS 由 Spaceship 当前名称服务器 `launch1.spaceship.net`、`launch2.spaceship.net` 管理。根域名使用 GitHub Pages 的四条 A 记录；`www` 使用指向 `tubaiagain.github.io` 的 CNAME。不要为网站发布随意更换名称服务器，也不要删除无关的 MX、TXT 等邮箱记录。
- 在 GitHub Pages 开启 **Enforce HTTPS**。改域名、发布分支或发布目录时，也要核对 Supabase Auth 的 Site URL 与 Redirect URLs。

## 安卓外壳

安卓项目位于 [`android-app/`](./android-app/)。它是联网加载 `https://2633310.xyz/` 的 Android WebView 外壳，不把网页文件打包进 APK。它启用 JavaScript 和 DOM 存储，以便网站运行和保存 Supabase 登录会话；外部网址会交给系统浏览器打开；原生层启用透明状态栏与浅色状态栏图标（Edge-to-Edge，搭配 `#F5F4EF` 根背景与系统栏安全区留白），避免默认主题紫色遮挡；同时注入 `TianziAndroid` 桥接并配置 `REQUEST_INSTALL_PACKAGES` 与 `FileProvider`，支持在“设置 → 检查更新”中检测到新版 `androidVersionCode` 时通过系统 `DownloadManager` 自动下载并调起安装包更新。

- 正常网页内容更新只需发布网站，已安装的 APK 下次联网打开会读取线上版本，无须为网页改动重做 APK。
- 安卓外壳本身（例如启动地址、原生配置、状态栏主题或权限）变化时，才需要重新构建 APK。
- Supabase 登录、跨设备同步和读取线上网页都需要网络；离线时无法使用云端数据。
- 应用包名：`xyz.a2633310.tianzi`；最低 Android API 为 24（Android 7）。
- Android Studio 打开 `android-app/` 后，等待 Gradle Sync 完成，通过 **Build → Build APK(s)** 构建调试 APK。输出位置：`android-app/app/build/outputs/apk/debug/app-debug.apk`。
- 当前 APK 是由 Android Studio debug keystore 签名的个人安装版本，不是已发布到应用商店的正式发行包。要覆盖安装同一应用，签名必须一致；不要把签名 keystore 或密码提交到仓库。更换签名可能需要先卸载旧应用，卸载可能清除该外壳中的本地会话和缓存。

安卓 WebView 与手机浏览器是不同的本地存储空间。登录同一个 Supabase 账号后，云端记录会同步；仅保存在本机浏览器的未登录记录不会自动传到安卓外壳。

## Supabase 登录、同步与安全

云端使用 Supabase Auth、Postgres 和 Realtime。登录后应用从云端读取当前用户记录，保存和删除操作同步到云端；其他已登录设备通过 Realtime 更新，并在页面回到前台（`visibilitychange` / `focus` / `pageshow`）或恢复联网（`online`）时自动检查并重连 Realtime 频道、拉取最新数据。云端模式下启动时会先立即渲染 `localStorage` 中上次同步的本地缓存，待云端请求完成后静默刷新，避免启动瞬间计数显示为 0。数据库 RLS 策略按 `auth.uid()` 限制用户只能访问自己的行。

### 首次配置或更改数据库结构

1. 在 Supabase 创建项目。
2. 在 Supabase SQL Editor 执行 [`supabase/schema.sql`](./supabase/schema.sql)。它创建或更新 `entries`、`user_settings`、RLS 策略、索引及 Realtime 发布配置。待办功能加入新记录类型后，已有 Supabase 项目也必须重新执行此脚本，才能云端保存待办。
3. 在 Supabase Auth 中为自己创建或邀请登录账号，并按需要关闭公开注册。
4. 在 `config.js` 中填写 Supabase Project URL 与网页端 **publishable key**。该文件被网页加载，不能放管理员密钥。
5. 在 Supabase **Authentication → URL Configuration** 配置正式 **Site URL**（当前为 `https://2633310.xyz`），并允许正式域名作为 Redirect URL。若用 `www` 域名登录，也应配置对应网址；本机开发时按需保留 `http://127.0.0.1:8000/**` 和 `http://localhost:8000/**`。
6. 部署后分别在电脑浏览器、手机浏览器和安卓外壳登录同一账号，确认记录同步。

数据从未登录的本机模式切换到云端时，不会自动把本机记录上传，以防误合并。应用会保留切换前的本机记录快照，并纳入 JSON 导出。不同浏览器、手机浏览器和安卓 WebView 的本机存储互相独立；重要数据请在切换或清理设备前先导出。

### 凭据与隐私

- 可以放在网页 `config.js` 中的是 Supabase Project URL 和 **publishable key**。publishable key 是浏览器端配置，不具备绕过 RLS 的管理员权限。
- **不要**把 Supabase 数据库密码、`service_role`/secret key、邮箱密码、访问令牌或 Android keystore/密码写进网页、README、Git 历史，或发送给 Agent。
- 本地模式的数据保存在当前浏览器的 `localStorage`；云端模式的数据保存在 Supabase，并可能在当前设备缓存。登录设备间的同步依赖网络。
- 项目没有端到端加密；托管服务有能力管理其云端数据。不要在知识库中保存银行密码、银行卡安全码或其他高敏凭据。
- 发布到公开网页不会隐藏前端代码。登录与数据安全依赖 Supabase Auth 和数据库 RLS，而不是隐藏 publishable key。

## 数据结构

所有业务记录保存在 `public.entries`：

| 字段 | 含义 |
|---|---|
| `id` | 记录 UUID |
| `user_id` | 所属 Supabase 用户 |
| `kind` | 业务类型：`knowledge`、`notes`、`skills`、`assets`、`novels`、`todos` |
| `title`、`content` | 标题与正文 |
| `tags` | 标签数组 |
| `data` | 各模块扩展字段（JSONB） |
| `created_at`、`updated_at` | 创建和更新时间 |

技能进度、财产分类/估值/币种、知识库页面结构，以及小说结构等模块字段保存在 `data` 中。知识库（`kind = 'knowledge'`）由 [`knowledge.js`](./knowledge.js) 提供 Notion 风格三态工作区（**知识库首页/全局模式**保留左侧 `200px` 主导航并展示全局搜索、最近访问与全部知识库卡片网格；**单库聚焦模式**自动收起主导航并通过左边缘 `8px` 热区悬停 Overlay 唤出，展示 `250px` 单库目录边栏与 `48px` `← 知识库 / 当前知识库 ⌄` 返回与原地切换头）：支持无限嵌套页面树（`data.parentId`、`data.sortOrder`，支持 `Cmd/Ctrl+点击` 切换多选与 `Shift+点击` 连续多选、按 `Esc` 或点击侧栏空白处清空、多选超过 2 项时底部出现批量操作栏进行批量移动/批量加标签/批量移入回收站，以及带数量角标的批量拖拽排序/嵌套）、收藏星标（`data.favorite`）、封面/图标、字体与全宽切换、Obsidian 风格递归二叉树多标签页分屏工作区（单面板及首页保持无顶栏与无边框极简视图，多面板时显示标签栏与激活边框；支持左右/上下无限嵌套拆分、激活面板隔离、标签拖拽停靠与自动坍缩、分割线拖拽调比与双击 50% 均分、以及多面板联动滚动）、块级编辑器（`data.blocks`，支持可折叠标题 `H1`–`H3` 与折叠块整棵子树拖拽/复制/剪切/跨页移动、拖拽临时单行幽灵卡片与数量角标、自定义 JSON + 标准 Markdown 双格式剪贴板、五种卡片式布局组件【封面卡 · 便签卡 · 图文卡 · 导航卡 · 音频卡】与多列并排网格拖拽调比、列表、待办、提示块、引用、代码块、表格、图片、`/` 指令、Markdown 快捷输入、文字悬浮条、`[[` / `@` 双向链接与反向链接、右侧悬浮迷你大纲、`Cmd/Ctrl+K` 快速跳转、`Cmd/Ctrl+A` 整页全选、`Cmd/Ctrl+Z` / `Cmd/Ctrl+Shift+Z`（`Ctrl+Y`）块级撤销重做、跨块与表格跨行列选中删除、保留行内格式/标题层级/嵌套列表缩进与表格的富文本复制剪切粘贴，以及知识库回收箱 `data.trashedAt`），同时保持 `content` 同步为纯文本摘要，旧版纯文本知识库条目会自动无损转为段落块，无需数据库迁移。小说仍使用 `kind = 'novels'`，并由 `data.entityType` 区分 `book`、`volume`、`chapter` 和 `reference`；关联与顺序使用 `bookId`、`volumeId`、`sortOrder`，章节名称和卷范围等字段也存于 `data`。参考素材可记录文字或网址及大纲/章纲/灵感栏目。旧小说章节即使没有 `entityType` 也按章节读取，并可按旧作品名归入书架，不应在升级时删除正文。

小记标签配置保存在 `public.user_settings` 的 `note_tags` 数组中（默认内置「随笔」与「草稿」两个不可删除的默认标签），富文本小记会在 `data.richText` 标记为 `true` 并对 HTML 标签做安全过滤（旧版纯文本小记按换行兼容渲染，无需执行额外的数据库结构迁移）。已有小记支持卡片右上角 `···` 二级菜单与编辑弹窗操作：**查看历史版本**、**转为待办**、**转为知识库**、**删除**，其中转为待办、转为知识库与删除均使用简洁的应用内确认弹窗（不重复展示小记正文预览，转换弹窗支持设置“转换后同时删除原小记”为默认删除或默认不删除；删除小记先移入小记回收箱，支持从小记页面右上角「回收箱」或设置弹窗恢复与彻底删除）；其中转为待办时，若小记仅包含单一类型的有序列表或无序列表且列表外无文本，会自动生成一个名为「小记转化（N项）」的总待办并将每行拆分为分待办，若为纯文本、文本与列表混排或序号与圆点列表混排则只转为单条待办。每次新建和修改快照保存在 `data.history` 中（保留首次建立记录及最近修改记录，同样无需数据库迁移）。侧栏主导航支持长按拖动调整排序（保存在当前设备 `localStorage`，拖动时锁定背景滚动且移动端侧栏层级高于底部悬浮按钮），左下角提供独立设置按钮（`⚙`），支持读取 [`version.json`](./version.json) 检查并更新版本、设置默认启动页面、立即同步云端、管理标签、打开小记回收箱、导出备份及清理本地缓存；移动端点击“本地空间”或设置按钮及关闭对应弹窗时，左侧目录保持展开。`entries` 与 `user_settings` 都启用 RLS 并加入 Supabase Realtime。

待办继续使用 `kind = 'todos'`：`data.entityType` 区分 `task`、`list` 和 `tag`。任务标题和描述分别存于 `title`、`content`；任务清单归属、单个标签归属、状态、截止时间、提醒时间、子任务和回收站时间存于 `data`。标签记录通过 `data.listId` 归属于各自清单；系统收集箱以固定 ID `inbox` 表示，不单独创建清单记录，收集箱的标签也通过待办标签记录同步。待办页面顶部可切换清单，侧栏按当前清单管理和筛选标签；总览只显示今日未完成任务。小记新增和任务完成先局部更新界面，再延后写入本机存储并在后台同步云端；页面关闭时会立即写入待保存的本机数据。新增 `tag` 业务记录仍使用现有 `entries` 表，不新增 Supabase 表；旧 Supabase 项目无需因标签功能执行额外 schema 迁移。若日后新增业务类型或变更表结构，仍须在 SQL Editor 重新执行 `supabase/schema.sql` 并遵循下方迁移说明。

新增或变更数据库结构时，先更新 `supabase/schema.sql`，再在 Supabase SQL Editor 执行相应 SQL，并在 README 记录执行步骤和兼容影响。不要只改线上数据库而不更新项目脚本。

## 后续 Agent 交接

开始改动前，先阅读本文件、`app.js`、`config.js`、`supabase/schema.sql` 和相关安卓实现。不要假设仓库里没有的服务、构建步骤或离线能力。完成会影响用户操作、发布、认证、数据结构、安卓行为或安全说明的改动时，同一变更必须同步更新本 README；具体规则见 [`AGENTS.md`](./AGENTS.md)。
