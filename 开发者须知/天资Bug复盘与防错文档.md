# 天资 · Bug 复盘与防错文档

本文档沉淀天资迭代中验证有效的核心根因与防错红线（已合并重复与过时中间尝试），按 `总览 / 知识库 / 小记 / 其他模块` 组织。

---

## 一、总览（跨模块防错红线）

| 类别 | 高频坑点 | 强制防错规范 |
|---|---|---|
| 云端同步与 Realtime | 单次查询截断丢旧记录；自回声覆盖未保存本地修改；早先 `select` 返回抹除刚上传的新记录；后台 `render()` 打断输入 | 经 [`record-integrity.js`](../record-integrity.js) 按 UUID 升序精确分页并核对总数，失败保留本地缓存；状态变更第一时间打 `recordEntryMutation()`（单调序号 `entryMutationSeq`）与 `markPendingSync`/`markPendingDelete`，`inFlightSaveRemotes` 防并发重传；`syncCloudEntries` 在 `await` 返回后再读最新快照，保护 `(entryMutationSeq.get(id) || 0) > querySeq` 及打开态弹窗/编辑区免遭静默重绘 |
| 认证邮件与回跳 | SMTP 限流（2 封/小时）、回跳跳到 `localhost` 拒连 | `URL Configuration` 同步配置正式域名与 `127.0.0.1:8000`/`localhost:8000`；发邮件展示错误原文防连点；设密码走 Recovery 邮件而非 Magic Link |
| 资源缓存、TDZ 与 ES 单例分裂 | 子路径 `/styles.css` 404；启动迁移引用后置 `const/let` 致白屏；同模块不同 `?v=` 加载出双单例（如 `OverlayStore`） | `index.html` 统一用 `./` 相对路径；顶层启动迁移函数依赖的 `cloud`/`session`/`TODO_INBOX_ID` 等常量必须声明在调用前；改动共享 ES 模块时全量检索 `from "./..."` 统一递增 `?v=`，并同步更新 `index.html`、`APP_WEB_VERSION` 与 [`version.json`](../version.json) |
| 存储隔离、DB 约束与内测护栏 | `localhost` 与 `127.0.0.1`/WebView 本地隔离；空标题/新 `kind` 触犯 Postgres `check` 约束；内测账号绕过前端刷爆免费库或调用收费语音；退出登录后残留超管态 | `localStorage`（`shipage.entries.v1`）按 Origin 隔离；`entryToRow()` 统一做空标题兜底与长度截断；新 `kind` 写入在旧库约束报错时支持 `silentConstraintError` 优雅降级；通过 `public.app_admins` + `is_app_admin()` + `entries_storage_guard_trg` 触发器硬拦截非超管的 Base64 媒体与 >512KB 记录，并在 `transcribe` Edge Function fail-closed 拦截收费语音；`wipeLocalCloudSessionState()` 与 `onAuthStateChange` 登出分支必须同步调用 `resetAccountEntitlements()`、`syncSettingsVoiceUi()` 与 `renderAdminStorageCard()` |
| 移动端滚动与防溢出 | `* { overscroll-behavior: none }` 或非滚动 `overflow: hidden` 卡片吞掉 Blink 触摸滚动；无空格长文本/模型名撑破窄屏弹窗；`.app-sheet-body` Flex 子卡片被压缩截断；漏传 `exitDurationMs` 导致抽屉停在屏外 | **严禁在 `*` 或非滚动 `overflow: hidden` 元素写 `overscroll-behavior`**，仅作用于 `html, body` 与真实滚动容器；保持 `.content → #kb-workspace → .kb-main → .kb-canvas-scroll` `flex: 1; min-height: 0` 与 `.topbar { flex: none }`；`touchmove` 守卫留 `±2px` 容差并放行横滚与 `range`；全站弹窗 Grid 显式 `minmax(0, 1fr)` + `min-width: 0; overflow-wrap: anywhere`；`.app-sheet-body > *` 显式 `flex: none`；移动端 `.app-sheet-backdrop` 必传 `exitDurationMs > 0`；禁用移动端裸 `<select>`（走 `#app-select-sheet-modal`）与 `window.confirm()`（走 `showConfirmDialog()`） |
| 浮层与 `z-index` 治理 | 卡片提权刺穿遮罩；私自 `.hidden = true` 绕过返回栈残留毛玻璃；L4 漏 `.is-open` 无法淡入；叠层 `Esc` 误关底层弹窗 | 全部跨区域浮层强制走 [`overlay-store.js`](../overlay-store.js) 顶层 `#overlay-portal`（`L2:200 < L3遮罩:290 < L3弹窗:300 < L4确认:400 < L5 Toast:500`）；严禁列表卡片提权或绕过 `popModal()`；`syncModalDomLayers` 同步覆盖 L3 与 L4 的 `.is-open`；`Esc`/返回键统一取栈顶；菜单项执行动作或打开搜索前先关浮层 |
| 密码自动填充串位 `#global-search` | 登录/改密 `<form>` 之外出现散落 `input[type="password"]`，浏览器将全页未归属输入框合成隐式表单，把登录邮箱静默填入搜索框清空列表 | **严禁在 `#auth-form`/`#password-form` 外新增 `type="password"`**（密钥改 `type="text"` + `.tz-secret-input`，`tests/integrity.mjs` 自动断言拦截）；顶栏搜索包入独立 `<form id="global-search-form" role="search">`、`#global-search` 静态 `readonly`（用户交互时解锁，清空失焦上锁）+ `:-webkit-autofill` `@keyframes tz-autofill-detect` 实时清空 |
| Git 与凭据安全 | `git add .` 误提交 `.idea/`、缓存或密钥 | 显式按文件暂存并跑 `git diff --cached --check`；严禁提交密码、`service_role` Key、keystore 或个人备份 |

---

## 二、知识库

- **高频编辑与焦点防闪烁**：换行/拆块/转换等高频操作禁止全量 `render()`，一律走 `rerenderBlocksOnly()` 或单节点插入，并同步设置 `Selection`/`Range`（忌 `rAF` 异步聚焦丢字）；支持首块空行回退删除与非文本首块回车补空段；文档保存按文档 ID 独立防抖（`createSaveScheduler`）+ `kbSaveQueue` 串行深拷贝上传，永久删除时取消待定定时器。
- **跨块 / 全选 / 表格选区 & Edge 迷你菜单兼容**：
  - `mousedown` 用 `caretRangeFromPoint` 记录 `dragStartCaret`，跨块后在 `mousemove` 显式重建正/反向 `Selection`（`setBaseAndExtent`）；文档级统一处理 `copy`/`cut`/`paste`/`Backspace`/`Delete`/`Cmd+Ctrl+A/X`。
  - **Edge 迷你菜单防抢焦**：`unlockCrossSelect()` 将 `contentEditable="true"` 提升到外层 `.kb-blocks` 并移除子块 `contenteditable` 属性（控件设 `contenteditable="false"` 隔离），防止非可编辑态触发 Edge 划词菜单抢走键盘焦点；`extractEdgeHtml()` 显式处理 `DOCUMENT_POSITION_CONTAINS` 父级边界；撤销/重做使用 `focus({ preventScroll: true })` 并恢复 `scrollTop`。
- **Edge 剪贴板竞争与富文本粘贴**：
  - `copy` 命中知识库选区时**第一时间置 `copyEventHandled = true`**；单块行内普通复制不调用 `preventDefault()` 直接放行原生 `copy`；多块/表格拦截时**仅用同步 `event.clipboardData.setData`（先写 `text/plain` 再写 `text/html`）**，严禁在同一次事件内并发异步 `navigator.clipboard.write()`（会导致 Edge 剪贴板句柄锁死，需重启浏览器恢复）。
  - 粘贴优先处理文本/HTML（仅无文本且纯 `<img>` 按图片）；`parseClipboardHtmlToBlocks` 用 `querySelector` 递归拆 `DIV/SPAN` 嵌套块并按嵌套 `ul/ol` 递增 `indent`，同时兼容 Edge 剪贴板 `<meta>`，粘贴前还原 `_kbRestoreEditable()` 并立即落盘。
- **折叠块、多列卡片行与账号卡**：
  - 折叠块标题（`html`/`text`）与详情（`detail`）分离存储，搜索/撤销/剪贴板同步覆盖；拖拽折叠子树自动收起为带数量角标单行幽灵卡，禁止拖入自身子孙。
  - **多列卡片行防 ID 碰撞**：`cloneBlockDeep()` 必须深度刷新 `cardRow.columns`、`webLink`、`navItems` 全部嵌套 UUID，`duplicateKnowledgePage()` 禁止浅拷贝；`ensureKnowledgeBlocks()` / `migrateKnowledgeEntries()` 内置无损幂等 `dedupeKnowledgeBlocksIds()` 自愈存量重复 ID；`findCardLocation(cardId, sourceEl)` 与 `selectCardInDom(cardId, targetEl)` 优先按 DOM `[data-kb-card-row]/[data-kb-card-col]` 精准定位。
  - **账号卡、2FA 与导出**：账号卡现为直接明文存储与直编（已于 `v2027.01.01.13` 下线 `account-secrets.js`），并支持可选 `2FA` 密钥（`totpSecret`）与实时 TOTP 验证码识别器（[`kb-totp.js`](../kb-totp.js)，纯 JS 同步 SHA-1 + Web Crypto SHA-256/512）；备份导出默认 `omitPasswords` 同时过滤 `password` 与 `totpSecret`，勾选明文仅对当前范围有效卡对象（`cards.has(this)`）放行，回收站与登录前快照始终排除；`.kb-card-topbars` 统一定位于卡片外上方 `bottom: calc(100% + 8px)` + `flex-wrap: wrap-reverse` 防遮挡标题与碰撞。
  - **【复盘】账号卡「简介」手动复制混出整卡内容与异常 HTML**：
    - *现象*：选中账号卡「简介」文本按 `Ctrl+C` 或右键复制，剪贴板出现整张卡片拼接内容（标题+账号+简介，多列 `cardRow` 甚至拼出整行所有卡）或粘贴到富文本区变成异常空段落；拖选时也易触发跨块选区或误带按钮文字。
    - *根因*：卡片与原子组件行内编辑区使用 `[data-kb-card-editable]` / `[data-kb-atom-field]` 而非 `[data-kb-editable]`；此前仅在 `cut`/`Ctrl+X` 放行了 `[data-kb-card-editable]`，遗漏了文档级 `copy`、`Ctrl+C` 兜底定时器、`Ctrl+A`、`Backspace/Delete`、`paste` 及 `blocksRoot` `mousedown` 跨块拖选守卫。`copy` 触发 `serializeKbSelection()` 后因找不到 `[data-kb-editable]` 落入整块兜底，返回 `isMultiBlock: true`（`text/plain = blocksToPlainText([block])`、`text/html = <div data-kb-clipboard="1"><p></p></div>`）并执行 `preventDefault()` 覆写了系统剪贴板与 `internalClipboard`；此外账号卡 `简介` 粘贴未剥离富文本 HTML。
    - *防错*：统一通过 `findIsolatedEditable()` 与 `isRangeInsideIsolatedEditable()`（覆盖编辑态与阅读态 `contenteditable="false"`）在 `copy`（同步置 `copyEventHandled = true` 并清空 `internalClipboard` 防陈旧命中）、`cut`、`paste`、`Ctrl+A/C/X`、`Backspace/Delete` 全部放行浏览器原生操作；`serializeKbSelection` 单块兜底前先判断卡片/原子隔离选区返回精确 `range.toString()`（`isMultiBlock: false`）；`blocksRoot` `mousedown` 排除 `[data-kb-card-editable]` 与 `[data-kb-totp-code]` 防跨块拖选劫持；账号卡 `简介` 粘贴强制纯文本保留换行且 chrome 标签/按钮全部设置 `user-select: none`。
- **分屏、侧栏、大纲与移动端菜单**：
  - **非激活分屏防点两次**：`setActivePane()` 严禁全量 `kbCtx.render()` 重建 `.kb-main`，跨库仅局部刷新 `#kb-sidebar`，顶栏按钮显式绑定 `paneId`/`docId`；`kbState.paneScrollTops` 按 `paneId` 保持多屏切换时的滚动位置。
  - **侧栏收起与左边缘抽屉**：`.kb-workspace.is-collapsed` 必须用单列 `grid-template-columns: minmax(0, 1fr)`（脱离流的固定侧栏否则会导致 `.kb-main` 落入 `0px` 列空白）；`.app-edge-hotzone` 设 `top: 38px; width: 7px` 避开顶栏 + `200ms` 延迟，触控/移动端禁用，并绑定全局 `mousemove` / `blur` / `visibilitychange` / 捕获阶段 `click` 防抽屉滞留。
  - **分屏底线与零闪烁大纲**：统一 `KB_MIN_PANE_WIDTH = 300`、`[0.08, 0.92]` 比例域防宽屏回弹；`.kb-toc-card` 悬停与固定态始终 `position: absolute` 纯数值过渡（禁切 `position` 或挂 `@keyframes`），取消固定加 `450ms` 防回弹锁；`.kb-tab` 锁定 `overflow: hidden` 且 `.kb-tab-close { flex-shrink: 0 }` 防长标题挤掉关闭钮。
  - **移动端阅读模式与知识库首页菜单**：`.kb-page-menu`（含 `.kb-home-menu`）挂载到顶层 Portal 后严禁依赖祖先容器选择器或 `@container`，必须在打开时由 JS 显式同步 `.is-mobile-pane`（与 `<380px` `.is-compact-pane` 解耦），确保全手机视口在文档页顶置阅读模式开关、在知识库首页展示移动端搜索/标签/新建区块，且 `@media(max-width:700px)` 保留文档页顶栏 `[📖]` 可见。
  - **【复盘】知识库首页自动收起左树污染文档偏好 & 实时筛选重绘丢焦**：
    - *现象*：① 若进入知识库首页时直接写 `kbState.sidebarCollapsed = true` 并落盘 `localStorage`，切回普通文档时用户的侧栏展开习惯会被覆盖；② 在知识库首页搜索框打字或切换标签时若调用全量 `kbCtx.render()`，会导致输入框失焦、移动端键盘闪烁。
    - *根因*：首页临时视觉策略与全局文档侧栏偏好共用同一持久化布尔位；搜索过滤未做目录区局部渲染。
    - *防错*：引入内存态 `kbState.homeSidebarManualOverride` 与 `isKbSidebarEffectivelyCollapsed()` / `setKbSidebarCollapsedState()`，仅普通文档页读写 `KB_SIDEBAR_COLLAPSED_KEY`，首页↔文档切换时自动重置 `homeSidebarManualOverride = null`；首页搜索/标签过滤走 `syncHomeFilterUi()` 仅局部重绘 `[data-kb-home-directory]` 并跳过 `document.activeElement` 的值回写。
- **网页链接预览、大厅拖拽与回收站状态机**：
  - 链接粘贴由 `extractPastedLinkData` 识别并按隐私设置（默认智能模式，跳过带参/片段/凭据/IP/本地地址）抓取，失败不写入 `tianzi.link-meta-cache.v2`，`bindGlobalBrokenImageGuard()` 捕获阶段清裂图，卡片异步回填仅替换所属块防抢焦。
  - 大厅拖拽用 Pointer Events（鼠标 `≥5px`、触控 `320ms` 长按），元数据变更走 `saveKnowledgeMetaChanges()` 保留 `data.updatedAt`。
  - `getRootKbId()` 仅在终点满足 `isKnowledgeBaseEntry(cur)` 时返回根库 ID（修复待归档孤儿文档在大厅消失）；回收站严格区分 `deleted_alone` / `deleted_with_kb`（删库不覆盖已有单删文档），捞出/彻底清理时重接已删子节点 `parentId` 防串库，空壳恢复原库时将未一并恢复的 `deleted_with_kb` 转为 `deleted_alone` 杜绝幽灵文档。

---

## 三、小记

- **防丢字、防遮罩残留与局部更新**：
  - 退出/提交小记前若编辑器聚焦先 `blur()` 并等 `30ms` 让输入法落字，提交走 `immediatePersist: true`；`recoverInterruptedNoteDrafts()` 仅启动运行一次且跳过当前打开态；`openEntry()` 写入 `dataset.entryKind` 防跨模块误存；为保存/退出加并发锁。
  - 关闭 `#entry-modal` 全部入口统一走 `dismissEntryModal()` 经 `OverlayStore.popModal()` 出栈，严禁直接写 `.hidden = true` 残留毛玻璃遮罩。
  - 保存更新按外包 `[data-note-wrap]` 替换防双层嵌套；新增小记重绘分组归入「今天」；二次编辑通过 `keepNoteEditorScrolledToEnd()` 在多帧与 `visualViewport.resize` 窗口内锚定末尾（用户触摸即中止）。
- **富文本、标签防复活与视觉对齐**：
  - 卡片单击可选中文本、双击进入编辑；高亮 `<mark>` 支持无选区输入态并在 `sanitizeNoteHtml()` 剥离空 `<mark>`；`+ 添加标签` 采用 `field-sizing: content` + 镜像测宽自适应，无 24 字硬截断，列表卡片网格显式 `minmax(0, 1fr)` 单行省略防长标签撑破屏宽。
  - **空标签防复活**：`loadNoteTagsRemote()` 必须过滤 `!entry.data?.trashedAt` 并在 `await` 返回后读最新 `entries`，配合 `noteTagsMutationSeq` + `noteTagsRemoteSaveQueue` 串行上传、丢弃过期读取，防止回收箱旧小记或云端回声复活已清理空标签；恢复回收箱小记时自动补回标签。
  - 隐藏时间时 `.note-card-meta-sep` 随时间同步隐藏；移动端仅隐藏末尾空块（保留中间空行）；折叠态 `.note-card-footer` 高度与负 `margin-top` 必须与正文行高（`14px * 1.8`）严格一致防「展开全文」基线错位。
- **移动端吸顶日期、抽屉排版与点击净化**：
  - 吸顶控制上移至外层 `#notes-tag-bar-collapse`，日期标题常驻实色 `#f2f2eb`（无透明过渡）配前组 `padding-bottom: 20px` 与 `Math.floor` 整数偏移，彻底消除滚动闪白与交接白卡夹层；展开态设 `border: 0 solid transparent` 防边框色过渡闪黑。
  - 移动端小记抽屉 `.modal` 设 `overflow: hidden` 且全链路锁宽 `100%`，编辑态 `.modal-actions` 用响应式 `clamp()` 防 4 按钮撑破右侧 `18px` 内边距；`#entry-submit-button span::after` 用 `position: absolute; inset: 0; margin: auto` 居中；全局 `-webkit-tap-highlight-color: transparent` 并在触控断点屏蔽非输入元素焦点/悬停绿框。
- **【重点】移动端软键盘 120Hz `rAF` 零重排绑定规范（小记 & 待办抽屉）**：
  - **三大根因禁区**：① **严禁在 `MainActivity.kt` `onProgress` 中修改 `rootContainer` `paddingBottom` 缩放 `WebView`**（引发全页重排与 `window.resize` 风暴）；② **严禁在进场时使用 `opacity: 0 → 0.15 → 1` 遮掩或在 `onStart` 切换 `padding-bottom`/`box-shadow`/读 `offsetHeight`**（造成 `40–75ms` 晚起步、冷光栅化与半透明闪影）；③ **严禁在原生 `onProgress` 做带回调阻塞（`progressJsInFlight`）或单帧线性速度外推（`velocity * 22 * 0.78`）**（会丢 2–5 帧并在 `FastOutSlowIn` 初段叠加尖峰导致暴冲追赶与减速微抖）。
  - **标准实现与防错**：
    - `styles.css`：将 `180px` 实色底裙（`0 180px 0 0 #fbfaf6/#fff`）常驻基础样式（靠外层 `overflow: hidden` 裁切），移除 `.is-ime-pending` 与进退场 `opacity` 过渡，`.is-ime-driven` 全程锁定 `opacity: 1!important; transition: none!important; padding-bottom: 14px` 与 `backface-visibility: hidden`。
    - `MainActivity.kt`：握手 `enableNativeImeBridge()` 后 `rootContainer` 恒定仅留 `systemBars` 内边距；`onPrepare` 快照 `preAnimImeVisible` 防方向误判；`onStart` 透传 `animation.durationMillis`；`onProgress` 每 VSYNC 直接 `evaluateJavascript(..., null)` 推原始 `imeBottom` + `elapsedMs` + `durationMillis` 并跳过开键盘 `imeBottom=0` 首帧。
    - `app.js`：`tianzi.mobile-ime-metrics.v1` 缓存键盘高度/`sysBottom`/`wakeDelayMs`/`browserMode` 预置 `--tz-ime-max-inset`，点击瞬间实色开启 `pre-open` GPU 入场；`handleNativeImeProgress` 零 DOM 写入且优先消费原始 `arg1`、跳过 APK v1.1 的 Frame-0 `imeBottom=0` 并在 `pre-open` 自愈 `openingFlag === 0`；统一由 120Hz `stepMobileImeRaf` 以凹型渐近前瞻 `rem * (1 - exp(-v * leadDt / rem))` + 临界阻尼单调追踪驱动 `translate3d`、`settling-open` 平滑移交与 `(1 - closeRatio)^2 * sheetHeight` 退场；手机浏览器（`!nativeBridge`）复用同一 `rAF` 曲线对齐 `visualViewport`；`openTodoDialog()` 同步调用 `refreshMobileSheetImeMetrics("todo-modal")`；所有高度无关 `resize` 加 `window.innerWidth` 守卫，卡片折叠测量用 `updateNoteCardsCollapseBatch()` 批处理。
- **跨模块转换防错**：`parseNoteForTodo()` 仅对显式列表/清单 `[data-todo="1"]` 拆子待办，普通多行保留入备注（提供可选开关）；`convertNoteToKnowledge()` 补齐 `recordEntryMutation`/`markPendingSync` 与中文双字重合推荐，新建文档时同步写入 `note.data.linkedDocIds` 与 `doc.data.fromNoteId`；超 4,000 字或保存/上传失败时强制保留原小记。
- **【复盘】小记标签栏盲盒折叠、失焦误建废标签与双遮罩闪烁**：
  - *现象*：① 移动端旧版标签栏固定截断 + `⋯` 溢出菜单，选中低频标签后只显示 `⋯ 1` 看不到已选名称；② 旧版 `.note-tag-add-input` 绑定 `blur` 自动新建，输入半截词或点外部取消会误建废标签；③ 移动端在 `#entry-modal` 上叠加带遮罩的二级 Bottom Sheet 会产生双层暗遮罩并触发安卓软键盘闪烁。
  - *根因*：① 标签顺序固定未提升低频已选标签且禁止横滑；② `blur` 无法区分“确认新建”与“点击候选浮层/取消输入”；③ `mobileImeState` 同一时刻仅跟踪单一活动 Sheet，叠加 L3 遮罩弹窗会打断软键盘同步。
  - *防错*：① 改为左侧平滑横滑 + 右侧单输入槽 `[ ＋ 搜/建 ]`，已选/新选标签由 `promotedLeft` 置左并滚回 `scrollLeft = 0`，行内直接点选保留原位不跳动；② 彻底移除 `blur` 盲建，仅显式点击列表项/新建行或非 IME 组合态 `Enter` 提交并剥离前导 `#`；③ 轻量搜索浮窗挂入 `OverlayStore` 无遮罩弹窗内 Portal（`ownerModalId: "entry-modal"`），「全部标签」抽屉在 `#entry-modal .modal` 内复用同一遮罩原地切换，并在 `handleAppBack()` 与 `Escape` 捕获阶段优先退回小记正文。
- **【复盘】移动端 C4 聚焦卡片滚动跳位与无键盘待办抽屉延迟显示**：
  - *现象*：① 长小记开启 C4 聚焦后，用固定像素位移自动收起会中断阅读，滚出顶部时顺带折叠正文会导致滚动条跳位；② 移动端单击已有待办打开无键盘抽屉时，旧版 `prepareMobileSheetImeOpen` 默认按弹键盘处理导致白等或无谓入场。
  - *根因*：① 滚动退出未基于视口相交判定且未区分主动收起与被动离开；② `showModal`/`prepareMobileSheetImeOpen` 缺少“是否预期拉起键盘”区分。
  - *防错*：① 视口退出统一按 `cardRect.bottom <= visibleTop || cardRect.top >= visibleBottom` 判定，离开时传 `{ collapseAutoExpanded: false }` 仅恢复 `0px` 高度差的常态顶栏；② 为 `showModal` 与 `prepareMobileSheetImeOpen` 增加 `{ expectKeyboard }` 参数，仅预期弹键盘时才进入实色 `pre-open` / `opening` 动效，无键盘直接进入 `open` 态（后续点输入框仍无缝接管 1:1 软键盘联动）。
- **【复盘】移动端标签栏伪溢出遮罩与「关联知识库文档」抽屉软键盘遮挡**：
  - *现象*：① 移动端小记编辑抽屉仅有 1–2 个短标签未溢出时，`.note-tag-scroll-wrap::after` 渐变遮罩与 `16px` 右留白仍然常驻，导致标签与 `[ ＋ 搜/建 ]` 之间出现莫名空隙；② 移动端打开「关联知识库文档」抽屉聚焦搜索框拉起软键盘时，长文档列表会把底部的「＋ 新建文档并关联」顶出视口，且 `<16px` 输入框易触发移动浏览器自动缩放、抽屉在 `tz-ime-open` 下可能被键盘遮挡底部操作；③ 知识库文末「关联小记」元数据拼接全部标签在窄屏易撑破行宽导致按钮换行。
  - *根因*：① 标签栏外层写死 `flex: 1 1 auto` 与常驻渐变伪元素，未根据实际溢出状态切换；② 新建入口混在 `.note-kb-link-content` 列表尾部，且缺少移动端 `16px` 输入字号与 `html.tz-ime-open` 高度约束；③ 关联小记元数据未限制单行省略与 `flex-wrap: nowrap`。
  - *防错*：① `.note-tag-scroll-wrap` 改为 `flex: 0 1 auto`，在 `renderNoteTagPillsOnly()` 中通过 `requestAnimationFrame` 实测 `scroller.scrollWidth > scroller.clientWidth + 1` 动态切换 `.has-overflow`，仅真实溢出时展示渐变遮罩与 `16px` 右内边距；② 在 `#note-kb-link-modal` 拆分固定顶部槽 `#note-kb-link-create-slot`（`flex: none`）与独立滚动列表区 `.note-kb-link-content`（`flex: 1; min-height: 0; overflow-y: auto`），移动端输入框锁定 `font-size: 16px` 并补齐 `html.tz-ime-open .note-kb-link-backdrop` 底部避让与 `max-height` 限高；③ 知识库文末 `.kb-linked-note-head` 设 `flex-wrap: nowrap`，元数据 `flex: 1 1 0%` 单行省略且仅显示首标签（完整标签放 `title`），按钮区 `flex: none` 不换行。

---

## 四、其他模块（待办 / 小说 / 移动导航 / 语音 / 安卓外壳）

- **待办（`todos`）**：
  - **表单聚焦与防重**：`openTodoDialog()` 精确聚焦 `input[name="title"]`（避开首项 `hidden` input）；引入会话级 `todoDialogSubmitted` 防回车双建；快速创建用文档级单次委托 + 提交锁防多倍重复；`#todo-form-fields` 在**捕获阶段**拦截子任务/标签 `Enter` 并阻断无 `submitter` 隐式提交。
  - **排版、折叠与迁移**：子待办删除线下沉至 `.todo-subtask > span`（整数行高 `20px`、`1.25px` 线宽、`text-decoration-skip-ink: none`）；`.todo-task-wrap` 常态 `overflow: visible` 防裁阴影；弹窗纵向 Flex 仅 `.todo-sheet-subtasks-list` 局部滚动（`4px` 细条隐箭头）；已完成子待办 `≥ 5` 即时隐藏并实时同步计数；`migrateTodoEntries()` 写 `migratedAt`/`listMigratedAt` 确保幂等防删后复活；移动端精简提交用 `values.has()` 继承隐藏字段；顶栏标题/同步点禁渐现动画。
- **小说创作（`novels`）**：桌面/窄屏共用断点（宽屏同排可横滚、窄屏 5 面板切换），读取/保存分隔线比例校验合法性；兼容无 `entityType` 旧章节与无栏目旧素材（归入「灵感」）。
- **移动端底部导航与返回键**：
  - 升级 `tianzi.mobile-bottom-nav.v2` 后以 `body.mobile-center-plus-on` 统一隐藏右下角 `.mobile-note-add` 与待办顶栏 `#mobile-todo-add`；挖孔遮线 `.is-center-plus::after` 从 `top: -5px; width: 52px` 起算消接缝；开启中心 `+` 时将 `slots[2]` 迁至未绑定外槽；启动默认页受 `getActiveBottomNavViews()` 约束。
  - `#custom-slot-sheet-modal` 挂于 `#overlay-modal-root`（`backdrop: false` + 自身遮罩）压暗 `#sidebar.open`（同 `L3:300`）。
  - 返回键统一经 `window.__tianziHandleBack` + `OnBackPressedCallback`，且 `AndroidManifest.xml` 必须声明 `android:enableOnBackInvokedCallback="false"` 防止 `targetSdk = 37` 预测性返回直接退出 App。
- **移动端长按语音与豆包流式 2.0 代理**：
  - **触控主权与按钮定位**：三个触发按钮设 `touch-action: none; user-select: none; -webkit-touch-callout: none`，由非被动 `touchstart`（`{ passive: false }`）调用 `preventDefault()` 接管整段触控防 Android WebView 派发 `pointercancel`（短按在可信 `touchend` 回放 `click()`）；中心 `+` 按下/长按必须保留 `translateX(-50%)` 防右移；手势同步唤醒复用 `sharedAudioCtx`。
  - **拾音与防音轨冲突**：`requestMicrophoneStream()` 显式设 `echoCancellation: false, noiseSuppression: false, autoGainControl: true`（不限 `channelCount: 1`）防安卓 VoIP 压音；**严禁在同一 `MediaStream` 上并行运行 `MediaRecorder` 与 WebAudio**——同步独占 `ScriptProcessorNode(2048)` + 静音 `<audio>` 保活，仅在 `850ms` 无非零信号时先断开 WebAudio 再独占降级 `MediaRecorder`；WAV 编码前裁死寂并做软音量归一化，分片 Base64（`8192` 步进）防栈溢出；收尾等待 `15s` 并透出失败诊断指标；豆包极速版 `20000003` 静音视为空转写；`.settings-voice-direct-box .field[hidden]` 显式 `display: none`。
  - **豆包流式 2.0 Edge Function**：Deno 原生 `WebSocket` 不支持自定义握手头，必须用 `npm:ws@^8` 连接 `wss://openspeech.bytedance.com/api/v3/sauc/bigmodel_async`；SAUC v3 音频帧 Byte 2 用 `0x00`，尾包用 `0x23` 配负序号 `-seq` 触发二遍精修；JWT 经首条 JSON `{ type: "start", token }` 发送并带 `--no-verify-jwt` 部署；前端在收到首字前保留 PCM 缓冲，`preparing` 或途中握手失败静默无损降级至 HTTP 极速版。
  - **【复盘】移动端（含低音量麦克风）长按流式语音识别漏字、静音断流、token 失效与权限拦截错降级**：
    - *现象*：① 部分安卓设备（如小艺/低增益麦克风或 WebView 静音保活受手势限制）流式上传的 PCM 幅度极低，豆包流式频繁返回 `20000003` 静音或空识别；② 长时间停顿后上游提前发 `done` 断开、或网络闪断/JWT 过期返回 `401` 导致长按中段文字中断丢失；③ 内测普通账号遇到收费语音 `403 / PAID_VOICE_RESTRICTED` 时若仍走 HTTP 降级或重连会重复报错。
    - *根因*：① 此前仅在 HTTP WAV 编码阶段做软归一化，流式直传 PCM 缺少实时 AGC 增益与直流偏置消除，且安卓 WebView 未开启 `mediaPlaybackRequiresUserGesture = false` 影响静音 `<audio>` 保活；② 缺少流式静音/错误自动重连与环形音频重放缓冲，也未在流式 `401` 时主动刷新 Supabase 会话；③ 流式错误分支未把权限拦截（`403`）与临时断流区分开。
    - *防错*：① 在 [`voice-capture.js`](../voice-capture.js) 新增 `createStreamGainState()`、`updateAdaptiveNoiseFloor()` 与 `encodePcmChunksToStreamBytes()` 实时去直流偏置并做峰值限幅软 AGC（上限 `10x`），同时加入 `PCM_WATCHDOG_MS` 采集看门狗与 `STREAM_REPLAY_MAX_MS` 重放缓冲；② `transcribe` 云函数补齐错误码 `code: 401 / 403 / 503` 与静音标记 `reason: "silence"`，前端接入 `refreshAccessToken()` 自动续期重连、静音/异常自动续连不丢已出字，且命中 `403 / PAID_VOICE_RESTRICTED` 时直接提示并中止重连与 HTTP 降级；③ 安卓 `MainActivity.kt` 显式开启 `mediaPlaybackRequiresUserGesture = false` 保障保活音轨播放，并在 [`tests/integrity.mjs`](../tests/integrity.mjs) 补齐语音流式回归测试。
- **安卓外壳构建（`android-app/`）**：包名每段须字母开头（`xyz.a2633310.tianzi`）；Android Studio 的 `HTTP Proxy` 设为 `No proxy` 避开 `127.0.0.1` 代理认证阻断 Gradle Sync；覆盖安装须保持同一 debug keystore 签名；当多个并行分支同时修改 `android-app/` 时，必须在全部合并入 `main` 后统一重打最新版 APK，严禁沿用先合并分支预先打好的旧包。
- **多分支批量合并后网页白屏、仅剩静态侧栏/顶栏（ES 模块顶层同名 `const` 静默重复声明）**：
  - **现象**：批量合并 3 个并行分支上线后，打开正式站桌面端仅显示静态 HTML 左侧目录栏、移动端仅显示静态顶部栏，正文区完全空白且按钮无响应。
  - **根因**：两个并行分支（`todo_schedule_view` 与 `ai_todo_parsing_api`）在 `app.js` 相隔 17 行的不同位置各自新增了同名顶层常量 `const TODO_GROUP_ICON_SVG`，Git 三方合并未报冲突将其同时保留；浏览器以 `<script type="module">` 解析时触发 `SyntaxError: Identifier 'TODO_GROUP_ICON_SVG' has already been declared` 导致整个入口脚本中止执行。而本仓库根目录无 `"type": "module"` 的 `package.json`，单独运行 `node --check app.js` 未检出该跨行同名声明错误。
  - **修复与防错**：删除 `app.js` 中重复的 `const TODO_GROUP_ICON_SVG` 并刷新 `?v=` 缓存版本；**此后每次批量合并或修改 ES 模块 `.js` 后，除 `node --check` 外，必须额外执行顶层重复声明扫描（`const/let/function/class`）并在本机浏览器实际打开验证桌面端与移动端 0 控制台报错后再推送上线**。
- **存量旧待办升级后未进入「清单」、手机底栏展开误触切换「知识库」及三分支融合兼容缺口**：
  - **现象**：① 旧版按标签管理的待办升级为「日程 / 清单」双视图后，「清单」为空而历史待办散落至日程历史日期；② 手机端收起底部栏后点击展开圆球，会立刻误触切换到「知识库」；③ 左侧目录仍残留旧版「底部栏显示快捷新建+」开关；④ 小记 AI 建议转待办缺少 `inList`/`group`/`scheduleKind` 字段、语音速记后台 AI 可能覆盖「日常」标签、分组管理提示文案仍混用「标签」、以及待办编辑抽屉分组胶囊存在多余边框错位。
  - **根因**：① `todoEffectiveSchedule()` 将 `data.inList` 为 `undefined` 的存量旧待办默认判为日程，且 `migrateTodoEntries()` 未补写 `inList`/`group` 及启动阶段未标记云端待同步；② 折叠圆球 `#mobile-bnav-orb-face` 在 `pointerup` 内同步展开底栏并隐藏自身，约 10ms 后浏览器在同一坐标派发的合成 `click` 穿透命中下方刚露出的最右侧「知识库」按钮；③ 多分支并行改造同一套实体（待办/小记）时，分支 3 未同步适配分支 2 的新数据字段与日常标签保护。
  - **修复与防错**：① 在 `migrateTodoEntries()` 增加幂等一次性迁移标记 `scheduleModelMigratedAt`，将无布尔 `inList` 的存量旧待办自动转入 `inList: true` 并按首标签（无标签归入「杂项」）写入 `group` 且启动阶段自动加入 `NOTE_PENDING_SYNC_KEY` 同步云端；② 在底栏展开/收起与扇形拖动结束时启动 `450ms` 捕获阶段 `click` 防误触护盾（`mobileNavBarClickGuardUntil`）并在圆球 `pointerup`/`click` 阻断穿透；③ 移除左侧目录多余开关并固定独立快捷新建圆球常驻；④ 同步补齐小记 AI 转待办字段、`refreshAccessToken`、语音速记「日常」标签白名单保护、分组管理文案及 `.todo-sheet-meta-chip.is-group` 样式对齐。**防错规范**：凡涉及「由 `pointerup`/`pointermove` 触发显隐切换并露出下层按钮」的移动端交互，必须对容器加捕获阶段短时防穿透 `click` 护盾；凡数据结构从单一视图拆分为双视图时，必须同时检查所有存量数据幂等迁移、云端待同步写回以及其它分支所有创建入口（如 AI 转待办、语音速记）。
