# 天资 · Bug 复盘与防错文档

本文档汇总了天资开发与迭代过程中遇到的典型 Bug、对应解决方案、根本原因分析及后续防错规范，涵盖总览、知识库、小记及其他模块。

---

## 一、总览（跨模块高频坑点与防错原则）

**保存与隐私更新**  云端单次查询受限会让已同步旧记录从缓存和导出中消失。按 UUID 升序分页并核对精确总数、用户和顺序。出错不替换缓存，旧成功响应不能清除新修改标记。缓存重建时先读后写。

| 类别 | 典型风险 | 统一防错原则 |
|---|---|---|
| 云端同步与 Realtime | 自回声覆盖未保存本地修改、后台静默 `render()` 打断输入 | 状态变更第一时间打 `markPendingSync` / `markPendingDelete`；合并前在 `await` 返回后再读本地快照；编辑态禁止静默全量重绘 |
| 认证邮件与回跳链接 | `email rate limit exceeded`、`Auth session missing!`、邀请链接跳到 `localhost` 拒绝连接 | Supabase 默认 SMTP 每小时限发 2 封（邀请/重设共用）且限组织成员；`URL Configuration` 必须同步配置正式域名与 `127.0.0.1:8000` / `localhost:8000`；发邮件按钮需展示明确状态/错误原文，限流时禁止连点；设置登录密码走 `Send a password recovery email` 而非 Magic Link |
| 部署路径与资源缓存 | GitHub Pages `/tianzi/` 子路径加载 `/styles.css` 404 导致页面无样式、修改后浏览器仍读旧 CSS | `index.html` 资源引用统一使用 `./` 相对路径；更新样式或脚本后同步递增 `?v=...` 查询参数破除缓存 |
| 本机存储隔离 | `localhost:8000` 与 `127.0.0.1:8000`、内嵌浏览器与外部浏览器本机记录不互通 | `localStorage`（`shipage.entries.v1`）按 Origin 与浏览器实例严格隔离；调试固定同一地址，跨端依赖云端同步与 JSON 备份 |
| 数据库约束 | 前端允许空输入或超长文本，触发 Supabase `check` 约束报错 | 在统一序列化出口（`entryToRow()`）集中做非空兜底与长度截断 |
| 局部更新与焦点 | 全量 `render()` 闪烁、`requestAnimationFrame` 异步聚焦导致丢字 | 高频交互走局部 DOM 更新，聚焦与选区折叠同步执行 |
| 移动端与弹窗交互 | 弹窗长表单按钮被挤出视口、侧栏拖动触发背景滚动、通配符 `overscroll-behavior: none` 阻断页面滑动、或设置/表单弹窗遇长英文/长选项时右半部分横向溢出被裁切 | 弹窗采用 `100dvh` 约束 + `overscroll-behavior: contain` + 底部粘性操作栏；所有 `.modal-backdrop`、`.novel-dialog-backdrop` 与内部单列/双列 `display: grid` 容器（`.field`、`.form-grid`、`.settings-sections`/`.settings-section`/`.settings-voice-direct-box`、`.novel-dialog-fields`、`.todo-form-fields`、`.kb-create-form`、`.kb-trash-*`、`.note-history-list`）**一律显式声明 `grid-template-columns: minmax(0, 1fr)`（双列用 `repeat(2, minmax(0, 1fr))`）并给表单控件与 Flex 子项补齐 `min-width: 0; max-width: 100%; overflow-wrap: anywhere`**，杜绝隐式 `auto` 轨道被长无空格字符串（如模型名 `FunAudioLLM/SenseVoiceSmall`、URL、长 `<select>` 选项）撑破手机视口；拖拽排序时 `touch-action: none`；**严禁在 `*` 或非滚动的 `overflow: hidden` 卡片上设置 `overscroll-behavior: none`**，仅对真实滚动容器设置 `overscroll-behavior`；`touchmove` 守卫需忽略 `±2px` 首帧抖动并放行横向滚动容器与 `range` 滑块 |
| 浮层状态与层级治理 | 多菜单并存不互斥、列表卡片提权 `z-index` 引发层叠污染、弹窗内浮层被父容器 `overflow` 裁切、组件私自写 `hidden = false` 绕过返回栈（如早期 `openNovelDialog`）、菜单项（如窄分屏阅读/收藏项或顶栏搜索开关）执行动作前未先关闭当前浮层、或工作区重绘产生重复浮层 ID | 所有 Popover、Bottom Sheet、Dialog、抽屉与确认框统一接入全局 [`overlay-store.js`](../overlay-store.js)（单实例 `activePopover` + `modalStack` 数组栈 + 顶层 `#overlay-portal`），严格按 `L2(200) < L3遮罩(290) < L3弹窗(300) < L4确认框(400) < L5 Toast(500)` 分配层级；严禁给列表卡片动态提权 `z-index`，严禁组件私自维护跨区域浮层开关，菜单项执行动作或打开搜索前必须先关闭当前浮层，统一由 `OverlayStore` 绑定 `scroll` / 外部 `pointerdown` / `Escape` / `popstate` 自动回收 |
| 模块顶层 TDZ 与 `?v=` 单例分裂 | 启动阶段顶层迁移函数引用后置 `const`/`let` 导致白屏中断；不同文件对同一 ES 模块（如 `overlay-store.js`）使用不同 `?v=` 查询参数导致加载出多份独立单例 | 顶层执行函数前必须声明其依赖的全部 `const`/`let` 常量；改动带全局状态的共享模块时必须全量检索所有 `from "./..."` 同步统一 `?v=`，并连带递增其上游模块与 `index.html` 的 `?v=` 参数 |
| Git 版本管理 | `git add .` / `git add -A` 误将 `android-app/.idea/`、本地密钥或缓存纳入版本库 | 提交前先跑 `git status --short` 与 `git diff --cached --check`，显式按文件暂存；严禁提交 `.env`、数据库密码、`service_role` 密钥、keystore 或个人数据备份 |

---

## 二、知识库

**保存与隐私更新**  折叠标题和详情曾共写 text，改标题覆盖正文且搜索漏检。旧 text 迁入 detail，标题独立，检查重开、撤销和剪贴板。分屏曾共享 550ms 定时器，现按文档合并，永久删除时取消。旧密码曾进入 DOM 属性及备份，现取消录入、阻止含旧密码页上传，明确迁出清除后再同步。

### 1. Bug 与解决方案汇总

| 序号 | 遇到的问题现象 | 解决方案（简述） |
|---|---|---|
| 1 | 新建/删除页面、移动板块或打字时，内容短暂消失或回弹，几秒后又恢复 | **补齐同步队列与防回滚标记** |
| 2 | 偶发新建子页面或输入第一行文字时立马消失，几秒后重新出现 | **延后本地快照至请求返回后** |
| 3 | 修改页面标题时报错：`violates check constraint "entries_title_check"` | **上传前统一兜底空标题** |
| 4 | 按下 `Enter` 换行后当前行文本闪烁消失再出现，且快速输入会丢字 | **局部插块更新 + 同步聚焦** |
| 5 | 文本无法跨块选中 | **跨块拖拽临时解锁可编辑边界** |
| 6 | 选中文本后首次按回退键（`Backspace`）无反应，或删除后又重新出现 | **统一选区删除 + 锁定在编对象** |
| 7 | 正文转一级标题偶尔无反应（或 `# ` 在已有文字前不生效） | **同步对象引用 + 支持前置 `# `** |
| 8 | 打开页面在标题后按 `Enter` 有时不跳转到下一行 | **遇非文本首块自动补空段落** |
| 9 | 在块中间按 `Enter` 未拆成两块；在块首按回退未合并到上一块 | **按光标切分块 + 块首回退合并** |
| 10 | 第一行无文本时按回退键无法删除该空行 | **允许空首行回退直接移除** |
| 11 | 块菜单与斜杠菜单随页面滚动漂移或位置不固定 | **改为画布内相对绝对定位锚点** |
| 12 | 缺少 `@` 快捷触发页面链接与 `Cmd/Ctrl+X` 剪切快捷键 | **新增 `@` 触发与统一剪切逻辑** |
| 13 | 复制/剪切粘贴丢失加粗/颜色/标题级别/缩进与表格结构 | **富文本块级序列化与还原解析** |
| 14 | 从 ChatGPT/网页/内部复制后刚粘贴有格式，切页再切回塌缩成单块纯文本（仅剩加粗） | **文档级粘贴拦截 + 容器递归拆块 + 输入兜底** |
| 15 | `Cmd/Ctrl+A` 全选后复制或 `Backspace` 删除会漏掉最后一个块 | **修正祖先边界判断与首尾选区端点** |
| 16 | `Cmd/Ctrl+A` 全选后直接 `Backspace` 清空会残留空 `H1`；全选后直接 `Ctrl+V` 无反应 | **全删重置空白正文 + 粘贴先清跨块选区** |
| 17 | 轻量表格内部无法跨行跨列选中单元格，内部复制无法复制表格 | **跨单元格解锁可编辑 + 补齐表格序列化** |
| 18 | 外部复制多层嵌套列表（次级点/序号排列）粘贴后缩进丢失 | **递归解析嵌套 `ul/ol` 并递增 `indent`** |
| 19 | 点击反向链接展开/收起跳回页面顶部、超链接页面改名不同步、顶部 `＋` 覆盖当前页、无法撤销复制/删除等块操作 | **局部更新反向链接 + 标题联动同步 + 新建标签页 + 页面级 Undo/Redo 栈** |
| 20 | Edge 浏览器线上跨块选中后按 `Backspace` 无法删除（Chrome 正常，关闭 Edge 迷你菜单后恢复） | **浏览器内置划词浮层抢占焦点/选区** |
| 21 | 从后往前跨块选中无蓝色文字高亮；从前往后跨块选中时块菜单/控件一并高亮；最右侧激活面板右下角高亮边框被 Edge 等浏览器窗口圆角遮挡 | **`setBaseAndExtent` 保留反向焦点 + `contenteditable="false"` 隔离控件 + `.kb-main` 留白与 `inset: 2px; border-radius: 8px`** |
| 22 | 跨块选择后直接粘贴失效、以及 Edge/Windows 在剪贴板 `<body>` 内附带 `<meta>` 导致行内文本粘贴漏判 | **粘贴前还原 `_kbRestoreEditable()` 并兜底首个可编辑块 + 用 `querySelector("[data-kb-inline]")` 替代 `children.length === 1` 判断** |
| 23 | **【重点】** Edge 浏览器中复制/剪切后无法粘贴（含粘贴到外部软件失败及内部无法复制） | **异步 `writeRichClipboard()` 与同步 `clipboardData` 竞争覆写 + 未置 `copyEventHandled = true` 导致 `Ctrl+C` 兜底误触发；改为单块放行原生 `copy`、仅在事件未触发时才走兜底** |
| 24 | 多开分屏下将某页面移入回收站后，分屏布局未立即同步清理或跨库跳转；移动端进入知识库聚焦模式后点击左上角 `☰` 无法滑出空间导航栏 | **`trashKnowledgePage` 递归标记子树并立即执行 `sanitizeSplitNode` + `saveSplitLayout()` 坍缩空面板；`body.kb-focus-mode .sidebar.open` 显式覆盖 `transform: translateX(0)`** |
| 25 | 多开分屏下某个面板切换页面/标签时，其他分屏面板的阅读滚动位置会重置回到顶部 | **在 `kbState.paneScrollTops` 中按 `paneId` 记录 `{ pageId, scrollTop }`，全量重绘绑定时仅在 `pageId` 一致时恢复原滚动位置** |
| 26 | 移动端知识库正文超出屏幕两侧，且无法上下滑动 | **`.kb-blocks` / `.kb-heading-children` 网格轨道改为 `minmax(0, 1fr)`、块级补充 `min-width: 0` 与移动端卡片单列堆叠；补齐移动端 `.content` 至 `.kb-canvas-scroll` 全链路 `flex: 1; min-height: 0` 约束，避免 `touchmove` 防橡皮筋逻辑因无有效可滚动容器而拦截滑动** |
| 27 | 移动端知识库首页在卡片区域无法上下滑动（`scrollTop` 卡在 0） | **移除 `* { overscroll-behavior: none }`，将 `overscroll-behavior: none` 收缩至 `html, body`、`.main-area`、`.kb-canvas-scroll`、`.kb-side-scroll` 等真实滚动容器；移动端 `.topbar` 补 `flex: none`；`touchmove` 防回弹守卫增加 `±2px` 抖动容差、`range` 滑块放行与横向滚动判断** |
| 28 | 启动时存在旧版知识库本地数据需迁移（`migrateKnowledgeEntries(entries)` 返回 `true`）时页面直接白屏报 `ReferenceError: Cannot access 'cloud' before initialization` | **调整 `app.js` 顶层变量声明顺序，将 `let cloud = null; let session = null;` 置于 `if (migrateKnowledgeEntries(entries)) persistLocal();` 之前，消除 TDZ 死区报错** |
| 29 | 在单库聚焦模式下移向左上角点击「← 知识库」时易误触最左侧空间抽屉弹出遮挡或偶发卡死不收起 | **热区下移 `top: 38px` 避开顶栏、限宽 `7px` 并加 `200ms` 触发延迟；抽屉展开时绑定全局 `mousemove`（`clientX > 抽屉宽 + 24px` 立即收起）及 `window.blur` / `mouseleave` 强收兜底** |
| 30 | 多开分屏（尤其跨知识库分屏）下点击非激活面板右上角功能按钮时，第 1 次仅激活分屏，第 2 次才响应功能 | **分离焦点切换与 DOM 重建：`setActivePane()` 严禁调用 `kbCtx.render()` 重建分屏/顶栏，跨库时仅局部刷新同级 `#kb-sidebar`；顶栏 5 按钮显式绑定所属 `paneId` 与 `docId`** |
| 31 | 窄分屏下大纲刻度线贴靠宽表格右边框、分屏可被无限拖窄、极窄屏正文右半截消失及 Tab 栏左右按钮挤压/下拉菜单被大纲遮挡 | **统一 `KB_MIN_PANE_WIDTH = 300` 约束 + `.kb-canvas-scroll` 右侧安全走廊与刻度线 `right: 14px`（`14/10/7/5px`）+ 全链路 `min-width: 0` 与表格独立横向滚动 + `.kb-tabbar` 严格 Flex 隔离（`z-index: 15`）及 `@container kbpane (< 380px)` 折叠次要按钮** |
| 32 | 斜杠菜单原子组件标题竖排挤压且靠近视口底部被裁切、金字塔切换配色后梯形层仍显示默认绿、组件悬浮条遮挡标题 | **将 `.kb-float-item span` 收窄为直接子图标选择器 `> span:first-child` 并放宽 `.kb-slash-menu` 最小宽 `252px` 且在 `positionAnchoredMenu` 中增加底部空间不足向上翻转；金字塔梯形层直接继承父容器 `theme` 并随容器改色同步刷新未覆盖子节点；`.kb-atom-quickbar` 统一改用 `bottom: calc(100% + 6px)` 置于组件上方** |
| 33 | 知识库卡片（如账号卡）右上角悬浮工具栏 `kb-card-toolbar` 遮挡卡片顶部标题，或与选中态快捷条 `kb-info-quickbar` 横向碰撞 | **在 `kb-cards.js` 中抽出 `.kb-card-topbars` 统一包裹 `.kb-info-quickbar` 与 `.kb-card-toolbar` 并定位至 `bottom: calc(100% + 8px)`，配合 `flex-wrap: wrap-reverse` 自动上下错行、`.kb-card-toolbar::after` 悬停桥接（选中态关闭防遮挡）及 `:hover` 提升 `z-index: 7`** |
| 34 | 知识库多列卡片行（如 3 行 × 2 列共 6 张账号卡）点击第 1 行第 1 张卡时多行同列卡片一并被蓝框选中，且修改标题/账号/简介时文字莫名消失或跳到其他行卡片上 | **`cloneBlockDeep()` 深度刷新 `cardRow.columns[]` / `webLink` / `navItems` 的 UUID、`duplicateKnowledgePage()` 改走 `cloneBlockDeep()`；`ensureKnowledgeBlocks()` 与 `migrateKnowledgeEntries()` 内置无损幂等 `dedupeKnowledgeBlocksIds()` 自动修复存量重复 ID（保留全部已有文字与旧字段）；`findCardLocation(cardId, sourceEl)` 优先按 `[data-kb-card-row]` + `[data-kb-card-col]` DOM 位置精确定位，`selectCardInDom()` 优先单选目标 DOM 节点** |
| 35 | 小记转知识库后生成的文档在大厅“消失”找不到，且在「最近访问」中被误显示为所属知识库等于自身标题；在待归档聚焦态下打开回收站过滤为空 | **`getRootKbId()` 原先未校验祖先终点是否满足 `isKnowledgeBaseEntry(cur)`，导致 `parentId: ""` 的孤儿文档返回自身 ID；修复为仅命中真实知识库容器才返回其 ID、否则返回 `null`；新增虚拟聚焦态 `KB_UNFILED_ID = "__unfiled__"` 与大厅按需「待归档」收件卡片（支持直接阅读/编辑与一键归档到知识库），并修正 `openKnowledgeTrash()` 与 `⌘K` 对 `__unfiled__` 作用域的处理** |

### 2. 根本原因分析与防错规范

#### （1）云端 Realtime 自回声与异步竞态（问题 1、2、6、7）
- **原因**：早期未在状态修改时立即调用 `markPendingSync` / `markPendingDelete`；`syncCloudEntries()` 在网络请求前就拍了 `previousEntries` 快照，且替换 `entries` 后编辑器事件闭包仍持有旧对象引用；后台静默同步触发 `render()` 打断输入。
- **防错**：
  - 修改/删除 `entries` 时必须第一时间打待同步/待删除标记；
  - `syncCloudEntries()` 必须在 `await` 返回后再读取本地最新快照，对正在编辑或 `updatedAt` 更新的条目保留本地引用；
  - 同一记录上传走串行队列（`kbSaveQueue`）+ 深拷贝快照；
  - 检测到用户正在 `#kb-workspace` 输入时禁止后台静默 `render()`。

#### （2）数据库约束与前端编辑态不一致（问题 3）
- **原因**：`entries` 表有 `check (char_length(title) between 1 and 120)`，而前端允许临时清空标题输入框，550ms 自动保存将 `""` 发往云端。
- **防错**：在 `entryToRow()` 统一出口集中兜底空标题与长度截断，隔离前端编辑态与持久化契约。

#### （3）全局重绘与异步聚焦导致闪烁/丢字（问题 4、9）
- **原因**：`Enter` 换行触发了全量 `render()`，且 `focusBlockElement()` 放在 `requestAnimationFrame` 中产生约 16ms 焦点空窗期。
- **防错**：高频键盘操作严禁全量重绘，改用 `rerenderBlocksOnly` 或单节点插入，并同步设置精确的 `Selection`/`Range` 折叠点。

#### （4）`contenteditable` 孤岛、选区边界与表格隔离（问题 5、6、9、10、12、15、16、17）
> [!IMPORTANT]
> **重点防错标注：文本跨块选中与跨块删除（`Backspace` / `Delete`）**
> Chromium 在鼠标按下（`mousedown`）于某个 `contenteditable="true"` 块内时，会把本次拖拽的原生 `Selection` 死锁在该块内部；仅靠 `mousemove` 事后把 `contentEditable` 设为 `"false"`，在快速拖拽或跨块删除时仍可能被浏览器吞掉或无法延伸到其他块。
> **必须同时满足以下三点才能保证跨块选中删除 100% 稳定**：
> 1. `mousedown` 时通过 `document.caretRangeFromPoint` 记录起始字符位置 `dragStartCaret`；
> 2. 跨出起始块后，在 `mousemove` 中用 `dragStartCaret` 与当前 `caretRangeFromPoint` 显式重建 `Selection` `Range`（支持正/反向拖拽）；
> 3. 所有跨块 `Backspace` / `Delete` / `Cmd+Ctrl+X` / `Cmd+Ctrl+V` 统一由文档级 `deleteKbSelection` 处理（使用 `rangeIntersectsBlocks` 兼容选区边界漂移到 `.kb-canvas-inner` / `.kb-canvas-tail` 的情况，且拖拽选区期间暂停弹出划词悬浮条 `#kb-bubble-bar` 避免遮挡向上拖拽），并在 `applyUndoRedo` 撤销/重做时使用 `focus({ preventScroll: true })` 并恢复 `.kb-canvas-scroll.scrollTop` 防止跳回页首。

- **原因**：
  - 每个块与每个表格单元格各自是独立的 `contenteditable="true"`，Chromium 默认阻止拖拽选区跨出单个 `contenteditable`；
  - 跨块/全选时将 `contentEditable` 设为 `"false"` 后，焦点离开块元素，导致绑在块上的 `Backspace`、`paste` 失效，且 `Ctrl+A` 若把选区端点落在父容器 `.kb-block-content` 上，会导致 `editableEl.compareDocumentPosition(boundaryNode)` 返回 `DOCUMENT_POSITION_CONTAINS` 而非 `FOLLOWING`，从而漏掉最后一个块。
- **防错**：
  - `copy`、`cut`、`paste`、`keydown`（`Backspace`/`Delete`/`Cmd+Ctrl+A`/`Cmd+Ctrl+X`）统一收口到文档级处理器；
  - 拖拽跨块或跨表格单元格时统一通过 `unlockCrossSelect()` 解锁 `[data-kb-editable], [data-kb-cell]`；
  - `extractEdgeHtml()` 必须显式处理 `DOCUMENT_POSITION_CONTAINS` 父级边界；
  - 边界检查固定覆盖：**第 0 块**、**最后一块**、**全选清空重置**、**表格/图片/分割线等非文本块**以及 **IME 组合输入（`e.isComposing`）**。
  - **浏览器环境干扰排查与彻底兼容方案（Edge 迷你菜单 / 划词扩展）**：Edge 的「选择文本时显示迷你菜单」会在非 `contenteditable` 文本上弹出并抢走键盘焦点。若跨块选中时只是把所有块设为 `contentEditable="false"`，就会触发该菜单。**标准兼容写法**：在 `unlockCrossSelect()` 中将 `contentEditable="true"` 临时提升到外层容器 `.kb-blocks`，同时移除子块 `[data-kb-editable]` / `[data-kb-cell]` 上的 `contenteditable` 属性（并在 `restoreEditable()` 时还原）。这样既能跨块自由拖拽选中，又能保证选区内 `isContentEditable` 始终为 `true`，使 Edge 迷你菜单不再弹出抢焦。

#### （5）外部富文本粘贴、纯文本多行与剪贴板图片干扰（问题 13、14）
- **原因**：
  - 部分应用（Word/WPS/微信/网页）复制富文本时剪贴板会附带 `image/*` 缩略图项，若优先判断图片且 `getAsFile()` 为空或未放行文本，会跳过 `preventDefault()` 回退为浏览器原生粘贴；
  - 原生粘贴把 `<h1>`/`<p>`/`<ul>`/`<div>` 塞进单个块内，表面“看似有格式”，随后 `input` 调用 `sanitizeInlineHtml` 剥离块级标签只剩 `<b>`，切页重开后就塌缩为单块；
  - ChatGPT/网页文章常以 `<div>`/`<span>`/`<section>`/`<article>` 深层包裹块级标签，或纯文本带 `\n` 换行。
- **防错**：
  - 仅当无纯文本且 HTML 仅含 `<img>` 时按图片粘贴；
  - `parseClipboardHtmlToBlocks` 通过 `querySelector` 检测 `DIV`/`SPAN`/语义容器的任意层级块级后代并递归拆块，同时将纯文本 `\n` 多行拆为独立段落块，并立即调用 `savePage(page, { immediate: true })`；
  - 在 `input` 中加兜底检测：一旦单块内出现块级标签，自动拆分为真实块。

#### （6）浮层菜单定位坐标系错位（问题 11）
- **原因**：`/` 与块菜单挂在外部并用 `position: fixed`，随 `#kb-canvas-scroll` 滚动时发生视觉漂移。
- **防错**：跟随文档块出现的浮层必须放在滚动容器内部并用 `position: absolute` 相对锚定；仅划词气泡条与全局弹窗使用视口坐标。

#### （7）【重点标注】Edge 浏览器剪贴板竞争与原生事件放行（问题 20、22、23）
- **原因**：
  1. 在 `copy` / `cut` 事件中**同时**调用同步 `event.clipboardData.setData(...)` 和异步 `navigator.clipboard.write(...)`（`writeRichClipboard`），会导致 Edge 下异步剪贴板写入与同步写入竞争、甚至在权限/手势受限时覆写或清空系统剪贴板；
  2. 对单块行内普通复制放行原生 `copy` 时若忘记同步设置 `copyEventHandled = true`，`keydown` 中的 `setTimeout` 兜底逻辑会误判为“未触发 copy”并再次调用 `writeRichClipboard()`，导致 Edge 下连站内复制也被破坏；
  3. **刷新标签页仍无效、重启后恢复的原因**：前期异步竞争或 Edge 剪贴板写入异常会造成 **Edge 浏览器主进程剪贴板句柄（`ui::ClipboardWin`）或 Windows 系统剪贴板服务链（`cbdhsvc`）卡死在异常状态**——此时即使强刷页面加载到最新版 `knowledge-notion-37`，站内因走 `internalClipboard` 仍可粘贴，但浏览器进程无法把数据真正写入 Windows 系统剪贴板；只有重启 Edge / 系统才会重置该剪贴板句柄并恢复外部粘贴。
- **防错**：
  - `document` 级 `copy` 监听器只要命中知识库选区，无论是否拦截都要第一时间置 `copyEventHandled = true`；
  - 单块行内普通复制（`!payload.isMultiBlock`）不调用 `event.preventDefault()`，完全交由浏览器原生写入系统剪贴板；
  - `copy` / `cut` 事件处理内部仅使用同步 `event.clipboardData.setData("text/plain", ...)`（先写纯文本确保外部软件可读）+ `setData("text/html", ...)`，绝不在同一次 `copy`/`cut` 事件里并发调用异步 `navigator.clipboard.write`；
  - `internalClipboard`（内存剪贴板）仅用于站内 `paste` 时补充被 Edge 剥离的 `data-kb-*` 结构信息；若验证剪贴板修复前曾触发过 Edge 剪贴板锁死，需彻底关闭并重启 Edge 进程（而非仅刷新标签页）。

#### （8）多开分屏切换页面时其他面板滚动条归零（问题 25）
- **原因**：`openPageInPane`、切换标签页等操作会调用 `kbCtx.render()` 重绘整个 `#kb-workspace` DOM，所有分屏的 `.kb-canvas-scroll` 容器都会被重建，导致未切换页面的其他面板 `scrollTop` 也被重置为 `0`。
- **防错**：在 `kbState.paneScrollTops`（`Map<paneId, { pageId, scrollTop }>`）中持续记录每个面板 `.kb-canvas-scroll` 的当前 `scrollTop`（含联动滚动同步后的位置）；`bindKnowledgeWorkspace()` 挂载新 DOM 后，比对 `paneId` 与 `pageId`：若仍为同一页面则同步恢复 `scroller.scrollTop`（并在 `requestAnimationFrame` 中兜底确认），若已切换至新页面则重置为 `0`。

#### （9）网页链接多形态粘贴、防裂图与异步回填防抢焦
- **问题与风险**：① 浏览器从地址栏复制 URL 时常同时写入 `text/plain` 与含 `<a>` 的 `text/html`，若按普通富文本走 `parseClipboardHtmlToBlocks` 或 `sanitizeInlineHtml` / `sanitizeNoteHtml`，会丢失结构化 `data-link-*` 属性；② 第三方站点 Favicon / OG 封面图存在跨域屏蔽（`ERR_BLOCKED_BY_ORB`）、404 或离线超时，直接插入 `<img>` 会出现裂图图标；③ 异步元数据回填卡片时若全量调用 `rerenderBlocksOnly()`，会打断用户正在其他块的输入并丢失焦点；④ 快选条打开原地输入「自定义名称」时，`focus()` 引发的微滚动会触发全局 `scroll` 自动关闭监听器导致输入框闪退；⑤ 旧版 `Microlink`（易 429 限流或把 B 站 `BV` 号当作标题返回）/ `JsonLink`（返回 HTML 错误页）/ `AllOrigins`（易超时）串行抓取失败后把 `deriveSiteNameFromDomain` 网站名直接写入 `siteTitle`（且有 `/favicon.ico` 时仍写入持久化缓存），导致「网页名称（原称网址名称）」模式长期只显示网站品牌名而非实际网页标题，且忽略了浏览器地址栏 HTML `<a>` 中自带的网页标题。
- **防错**：
  - 在 `knowledge.js` 与 `app.js` 粘贴拦截前改用 `extractPastedLinkData(plainData, htmlData)` 识别单条合法 URL，并在浏览器附带单 `<a>` HTML（如 Edge 链接格式复制）时同步提取锚文本作为初始网页标题；`sanitizeInlineHtml` 与 `sanitizeNoteHtml` 统一委托 `sanitizeAnchorElement()` 校验并保留 `a.tz-web-link` 全部 `data-*` 元数据属性；
  - `fetchLinkMetadata` 优先走同源与官方 CORS API（如维基百科 REST Summary）及旧方案（已由本节开头的隐私规则替代）使用 `open.iframe.ly/api/iframely`，未取到完整网页标题或子页面仅返回站名时并发回退 `oembed` / `microlink` / `noembed` / `allorigins`；在 `parseMetaFromHtmlString` 中当 `og:title` 仅等于站名时优先取 `<title>`，并通过 `isUrlOrDomainLike` 与 `isLikelyBareIdTitle` 过滤裸域名及 URL 末段 ID（如 `BV1xx411c7mD`）；抓取失败时 `siteTitle` 留空且不写入持久化缓存（`tianzi.link-meta-cache.v2`），仅在展示层由 `getLinkDisplayLabel` 兜底显示 `deriveSiteNameFromDomain`；切换至「网页名称」或「卡片简介」时若检测到 `needsLinkTitleHydration`（无标题或仅有兜底站名），自动触发异步补抓；
  - 配合 `probeImageUrl` 预探测及 `bindGlobalBrokenImageGuard()` 文档级捕获阶段（`useCapture = true`）`error` 监听，自动清理失败图标与封面图容器，杜绝裂图；卡片异步元数据回填仅局部替换所属 `[data-kb-block]` 节点；快选条与悬停气泡在 `editingCustom === true` 时暂停自动关闭，并使用 `focus({ preventScroll: true })`。

#### （11）知识库大厅分组拖拽、启动迁移 TDZ 死区与时间戳污染（问题 28）
- **问题与原因**：
  1. **启动初始化 TDZ 报错**：`app.js` 在顶层执行 `if (migrateKnowledgeEntries(entries)) persistLocal();`，而 `persistLocal()` 内部读取 `cloud && session` 时，这两个 `let` 变量当时声明在迁移调用之后，导致只要本地存在需要迁移的旧知识库条目，启动即抛出 `ReferenceError: Cannot access 'cloud' before initialization`；
  2. **原生 HTML5 拖拽在分组整体收起时中断**：若分组排序沿用原生 `draggable="true"`，在 `dragstart` 瞬间将所有分组折叠成单行标题条改变 DOM 高度与坐标，Chromium 会立即判定拖拽目标失效而提前触发 `dragend`；此外在触摸端若对卡片直接监听立即移动拖拽，会阻断手指在卡片区域的垂直滚动；
  3. **元数据调整误改文档更新时间**：跨分组移动、置顶或调整 `sortOrder` 若直接走正文 `savePage()`，会顺带覆写 `kb.data.updatedAt`，导致 `按更新时间` 排序和列表更新时间列被误刷新，且在 `按名称` 模式下同组拖拽若从 `"custom"` 顺序算索引而非当前可见顺序算索引，会出现落位错乱。
- **预防与修复规范**：
  1. `app.js` 顶层将 `let cloud = null; let session = null;` 置于所有可能调用 `persistLocal()` 的初始化迁移之前；
  2. 知识库大厅卡片/列表行与分组排序统一采用基于 `window` Pointer Events 的自研拖拽引擎（`kbLobbyDrag`）：鼠标端严格校验 `Math.hypot(dx, dy) >= 5` 阈值避免普通点击误判，触摸端对卡片走 `320ms` 长按判定且滑移 `> 8px` 立即放行垂直滚动，仅分组抓手 `.kb-group-drag-handle` 设置 `touch-action: none`；分组拖放排序通过容器 CSS 类 `.is-group-reordering` 无重建收起组体，悬停折叠分组 `400ms` 原地切类展开而不销毁被拖节点；
  3. 元数据变更（`isPinned`、`groupId`、`sortOrder`、分组重命名/排序）统一使用 `saveKnowledgeMetaChanges()` 仅刷新顶层同步用 `entry.updatedAt` 而保留 `entry.data.updatedAt`；同组调序必须以当前 `kbState.sortMode` 的渲染顺序 `getDashboardBucketKbs(dstKey, kbState.sortMode)` 为基准计算新索引。

#### （12）回收站「单删 / 整库删」边界：已删父链截断、捞出子节点串库、空壳原库幽灵文档与双层弹窗 `Esc` 错关
- **问题与原因**：
  1. **原库归属识别被软删除截断**：旧版 `getRootKbId()` 遇到 `parent.data.trashedAt` 即提前 `break`，导致知识库被删后，库内所有已删除文档（含此前单删的 `deleted_alone` 与随库删的 `deleted_with_kb`）均无法回溯到原属知识库；
  2. **捞出或彻底清理父节点导致子节点失联或串库**：若已删文档 `D` 下仍挂有已删子文档 `D_child`（`parentId = D.id`），在将 `D` 捞出到其他活跃知识库 `T` 时若未重接 `D_child.parentId`，`D_child` 会因 `parentId` 链路跟随 `D` 而错误归入目标库 `T`；
  3. **空壳原库恢复留下幽灵文档**：在「原库已删」二选一恢复弹窗中选择「先恢复原知识库并放回该文档」且未勾选「一并恢复原库删除时的全部文档」时，原知识库转为活跃并离开「已删除知识库」Tab，若不处理该库剩余的 `deleted_with_kb` 文档，它们会同时从两个 Tab 中消失成为不可见幽灵数据；
  4. **叠层弹窗按 `Esc` 误关底层弹窗**：`app.js` 全局 `Escape` 监听原先使用 `document.querySelector(".modal-backdrop:not([hidden])")` 只取 DOM 首个打开遮罩，导致在回收站上方打开二次确认框时按 `Esc` 会误关底层回收站弹窗。
- **预防与修复规范**：
  1. 回收站专用回溯链 `getRawRootKb()` / `getOriginalKbInfo()` 遍历完整 `parentId` 链（不因 `trashedAt` 中断），并在软删除时快照 `kbId`/`kbTitle` 作为父节点物理清理后的兜底元数据；`trashKnowledgeNodes()` 删库时仅扫描 `deletedAt === null` 的存活文档写入 `deleteType = 'deleted_with_kb'`，严格保留既有 `deleted_alone` 文档；
  2. `restoreDocToTargetKb()` 与 `purgeSingleDoc()` 在变更或移除文档前先将仍处于回收站的子节点 `parentId` 重接至原父节点或原属知识库；
  3. `restoreShellKbWithDoc()` 在恢复空壳原库时将未一并恢复的 `deleted_with_kb` 文档平滑转为 `deleted_alone`，确保其继续在「已删除文档」中可见且可恢复/清理；
  4. `app.js` 全局 `Escape` 处理与返回栈统一取 `openModals[openModals.length - 1]`（最顶层可见弹窗）。
- **原因**：
  1. `styles.css` 在全局通配符 `*` 上设置了 `overscroll-behavior: none`。在 Chromium/Blink（含 Android WebView 与移动端 Chrome/Edge）中，当带有 `overflow: hidden` 的非滚动卡片或截断文本元素（如知识库首页占满首屏的 `.kb-recent-card { overflow: hidden }`、`.kb-base-title`、`.kb-base-desc`）也拥有 `overscroll-behavior: none` 时，Blink 合成器会将其视为滚动链阻断边界（scroll-chaining boundary），把触摸滑动吞掉而不向上传递给外层的 `.kb-canvas-scroll`，导致手指落在「最近访问」卡片上滑动时完全无法滚动；
  2. `app.js` 全局 `touchmove` 防回弹监听器若未对首帧 `±2px` 触控微抖动留出容差、未放行横向滚动容器（`overflow-x: auto`）与 `<input type="range">`，在边界状态下易提前调用 `e.preventDefault()` 锁死整次触摸手势；
  3. 移动端 `.topbar` 缺少 `flex: none`，在非知识库长页面中可能被 `.content` 挤压收缩高度。
- **预防与修复规范**：
  1. **严禁在通配符 `*` 或非滚动元素（尤其是 `overflow: hidden` 卡片/文本截断容器）上写 `overscroll-behavior: none / contain`**，仅加在 `html, body` 及真实需要防穿透/防回弹的滚动容器（`.main-area`、`.kb-canvas-scroll`、`.kb-side-scroll`、弹窗主体等）；
  2. 嵌套独立滚动视图（如 `.content` → `#kb-workspace` → `.kb-main` → `.kb-canvas-scroll`）必须维持整条 Flex 链路的 `flex: 1; min-height: 0` 与外层 `overflow: hidden`，唯一内层滚动容器显式设置 `overflow-y: auto; -webkit-overflow-scrolling: touch`，且父级固定顶栏（如 `.topbar`）显式声明 `flex: none`；
  3. 全局 `{ passive: false }` 的 `touchmove` 拦截只做边界阻断：忽略 `±2px` 内微抖动，优先放行横向可滚容器与滑块控件，切勿无条件拦截未越界的触摸滑动；
  4. 修改样式或脚本后务必同步递增 `index.html` 的 `?v=...` 版本号并用移动端视口 + 真实触摸事件（`Input.dispatchTouchEvent`）覆盖卡片表面区域验证。

#### （13）收起单库左侧边栏后右侧主内容区宽度塌陷为 `0`（整页空白）
- **问题与原因**：`.kb-workspace.is-collapsed` 原先设置 `grid-template-columns: 0 0 minmax(0, 1fr)`，但同时将 `.kb-sidebar` 设为 `position: fixed`（脱离 Grid 文档流）、将 `.kb-resizer` 设为 `display: none`（脱离 Grid 文档流），导致唯一仍在流内的网格子项 `.kb-main` 被 CSS Grid 自动放置到第 1 列（宽 `0px`），进而使右侧所有正文内容及展开按钮 `[◧]` 一并被压扁消失。
- **预防与修复规范**：将 `.kb-workspace.is-collapsed` 改为单列 `grid-template-columns: minmax(0, 1fr)`，使脱离流后的唯一在流子项 `.kb-main` 占满 `100%` 宽度；同时保留 `Cmd/Ctrl + \` 快捷键与首个分屏顶栏左侧 `[◧]` 展开按钮，确保侧边栏收起态下右侧内容正常铺满且随时可一键展开。

#### （14）左边缘工作空间抽屉误触卡死 & 非激活分屏按钮「点两次」竞态（问题 29、30）
- **现象与原因**：
  1. **左边缘热区与左上角返回冲突、抽屉偶发卡死**：`.app-edge-hotzone` 原先设 `top: 0; height: 100vh;` 且无触发延迟，`mouseenter` 立即打开抽屉，用户把鼠标移向左上角 `38px` 顶栏点击「← 知识库」时极易擦边触发抽屉盖住返回按钮；且仅靠热区与侧栏 `mouseleave` 关闭，若指针快速越过侧栏或切出窗口，抽屉会卡死常驻。
  2. **非激活分屏顶栏按钮需点击两次**：`.kb-pane` 在 `mousedown` 与 `focusin` 中调用 `setActivePane(paneId)`；当非激活分屏展示另一知识库文档时，`setActivePane()` 判断 `nextRootKb !== kbState.activeKbId` 并直接调用全量 `kbCtx.render()`，在 `mousedown` 阶段销毁了刚点击的顶栏按钮 DOM，导致随后的 `mouseup` / `click` 事件丢失；第 1 次点击只能完成焦点激活，必须点第 2 次才能触发功能。
  3. **Tab 路径 Tooltip 单行截断与大纲固定挤压**：单行 Tooltip 在父级目录过长时尾部当前页名被吞掉；大纲固定后若仍为 `position: absolute` 会遮挡正文，若直接切 `position: relative` 无宽度过渡则正文跳变，且 `< 560px` 极窄分屏下强行固定 `180px` 会挤压阅读空间。
- **预防与修复规范**：
  1. `.app-edge-hotzone` 必须跳过 `38px` 顶栏（`top: 38px; height: calc(100vh - 38px); width: 7px;`）并设置 `200ms` 悬停延迟（`mouseleave` 立即取消打开定时器）；通过 `AbortController` 单例绑定全局交互，抽屉展开期间监听 `window` `mousemove`（`clientX > 抽屉宽度 + 24px` 立即收起）及 `window.blur`、`document/html mouseleave`、`window mouseout(!relatedTarget)` 强制收起并注销 `mousemove` 监听。
  2. **`setActivePane(paneId)` 严禁触发 `.kb-main` 或全量 `kbCtx.render()`**：仅在原 DOM 切换 `.is-active-pane`；跨库切焦点时仅通过 `rerenderKbSidebarOnly()` 局部重渲染同级兄弟节点 `#kb-sidebar` 并独立绑定 `bindKbSidebarEvents()`，保证分屏顶栏与 5 个功能按钮（`🔍`/`📖`/`☆`/`◫`/`⋯`）在 `mousedown` → `click` 完整周期内 DOM 零重建且显式携带各自 `paneId` 与 `docId` 上下文，实现非激活分屏单击一键直达。
  3. Tab 悬停路径重构为双行布局（首行每级父目录独立 `<span>` `max-width: 120px` 截断，次行完整折行展示当前页名）；`.kb-editor-shell` 改为横向 Flex 布局，`.kb-mini-toc` 固定态宽度从 `0` 平滑过渡到 `180px`（`0.28s cubic-bezier(.25,1,.5,1)`）伴随左侧 `1px` 分割线与图钉交叉淡入旋转，并通过 `ResizeObserver` 在分屏宽度 `< 560px` 时自动隐藏图钉与固定态。

#### （15）单库工作台 5 项微交互精修：大纲固定/取消固定闪烁回弹、左上角库名误触、Tab 悬停路径排版、相对标题刻度映射与长标题挤掉关闭按钮
- **现象与原因**：
  1. **点击大纲图钉 `📌` 固定/取消固定闪烁回弹**：旧版 `.kb-toc-card` 在悬停态为 `position: absolute; right: 16px; top: 44%; transform: translateY(-50%)`，固定瞬间切换为 `position: relative; width: 100%`（此时外层 `.kb-mini-toc` 正从 `width: 0` 扩向 `180px`，导致卡片宽度瞬间坍塌再拉宽且锚点跳变），同时 JS 挂载 `.is-docking` 触发 `@keyframes kb-toc-dock-morph`（首帧 `opacity: .5`），造成固定瞬间明显闪动；取消固定时仅移除 `.is-pinned` 未同步清除 `.is-open` 且缺少冷却锁，指针仍停留在右侧热区时浮层立即回弹。
  2. **左上角知识库名称误触发跳转**：`.kb-focus-header` 中 `.kb-header-kb-link` 使用 `<button data-kb-open="...">`，被 `bindKbSidebarEvents()` 统一绑定点击跳转且附带手型光标与 Hover 底色。
  3. **Tab 悬停路径 Tooltip 强制双行加粗、刻度线按绝对级别且漏掉 `H4`–`H6`、长标题挤掉 Tab 关闭按钮 `×`**：① `#kb-tab-tooltip` 未区分短/长路径一律双行且标题 `font-weight: 600`；② `renderMiniToc()` 仅过滤 `level <= 3` 且 CSS 按绝对级别 `.kb-toc-h1/h2/h3` 写死宽度，导致仅含 `H2/H5/H6` 的文档丢失后两级且刻度宽度失衡；③ `.kb-tab` 缺少 `overflow: hidden`，`.kb-tab-title` 缺少 `flex: 1 1 auto; min-width: 0`，`.kb-tab-close` 缺少 `flex-shrink: 0`，导致超长标题将 `×` 挤出页签可视区。
- **预防与修复规范**：
  1. **零闪烁大纲布局与防回弹锁**：外层占位槽 `.kb-mini-toc.pane-outline-slot` 默认 `width: 0; border-left: 1px solid transparent`，固定态仅增量添加 `.is-pinned` 扩宽至 `196px` 并显色 `--border-color`；内层面板 `.kb-toc-card.pane-outline-panel` **在悬停与固定态始终保持 `position: absolute`**，严禁 `innerHTML` 重建、严禁切换 `position` 或挂载 `@keyframes`，仅通过纯数值过渡（`top/right/max-height/border-radius/box-shadow/border-color/opacity/transform`）平滑停靠；取消固定时置位 `suppressHoverUntilLeave = true` 与 `450ms` 冷却定时器（`!tocEl.matches(":hover")` 后复位），面板淡出同时 `.kb-toc-bars` 设 `150ms` 过渡延迟柔和淡入。
  2. **左上角静态库名**：`.kb-header-kb-link` 改为纯静态 `<div>`（移除 `data-kb-open`），样式设 `cursor: default` 且无 `:hover` 背景，仅保留 `← 知识库` 返回大厅。
  3. **自适应单/双行 Tooltip**：先以隐藏单行测量实际宽度，未超 `min(290px, window.innerWidth - 24)` 时保持单行（`font-weight: 400`）；超长时切换双行，首行父路径每段独立 `max-width: 120px` 省略（`11.5px` `#6B7280`），次行当前文档名保持 `12.5px` `#374151` 与 **`font-weight: 400`（不加粗）** 自动换行。
  4. **相对标题层级刻度映射**：`renderMiniToc()` 覆盖 `H1`–`H6`，按去重升序 `uniqueLevels` 计算 `rank = uniqueLevels.indexOf(h.level)` 并统一映射 `14px / 10px / 7px / 5px`（同步套用 `.kb-toc-rank-0..3` 目录缩进）。
  5. **Tab 关闭按钮防挤出**：`.kb-tab` 设 `max-width: 180px; min-width: 72px; overflow: hidden`，`.kb-tab-emoji` 与 `.kb-tab-close`（`16px × 16px`）均锁定 `flex-shrink: 0`，`.kb-tab-title` 锁定 `flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap`。

#### （16）窄分屏专项：大纲居中避让、300px 最小分屏下限、防右半截裁切与顶栏重合/折叠（问题 31）
- **现象与原因**：
  1. **窄分屏大纲刻度线贴靠宽表格**：`.kb-canvas-scroll` 缺少右侧安全留白，`.kb-toc-bars` 距右 `16px` 且 `16/12/8/6px` 偏宽，导致窄屏下刻度线紧贴表格右边框。
  2. **分屏无像素下限与宽屏回弹**：分屏仅靠百分比 `0.18–0.82` 约束，不仅在窄窗口下可将单屏压至百余像素崩溃，在超宽屏下拖至 `300px`（`< 18%`）还会被 `sanitizeSplitNode()` 强制弹回 `18%`。
  3. **极窄分屏正文右半截消失**：`.kb-todo-row` / `.kb-list-row` / `.kb-callout-block` / `.kb-toggle-head` 内的 `.kb-editable` 缺少 `flex: 1; min-width: 0;`（Flex 子项默认 `min-width: auto` 拒绝收缩）、`.kb-split-node.is-vertical` 缺少 `grid-template-columns: minmax(0, 1fr)`、全宽模式固定 `96px` 左右内边距在窄屏挤占正文、以及 `.kb-table-controls` 放在 `.kb-table-wrap` 内部随宽表格横向滚走。
  4. **顶栏挤压与下拉菜单被大纲遮挡**：`.kb-tab` 设 `flex: none` 导致单条长页签超出 `.kb-tabs-left` 并将 `×` 推至可视区外；`.kb-tabbar`（`z-index: 7`）低于 `.kb-mini-toc`（`z-index: 12`），在 `.kb-pane-body` 无独立层叠上下文时导致 `⋯` 展开的 `.kb-page-menu` 被大纲面板遮挡；此外若 `.kb-pane` 开启 `container-type: inline-size` 时误将 `fixed` 浮层放入 `.kb-pane` 内部会导致其受 containment 定位偏移。
- **预防与修复规范**：
  1. **右侧安全走廊与刻度线居中**：`.kb-canvas-scroll` 设置 `padding-right: clamp(38px, 5%, 56px)`（移动端 `≤700px` 无大纲时重置 `padding-right: 0`），`.kb-canvas-inner` 右内边距收零由滚动容器统一承担留白；`.kb-toc-bars` 调至 `right: 14px; padding: 10px 4px;`，四档刻度收紧为 `14px / 10px / 7px / 5px`，稳居表格右边界与 `6px` 细滚动条之间。
  2. **统一 `KB_MIN_PANE_WIDTH = 300` 约束链**：定义 `KB_MIN_PANE_WIDTH = 300`、`KB_MIN_PANE_HEIGHT = 180`、`KB_SPLIT_RESIZER_SIZE = 6`，通过 `getSplitSubtreeMinWidth()`、`clampSplitRatioForNode()`、`canSplitPaneHorizontally()` 与 `canRootSplitHorizontally()` 在按钮/右键菜单/快捷键/拖拽停靠拆分前校验可用宽度（不足 `606px` 拦截并轻提示），拖动分割线触及 `300px` 平稳锁死；`sanitizeSplitNode` / `renderSplitNode` 放宽至 `[0.08, 0.92]` 避免宽屏下 `300px` 回弹，窗口整体缩小时依托 `minmax(0, pctfr)` 按权重平滑收缩。
  3. **完整收缩链与表格/代码块隔离**：补齐 `.content` / `.kb-workspace` / `.kb-split-node.is-vertical` / `.kb-editable` 及所有 Flex 块行内元素的 `min-width: 0; max-width: 100%;` 与 `overflow-wrap: anywhere; word-break: break-word;`；`.kb-table-wrap` 与 `pre` / `.kb-code-input` 各自独立 `max-width: 100%; overflow-x: auto;`，将 `.kb-table-controls` 移出 `.kb-table-wrap` 置于表格下方固定不动；全宽模式改用 `clamp(...)` 响应式内边距。
  4. **顶栏 Flex 隔离、容器查询折叠与层叠层级**：`.kb-tabs-left` 设 `flex: 1 1 auto; min-width: 0; overflow: hidden;`，`.kb-tab` 改 `flex: 0 1 auto; min-width: 72px;`，`.kb-tabbar-actions` 设 `flex: 0 0 auto; flex-shrink: 0;`；`.kb-tabbar` 提升至 `z-index: 15`（高于 `.kb-mini-toc` `12`）确保 `⋯` 菜单始终完整置于最上层；`.kb-pane` 开启 `container-type: inline-size; container-name: kbpane;`（验证 `#kb-tab-tooltip`、`#kb-node-menu`、`#kb-picker-popover`、`#kb-bubble-bar` 均挂在 `.kb-pane` 之外，不受 containment 影响），在 `@container kbpane (max-width: 379.98px)` 自动隐藏 `📖`/`☆` 并显露 `.kb-page-menu` 内对应的「阅读模式 / 收藏页面」菜单项（JS 必须使用 `querySelectorAll` 同时绑定顶栏与菜单内两处按钮）。

#### （17）知识库卡片操作工具栏遮挡卡片标题与快捷条防碰撞（问题 33）
- **现象与原因**：`.kb-card-toolbar`（卡片类型切换 / 编辑内容 / 删除）早期使用 `position: absolute; top: 8px; right: 8px;`，在账号卡、信息卡等卡片内部右上角会直接压住卡片标题行；若直接将其改为 `bottom: calc(100% + 8px); right: 0;`，又会遇到两个新问题：① 悬停鼠标从卡片向上穿过 `8px` 空隙移入工具栏时 `:hover` 丢失导致工具栏闪退；② 选中账号卡或信息卡时，左侧 `.kb-info-quickbar` 与右侧 `.kb-card-toolbar` 在窄卡片或多列网格中会横向重叠，且下方卡片 `:hover` 时因 `container-type: inline-size` 建立独立层叠上下文而可能被上方已选中卡片（`z-index: 6`）遮挡。
- **预防与修复规范**：
  1. 在 `kb-cards.js` 通过 `renderCardTopbars()` 将 `.kb-info-quickbar` 与 `.kb-card-toolbar` 统一收口进 `.kb-card-topbars`（`position: absolute; left: 0; right: 0; bottom: calc(100% + 8px); pointer-events: none; z-index: 10;`），置于卡片外上方且清空卡片顶部遮挡。
  2. `.kb-card-topbars` 采用 `flex-wrap: wrap-reverse` + `.kb-info-quickbar { margin-right: auto }` + `.kb-card-toolbar { margin-left: auto }`：宽卡时左右同排零碰撞，窄卡或多列模式下自动将 `.kb-card-toolbar` 折到 `.kb-info-quickbar` 上方一行。
  3. 未选中卡片悬停时通过 `.kb-card-toolbar::after`（`top: 100%; height: 10px`）桥接 `8px` 悬停间隙；选中态 `.kb-card-unit.is-selected .kb-card-toolbar::after` 置为 `display: none` 防止折行后遮挡 `.kb-info-quickbar` 点击区；同时 `.kb-card-unit:hover, .kb-card-unit:focus-within` 设为 `z-index: 7`（高于 `.is-selected` 的 `6`），避免跨卡上下遮挡。

#### （18）知识库多列卡片行（`cardRow`）复制后嵌套卡片 ID 碰撞导致多选串行与编辑丢字/错位（问题 34）
- **现象与原因**：
  1. **复制整行未刷新嵌套卡片 ID**：`knowledge.js` 的 `cloneBlockDeep(block)` 先前只重置了外层块 `copy.id = crypto.randomUUID()`，却未重新生成 `cardRow.columns[]` 中每张卡片的 `id`（以及卡片内部的 `webLink.id`、`navItems[].id`）。当用户先把两张账号卡拖成一行（`cardRow`），再复制整行生成第 2、3 行（共 3 行 6 张账号卡）时，三行左侧卡共享同一个 `id_A`，三行右侧卡共享同一个 `id_B`。
  2. **复制页面浅拷贝共享列引用**：`duplicateKnowledgePage()` 先前仅做浅拷贝 `{ ...b, id: crypto.randomUUID() }`，使副本页面与原页面的 `cardRow.columns` 指向同一数组与卡片对象引用。
  3. **按 `cardId` 线性扫描与全局匹配放大串行**：`selectCardInDom(cardId)` 使用 `root.querySelectorAll('.kb-card-unit[data-kb-card-id="..."]')` 且 `kb-cards.js` 按 `ctx.selectedCardId === card.id` 渲染选中态，导致选中第 1 行第 1 张卡时 3 行第 1 张卡同时高亮；`findCardLocation(cardId)` 从 `blocks[0]` 起线性查找首个匹配 `cardId`，导致编辑第 2/3 行卡片时内容被写到第 1 行卡片上，刷新或重绘后表现出“刚改完的内容消失或跳到了另一张卡”。
- **预防与修复规范**：
  1. **深度复制必刷全部嵌套实体 ID**：`cloneBlockDeep()` 对 `cardRow` 遍历 `copy.columns` 调用 `refreshClonedCardIds()`（刷新 `card.id`、`webLink.id`、`navItems[].id`），对单张 `card` 同样刷新 `webLink.id` 与 `navItems[].id`；`duplicateKnowledgePage()` 统一改用 `ensureKnowledgeBlocks(src).map(cloneBlockDeep)`，严禁对包含嵌套数组/对象的块使用浅展开 `{ ...b }`。
  2. **加载与同步入口无损幂等自愈**：新增 `dedupeKnowledgeBlocksIds(blocks)` 并在 `ensureKnowledgeBlocks(entry)`、`migrateKnowledgeEntries(list)`（覆盖冷启动读取 `localStorage` 与每次云端 `syncCloudEntries` 合并）及拖拽并列合卡后调用；检测到重复/缺失 ID 或共享对象引用（`WeakSet`）时仅断开引用并补新 UUID，**严禁清空或修改任何已有标题、账号、简介、样式及旧密码字段**，也不改写 `entry.updatedAt`，确保存量已串号页面下次打开即可无损自愈，二次遍历严格幂等。
  3. **卡片交互优先 DOM 坐标定位**：`findCardLocation(cardId, sourceEl)` 优先通过 `sourceEl.closest("[data-kb-card-row]")` + `sourceEl.closest("[data-kb-card-col]")`（或单卡 `[data-kb-block]`）精准定位目标卡片对象再回退线性查找，所有卡片输入、缩放、样式切换、配色、复制、编辑、删除与转行内链接事件均显式传入触发 DOM 节点；`selectCardInDom(cardId, targetCardEl)` 点击卡片时仅高亮当前 `targetCardEl`。

---

## 三、小记

**保存与隐私更新**  粘贴链接曾自动把完整地址发给多个预览站。改成只在用户选择名称且确认后向单一服务查询，参数及本地链接禁止外发。 旧版转换按标题长度截断且未核实保存结果，可能丢失长文。超长内容写入备注，超过 4,000 字符或落盘、上传失败时保留原小记并提示。

| 问题类型 | 现象与原因 | 解决方案与防错 |
|---|---|---|
| 卡片单击与编辑冲突 | 单击卡片直接进编辑弹窗导致无法划选复制文本 | 改为**单击可选中文本、双击卡片进入编辑**并在退出时自动保存 |
| 移动端弹窗残留其他字段 | 手机端新建小记仍显示「标题/作品名称/分类/估值/币种/掌握进度」 | 通用表单字段 CSS `display` 规则优先级曾覆盖小记隐藏规则；确保 `note-sheet-mode` 隐藏规则优先级最高，仅保留正文与标签 |
| 新建草稿意外丢失 | 新建小记输入后直接切页/关弹窗未保存 | 中断或切页时自动保存并附加不可删除的「草稿」标签 |
| 富文本与列表兼容 | 旧版纯文本小记无 `data.richText` 标记 | 通过 `data.richText` 区分富文本并做 HTML 安全过滤，旧版纯文本按换行兼容渲染；排列模式回车自动续接列表 |
| 小记转为知识库丢失富文本与网页链接形态 | `convertNoteToKnowledge()` 过去先调用 `notePlainText()` 展平为纯文本再按换行生成块，会丢弃加粗/列表与 `a.tz-web-link` 多形态数据，导致转入知识库后无法解锁「卡片简介」 | 改造 `convertNoteToKnowledge()` 对富文本小记调用 `htmlToKnowledgeBlocks(noteDisplayHtml(entry))`，`sanitizeNoteHtml()` 同步接入 `sanitizeAnchorElement()`，确保链接数据与格式化结构无损迁移并在知识库自动解锁「卡片简介」 |
| 移动端弹窗与底部 FAB | 底部悬浮新建按钮遮挡内容或弹窗按钮被挤出屏幕 | 移动端 `notes-view` 增加底部留白；弹窗使用 `note-sheet-mode` 底部抽屉与 `env(safe-area-inset-bottom)` 适配 |
| 移动端输入大段文字保存后消失 | ① 手机输入法（拼音/语音）尚在合成缓冲区未上屏时点击保存/关闭弹窗，读取 `innerHTML` 丢失未提交文本；② 保存未立即落盘且静默云端同步在弹窗打开期间触发 `render()` | 提交与退出小记弹窗前若编辑器处于聚焦态先 `blur()` 并等待 `30ms` 让 IME 落字；`form` 提交改用 `immediatePersist: true` 立即写本地；`syncCloudEntries` 静默同步期间若小记弹窗打开则跳过全局 `render()` |
| 写小记写到一半提示已保存且后半段丢失 | ① 启动异步恢复 `recoverInterruptedNoteDrafts()` 在用户已打开编辑框/输入后才执行，把正在输入的前半段草稿当成中断草稿提前保存并清空 `activeModalNoteState`（且因 `skipDomUpdate: true` 弹窗未关闭，导致用户误以为还在写同一条）；② 从非小记/总览视图点移动端 `+` 新建小记时，`form` 提交沿用 `currentView` 作为 `kind`，把后半段当成其他模块空记录保存并丢弃小记正文；③ 行内编辑器与弹窗保存/退出缺少并发锁，且静默云端同步未跳过行内输入态 | `recoverInterruptedNoteDrafts()` 仅在启动阶段执行一次且跳过当前已打开的小记弹窗或正在输入的行内编辑器；`openEntry()` 在表单记录 `dataset.entryKind`，提交时优先读取；为弹窗提交/退出与行内提交加并发锁并统一 IME `blur()` 落字；`syncCloudEntries` 静默同步同时保护 `#inline-note-form` 聚焦态 |
| 移动端小记标签输入框宽度被铺满、标签换行与默认「随笔」状态不一致 | ① `.field input { width: 100% }` 选择器优先级高于 `.note-tag-add-input`，导致「＋ 添加标签」被拉满整行；② 标签多时自动折成多行挤占编辑空间；③ 桌面内联编辑区与标签管理弹窗重绘时漏同步 `autoDefaultTag` 状态，导致「随笔」首次替换规则仅对新建弹窗生效或在增删标签后被重置 | 提升选择器优先级 `#entry-modal.note-sheet-mode #note-tags-field .note-tag-add-input` 并显式锁定紧凑宽度；移动端 `#note-tag-picker` 强制单行 `flex-wrap: nowrap`，超出项仅设 `hidden` 并镜像至上方溢出菜单 `.note-tag-overflow-menu`（确保 `selectedNoteTags()` 仍完整读到隐藏选中项）；统一在弹窗、内联编辑区与标签管理增删重绘路径透传 `dataset.autoDefaultTag`（未保存退出仍统一转为「草稿」） |
| 移动端小记抽屉角标白边、图标偏下与原生滚动条粗厚带箭头 | ① `.modal` 默认自带 `1px solid rgba(255,255,255,.6)` 边框，导致贴角绝对定位按钮外侧露出 1px 白缝；② `#entry-submit-button` 含隐藏文本节点，使用 `display: grid` 会产生匿名第一行把 `<span>` 图标挤偏至下半区；③ Chromium 原生滚动条较粗、带上下箭头且不支持平滑透明度淡出 | 抽屉态移除 `.modal` 边框（`border: 0`）；图标按钮改用 `display: block` 并将 `span` 设为 `position: absolute; inset: 0; display: grid; place-items: center;` 确保绝对居中；隐藏正文区原生滚动条（`scrollbar-width: none` + `::-webkit-scrollbar` 归零），由 `bindNoteEditorScrollThumb()` 绘制 `3px` 圆角悬浮指示条并在停止滚动 `650ms` 后 CSS 淡出 |
| 编辑 `app.js` 时全局同名 `resize` 监听器误命中多处 | `bindTodo()` 与顶层均存在结构相同的 `window.addEventListener("resize", ...)` 代码块，批量编辑时产生重复替换 | 使用 `edit_file` 后核对替换次数（如出现 `>1` 立即 `git diff` 排查），移除 `bindTodo()` 中误插入的调用；移动端小记弹窗内的 `layoutNoteTagOverflow` 仅在顶层 `resize` 监听器中按弹窗可见态触发 |
| 小记编辑弹窗正文字号与卡片不一致 | 桌面弹窗 `.note-modal-editor .note-rich-editor` 继承 `14px / 1.75`、移动端抽屉 `#modal-note-content` 固定 `16px / 1.65`，而记录后卡片 `.note-card-body` 为 `13px / 1.8`，造成输入与落库字号跳变 | 统一桌面弹窗与移动端抽屉小记正文为 `font-size: 13px; line-height: 1.8`，并将移动端初始 4 行 `min-height` 同步为 `calc(1.8em * 4)` |
| 「＋ 添加标签」输入框定宽留白、无法自适应伸缩及长标签被 24 字截断 | `.note-tag-add-input` 使用固定 `width: 112px`（移动端 `110px`）比占位文案宽导致右侧明显留白，且多处硬编码 `maxlength="24"` / `.slice(0, 24)` 截断标签文本 | 改为 `width: auto`、`field-sizing: content` 叠加隐藏镜像 `<span>` 测宽 `syncNoteTagInputWidth()`（监听 `input` 与 `compositionend` 并联动移动端 `layoutNoteTagOverflow()`）；移除所有 24 字截断限制，改由 CSS `max-width` 与单行省略（`.tag-choice` / `.note-card-tags .tag` / `.notes-filter-pill`）控制显示上限 |
| 移动端小记卡片 `···` 菜单浮动占位影响首行且自定义 SVG 书本图标右页路径异常 | ① 原卡片使用 `.note-card-body::before` 浮动占位避开绝对定位菜单，视觉上会在第一行左侧/右侧切出留白；② 初次编写底部导航 `knowledge` SVG 时右页圆弧命令参数错误（`a2.5 2.5 0 0 1 2.5 0`），导致图形闭合不对称；③ 悬浮 `＋` 的白底承托伪元素未显式设 `z-index` 层级 | ① 移动端拆分独立 `.note-card-head`（左 `HH:mm`、右 `···`）并禁用 `.note-card-body::before`；② 修正 `knowledge` 图标左右对称路径；③ 显式设定 `.mobile-bottom-nav-slot.has-note-plus::before { z-index: 0 }` 与 `.mobile-bottom-nav-item { position: relative; z-index: 1 }`，确保文案始终在承托层上方 |
| 新建小记未自动归入「今天」日期分组且条数未更新 | 保存新小记的分支仍沿用旧版 `list.prepend(nextCard)`，把裸 `<article class="note-card">` 直接插入 `.notes-list` 顶部（落在 `<section class="notes-date-group">` 之外），且不会刷新「今天 · N 条」计数或触发手风琴自动展开当天分组 | 新增小记保存后改为调用 `renderNotesListMarkup(filtered("notes"))` 重渲染整个分组列表并重新绑定卡片与日期折叠事件；若当前处于日期手风琴收起态，自动将 `activeExpandedNoteDateKey` 切到新小记所属日期 |
| 小记操作菜单打开时被「展开全文」遮挡 | `.note-menu-wrap` 继承 `z-index: 2` 创建了低层级堆叠上下文，导致其内部 `.note-card-menu`（虽设 `z-index: 40`）仍被同卡片内 `.note-card-footer`（`z-index: 3`）覆盖 | 移动端将 `.note-menu-wrap` 提升至 `z-index: 20`，菜单展开态 `.note-card.is-menu-open .note-menu-wrap` / `:has(.note-card-menu:not([hidden]))` 提升至 `z-index: 40`，确保菜单始终压在 `展开全文` 与省略号（`z-index: 2`）之上 |
| 移动端「展开全文」与正文末行垂直基线错位 | `.note-card-expand-btn` 为隐藏原生文字设置了 `font-size: 0`，导致同元素上的 `line-height: 1.6em` 解析为 `0px`，叠加负 `margin-top` 后文字和箭头偏离正文末行中线 | 折叠态 `.note-card-footer` 改用与正文行高严格相等的 `height: calc(13.5px * 1.6); margin-top: calc(13.5px * -1.6); align-items: center;`，按钮设 `height: 100%; display: inline-flex; align-items: center;` 并将 `::before`/`::after` 尺寸与偏移独立控制，实现文字与图标视觉垂直居中 |
| 短小记卡片底部多出一行空白 | `contenteditable` 保存时会残留尾部空 `<div><br></div>` / `<div></div>`（如「西安」「小记」），在卡片内占据一整行高度 | 移动端仅对**末尾**空块（`:last-child:has(>br:only-child)` / `:last-child:empty`）设 `display: none` 收起，中间显式空行保留正常行高（`1.6em`），既不破坏用户分段排版也不污染原始数据 |
| 富文本「高亮显示」按钮在无选区光标态点击无反应 | 初版 `toggleHighlight()` 在 `range.collapsed` 时直接 `return`，仅支持先选中文字包裹 `<mark>`，无法像 `B / I / U / S` 一样点击开启输入态 | 新增 `exitHighlightAtCaret()` 并扩展 `toggleHighlight()`：无选区点击时在光标处插入 `<mark>\u200B</mark>` 并置光标入内进入高亮输入态；再次点击退出高亮；`sanitizeNoteHtml()` 保存清洗时自动剥离不含可见文字或链接的空 `<mark>` |
| 批量 `edit_file` 误命中 `sanitizeNoteHtml` 多处 `removeAttribute` 及漏掉收尾括号 | ① `Target` 行过于简短，在 `sanitizeNoteHtml` 的 4 个分支里重复插入了 `MARK` 判断；② 重写 `loadNoteTagsRemote` 结尾与 `#tag-create-form` 时分别误删了 `}` 与 `input.value = "";` | 每次 `edit_file` 后核对 `replacements` 计数（异常 `>1` 时立即 `git diff` 排查）；JS 改动后始终执行 `node --check app.js` 验证语法并核对关键函数块 |
| 移动端编辑小记底部操作栏换行及「删除」按钮仍为灰色 | ① `.button.quiet`（`padding: 11px 16px`）叠加 4 个按钮 + `✓` 超出手机宽度，继承 `flex-wrap: wrap` 将 `✓` 挤到第二行；② `.button.quiet` 选择器特异性高于 `.delete-entry`，覆盖了删除按钮红色 | 移动端编辑态 `.modal-actions` 设 `flex-wrap: nowrap; gap: 6px;` 并隐藏 `.modal-action-spacer`、收紧次要按钮（`padding: 7px 9px; font-size: 11px; white-space: nowrap`），`✓` 固定 `34×34` 右对齐；提高选择器权重 `#entry-modal.note-sheet-mode:not(.is-new-note) #delete-entry` 设置暖红 `#b45448` 与淡红底 `#f7ebe8` |
| 底部导航悬浮 `＋` 接近或轻压「小记」标签 | 悬浮 `＋` 尺寸 `48×48`、`top: -18px` 下沿伸入 `60px` 底栏过多，挤压居中「小记」文案上缘 | 调整为 `46×46`、`top: -22px`、`border: 3px solid #fff`，并统一 5 个底部槽位为 `justify-content: flex-end; padding-bottom: 7px;`，留出清晰间距且基线平齐 |
| 编辑小记时光标停在开头、提交按钮符号视觉偏下 | ① `openEntry()` 仅调用 `modalEditor.focus()`，对 `contenteditable` 默认将光标放在文本开头；② 提交按钮使用 Unicode 字符 `↑`/`✓`，跨系统字体基线偏移导致图案视觉偏下 | 新增 `placeCaretAtEnd()` 递归定位最深末尾文本节点（遇 `<br>` 置于其前）并滚到底部；提交按钮改用 `span::after` 等比居中 SVG 背景图标（`17×17px`），并与新建/编辑工具栏统一字体及图标尺寸至正文 `13px` |
| 移动端点击「清理空标签」无反应，且无空标签时仍展示按钮 | `renderTagManager()` 沿用原生 `window.confirm()`，在移动端 WebView / 内嵌预览窗格中会被静默拦截返回 `false`；同时无空标签时仅置 `disabled` 未隐藏按钮 | 新增通用应用内确认弹窗 `#app-confirm-modal`（`z-index: 70`，支持取消/×/遮罩/Esc/返回键关闭，点击「确认清理」后先本地落盘并重绘、再异步云端同步）；仅当 `emptyTags.length > 0` 时渲染「清理空标签 (N)」按钮（无空标签或清理完后完全隐藏） |
| 移动端超长小记标签撑宽卡片并超出右侧页面 | `.notes-date-group-items` 为 `display: grid` 但缺少 `grid-template-columns: minmax(0, 1fr)`，且 `.note-card` / `.note-card-head` / `.note-card-tags-inline` 缺少 `min-width: 0` 与 `overflow: hidden; text-overflow: ellipsis`，导致 `white-space: pre` 长标签撑开整条网格轨道 | 为 `.notes-tag-filter-bar`、`.notes-list`、`.notes-date-group`、`.note-card`、`.note-card-head` 补齐 `min-width: 0; max-width: 100%`，网格显式设 `grid-template-columns: minmax(0, 1fr)`；`.note-card-time-mobile` 设 `flex: none`，`.note-card-tags-inline` 设 `flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis` |
| 移动端点击各页面图标/按钮/卡片时闪烁方框或绿框 | ① 全站仅 3 个选择器设置了 `-webkit-tap-highlight-color: transparent`；② `.mobile-bottom-nav-item.active .mobile-bottom-nav-icon` 较早规则残留 `background: var(--sage)`；③ `.note-card` / 知识库按钮的 `:focus-visible` 与部分图标 `:hover` 淡绿底在触控端闪留 | 在 `*{box-sizing:border-box}` 全局补充 `-webkit-tap-highlight-color: transparent`；移除底栏激活图标冗余 `var(--sage)` 背景；在 `@media(max-width:700px),(hover:none)` 下屏蔽非输入元素的 `outline` / 绿色 `box-shadow` 焦点框（保留卡片/按钮自身阴影）及图标 `:hover` 背景色（保留 `.active`、`.selected` 与折叠遮罩渐变） |
| 小记日期头展开/收缩时外框闪过黑色边框 | 展开态 `body.notes-view .notes-date-group-head` 使用 `border: 0`（将 `border-color` 重置为 `currentColor` 即深黑 `#242a27`），叠加 `transition: background .15s, border-color .15s, padding .15s`，在折叠与展开切换时边框色过渡闪黑 | 展开态改为 `border: 0 solid transparent; border-radius: 13px;`，并将 `transition` 精简为 `background .15s`；同步排查全站其余 `transition: border-color` 规则确认无同类问题 |
| 清理空标签后过一段时间空标签又自动出现（移动端与桌面端共用同一根因） | ① **主因**：`getNoteTagStats()` 与 `readNoteTags()` 均过滤了回收箱小记（`!entry.data?.trashedAt`），但 `loadNoteTagsRemote()` 在汇总 `usedTags` 时漏掉该过滤，只要回收箱里还留有带该标签的旧小记，随后触发云端 `user_settings` Realtime 推送或页面恢复拉取就会把已清理的空标签重新合并复活；② **竞态**：`saveNoteTagsRemote()` 缺少串行队列与变更序号守卫，旧 `SELECT note_tags` 晚于本地清理返回时会用旧云端列表覆写本地，且 Realtime 回调未同步刷新筛选栏 | `loadNoteTagsRemote()` 补齐 `!entry.data?.trashedAt` 过滤并改在 `await` 返回后读取最新 `entries`；新增 `noteTagsMutationSeq`、`noteTagsSaveInFlight`、`noteTagsRemoteSaveQueue` 与 `noteTagsPendingRemoteSync`（串行 `upsert`、丢弃过期 `select`、失败待重试且切号/清缓存时重置）；从回收箱恢复小记（`restoreTrashedNote`）时自动把该小记缺失的标签补回并同步；`user_settings` Realtime 回调改用 `refreshAllNoteTagPickers()` 并按需重绘筛选栏 |
| 移动端吸顶日期快速滚动时闪白、日期交接处夹带白卡片残影 | ① **过渡闪烁**：`.notes-date-group-head` 未吸顶态为 `transparent` 且 `background-color` 带 `180ms` 过渡，快速滚动时吸顶生效先于 JS `.is-stuck` 打标，白底卡片在透明窗口内穿透；② **交接白边**：分组间距放在 `<section>` 外部 `margin-top: 16px`，导致前一天最后一张白卡片圆角底边尚未完全滚出吸顶栏时，下一天日期已逼近形成「日期 → 白卡底边 → 灰间隙 → 下一日期」夹层；③ 标签栏小数像素高度（`44.71px`）在高 DPR 滚动下产生 `0.5~1px` 亚像素缝隙 | ① 日期标题常驻实色 `#f2f2eb`（无透明过渡窗口，仅过渡 `border-bottom-color`），按压态改实色 `#e8e9e0` 并加 `translateZ(0)` / `backface-visibility: hidden`；② 移除 `.notes-date-group + .notes-date-group` 外边距，改由前一组 `.notes-date-group-items { padding-bottom: 20px }` 承载留白，确保两日期交接时前组卡片已提前收于实色标题后方（`0px` 白边）；③ `syncNotesStickyOffsets()` 改用 `Math.floor` 整数像素，双吸顶栏加 `box-shadow: 0 -2px 0 #f2f2eb` 向上封边 |
| `OverlayStore` L4 确认框启用 `exitDurationMs` 后无法淡入显示 | 初次为 `overlay-store.js` 的 `syncModalDomLayers()` 添加 `.is-open` 进场类切换时，仅覆盖了 `l3Modals` 循环而遗漏了 `l4Modals` 循环，导致 `#note-action-modal.is-note-delete-card` 停留在初始 `opacity: 0` | 在 `l4Modals.forEach(...)` 中补齐相同的 `clearClosingState` + `wasHidden` 重排 + `m.el.classList.add("is-open")` 逻辑；修改共享浮层调度后务必同时验证 L3 与 L4 两个分支 |
| 小记回收箱切换多选时顶部标题文字轻微重影 | `.note-trash-title-swap` 与 `.note-trash-actions-swap` 在同一网格单元内对进出场元素使用完全相同的 `220ms` `opacity` 过渡，过渡中段新旧文字同时半透明叠加 | 调整为交错过渡：旧文字 `100ms ease-in` 先快速淡出，新文字延迟 `40ms` 后 `180ms ease-out` 淡入，消除中段重影 |
| 新建/编辑小记保存、删除或切换弹窗后页面残留毛玻璃遮罩 `#overlay-backdrop` | `saveNoteRecord`、`deleteEntryById`（移入回收箱与彻底删除两处）、`openNoteActionModal` 与 `#note-history-button` 直接将 `#entry-modal` 置为 `hidden = true`，绕过了 `OverlayStore.popModal("entry-modal")`，导致 `entry-modal` 滞留在 `modalStack` 中，全局共享 `#overlay-backdrop`（`blur(3px)`）无法隐藏 | 新增 `dismissEntryModal(reason)` 统一调用 `OverlayStore.popModal("entry-modal", reason, { skipOnClose: true })`（仅在未入栈且不处于 `.is-closing` 退场态时兜底 `hidden = true`），全部 5 处关闭入口改走该方法，严禁直接写 `.hidden = true` 绕过返回栈 |
| 移动端 `#entry-submit-button` 箭头图标偏下 & 抽屉缺少退场滑出动效 | ① `#entry-submit-button span` 含文本节点 `↗` 且设 `display: grid; place-items: center`，匿名文本网格项占去首行把 `::after` 图标推偏至下半区；② 旧 `#entry-modal.note-sheet-mode` 仅用 `note-sheet-in`（`35px` 无退场）且 `focus()` 未加 `preventScroll` 易在软键盘弹起时抖动 | ① 改 `span` 为 `display: block; color: transparent; pointer-events: none`，`span::after` 改用 `position: absolute; inset: 0; margin: auto` 绝对居中（新建箭头与编辑对勾均生效）；② 接入 `OverlayStore` 的 `is-sheet-backdrop`、`exitDurationMs: 220` 与 `translate3d(0,100%,0)` ↔ `translate3d(0,0,0)` 滑入滑出过渡，并在 `placeCaretAtEnd` 中使用 `el.focus({ preventScroll: true })` |
| 移动端小记隐藏标签栏/隐藏时间标记时吸顶错位、残留前导 `·` 及保存局部更新双层嵌套 | ① 新增 `.notes-tag-bar-collapse` 包裹 `.notes-tag-filter-bar` 后，内层 `overflow: hidden` 会使原内层 `position: sticky` 失效，且 `syncNotesStickyOffsets()` / `ResizeObserver` 仍测内层高度、内层缺少 `min-width: 0` 会影响横向滚动；② 隐藏 `.note-card-time-mobile` 时，内联标签里硬编码的前导 ` · ` 会残留在卡片左上角；③ 给 `.note-card` 外包 `.note-card-wrap` 承接删除折叠动画后，`saveNoteRecord` 原先按 `[data-note-card]` `replaceWith()` 会导致包裹层双层嵌套 | ① 将 `position: sticky` 与 `ResizeObserver` / `syncNotesStickyOffsets()` 均上移至外层 `#notes-tag-bar-collapse`，`.todo-tag-bar-collapse-inner` 补齐 `min-width: 0`；② 将前导 ` · ` 独立包入 `<span class="note-card-meta-sep">`，随 `body.note-hide-time` 与时间一并隐藏；③ `saveNoteRecord` 改为按 `[data-note-wrap=...]` 替换并绑定内层 `[data-note-card]` |
| 小记转为待办漏识别 `[data-todo="1"]` 清单勾选项且未按行拆子待办 | 原 `parseNoteListForTodo()` 仅识别纯 `<ol>`/`<ul>` 列表，多行纯文本与小记内置待办清单 `[data-todo="1"]` 均回落为单条普通待办（且可能带入 `☐`/`☑` 前缀） | 重构为 `parseNoteForTodo()` 按文档顺序解析纯文本行、`<ol>/<ul>` 与 `[data-todo="1"]`（取 `[data-todo-text="1"]` 纯文本并保留 `completed`），统一按首行作总待办标题、逐行拆分子待办 |
| 移动端小记编辑抽屉右侧无留白（图标与文字贴边）且新建/编辑字号与滚动位置体验不一致 | ① **右侧贴边根因**：`#entry-modal.note-sheet-mode .modal` 为 `overflow: visible` 且 `#entry-form` / `.form-grid` 缺 `min-width: 0; max-width: 100%`；编辑态 `.modal-actions` 强制 `flex-wrap: nowrap` 并排放置 4 个固定 `padding: 7px 9px` 按钮 + `✓`（`350px+`），在 `360px–390px` 手机视口下撑宽 `#entry-form` 冲破右侧 `18px` 内边距，导致正文、标签、工具栏与底栏全部右移贴边；同时 `#modal-note-content` 原先多加了 `padding-right: 8px` 造成左右不对称；② **重新打开未停在末尾**：`placeCaretAtEnd()` 仅在 `openEntry()` 同步执行一次 `scrollTop = scrollHeight`，此时弹窗刚解除 `hidden`、标签栏溢出计算与 `280ms` 滑入动画尚未完成，且 Android 软键盘（`WindowInsetsAnimationCompat`）动态压缩视口时不会重滚至末尾，导致长小记仍停留在第一行 | ① `.modal` 补齐 `width: 100%; min-width: 0; max-width: 100%; overflow: hidden;`，`#entry-form`、`.form-grid`、`#modal-note-content`（`padding: 0`）、`#note-tags-field`、`#modal-note-toolbar` 统一锁宽 `100%`；编辑态 `.modal-actions` 改用响应式 `gap: clamp(4px,1.4vw,6px)`、`padding: 7px clamp(5px,1.8vw,8px)`、`font-size: clamp(10.5px,2.85vw,11px)` 及内部 `overflow-x: auto` 兜底，确保 `360px` / `390px` 双态左右严格各留 `18px`（悬浮滚动条 `right: -10px` 仍处于右侧 `18px` 留白槽内不被裁切）；② 移动端小记输入框与卡片正文统一为 `400 14px / 1.8 "Noto Sans SC",sans-serif`（`#434b43`，`b/strong` `700 #1f2521`），同步调整卡片折叠态 `max-height: calc(1.8em * 6)` 与 `.note-card-footer` 负偏移 `14px * -1.8` 及 `app.js` 兜底行高 `25.2`；③ 新增 `keepNoteEditorScrolledToEnd()` 在 `rAF`、双 `rAF`、`80/220/360/560ms` 及 `resize`/`visualViewport.resize` 窗口内自动锚定 `scrollTop = scrollHeight`，并在用户 `touchstart`/`wheel`/`pointerdown` 时立即取消 |
| 移动端新建/编辑小记输入抽屉随软键盘弹出时明显卡顿掉帧（「一卡一卡的」），而系统键盘本身流畅滑出 | ① **原生 `WebView` 逐帧重排瓶颈**：旧版 `MainActivity.kt` 在 `WindowInsetsAnimationCompat.Callback.onProgress` 每一帧调用 `rootContainer.setPadding(..., maxOf(systemBars.bottom, ime.bottom))`，迫使 Android UI 线程与 Chromium 跨进程每帧缩放整个 `WebView`（重算 `100dvh`、全页布局、重绘并模糊背景底栏），比 SurfaceFlinger 键盘动画慢 2–4 帧；② **网页端 `window.resize` 布局抖动风暴**：键盘每变高 1px 即触发 4 处 `window.resize` 监听——顶层同步调用 `layoutNoteTagOverflow()` 拆装标签 DOM 引发连续强制回流、顶层与 `bindTodo()` 残留的重复监听器各跑一遍全量 `[data-note-card]` `updateNoteCardCollapse()`（读写交替引发上百次同步回流）、`setupNotesStickyTracking()` 重测顶栏/哨兵位置；③ **双曲线动画互搏**：`#entry-modal.note-sheet-mode .modal` 在点击 `+` 瞬间自跑 `280ms` CSS 过渡，随后与系统键盘插值曲线叠加碰撞；④ **背景重绘与保存主线程阻塞**：纯白 `.mobile-bottom-nav` 残留 `backdrop-filter: blur(14px)`，且 `saveNoteRecord()` 退场首帧同步逐卡未批处理重算折叠 | ① `MainActivity.kt` 新增 `TianziAndroid.enableNativeImeBridge()` 握手，握手后 `rootContainer` 恒定仅留 `systemBars` 内边距，严禁在 `onProgress` 缩放 `WebView`；② `overlay-store.js` 新增 `onExit(el, finalize)` 自定义退场钩子，`app.js` 新增 `mobileImeState` 驱动 `#entry-modal.note-sheet-mode` 与 `#todo-modal.todo-sheet-mode` 纯 GPU `translate3d`（配 `onStart` 一次性 `--tz-ime-max-inset` 限高与 `box-shadow: 0 64px 0 0` 实色底裙），手机浏览器走 `window.visualViewport`；③ 删除 `bindTodo()` 重复 `resize` 监听，全部高度无关 `resize` 回调增加 `window.innerWidth` 守卫，抽取 `updateNoteCardsCollapseBatch()` / `bindNoteCardsList()` 合并读写批处理，移除 `.mobile-bottom-nav` 冗余模糊并通过 `body.mobile-sheet-open` 冻结背景 |
| 移动端小记抽屉与原生软键盘虽不卡顿但仍「晚起步、提速更快追赶」 | ① **位移公式自带 `1.74×` 超速追赶**：初版原生桥接进场公式 `y = (1 - openRatio) * sheetHeight - cssPx` 把抽屉藏在键盘后方，总位移达 `sheetHeight + imeHeight`（约为键盘位移的 `1.74×`），导致前半段抽屉几乎不可见、后半段以近两倍速度冲出；② **系统导航栏起步死区**：`MainActivity.kt` 初版先计算 `(ime.bottom - systemBars.bottom).coerceAtLeast(0)`，键盘跨越手势条/三键栏（`24–48dp`）前持续输出 `0`，造成起步滞后；③ **Chromium 跨线程管道固有 `~20ms` 延迟与 120Hz `evaluateJavascript` 排队**：无前瞻补偿且未合并在途帧；④ **冷启动 IME 兜底过短**：`150ms` 兜底可能在部分输入法唤醒前误触发 CSS 滑入 | ① **改为严格 `1:1` 刚性贴合公式（`1.0×` 同速）**：进退场统一使用 `y = sysBottomCss - predImeCss`，使抽屉底边在每一帧与键盘顶边保持零相对速度，仅在开头 `18%` 柔和渐显与末尾 `25%` 渐隐；② **消除导航栏起步死区**：`MainActivity.kt` 改为直接下发完整 `imeBottom` 与 `sysBottom`，从 `imeBottom = 1px` 即同步移动（前端兼容旧版 3 参数回调）；③ **单调阻尼速度前瞻 + 120Hz 帧合并**：在 `MainActivity.kt` `onProgress` 基于实测帧间速度计算 `22ms × 0.78` 阻尼前瞻位移（受 `targetCap` 与单调性约束绝不超调回弹），并加入 `progressJsInFlight` + `queuedProgressScript` 合并挤压帧；④ 将冷启动硬件键盘兜底放宽至 `320ms`，同步更新至 `?v=ime-smooth-2` 并重新编译 APK |
| 小记转待办机械拆普通多行段落、漏同步标记及空知识库无法命中中文相关推荐 | ① `parseNoteForTodo()` 原先只要 `lines.length > 1` 即强行拆出子待办，普通多行叙述被误拆碎；② `convertNoteToKnowledge()` 遗漏 `recordEntryMutation()` 与 `markPendingSync()`，并发云同步或离线时缺少待上传守卫；③ 初版目标知识库相关推荐仅提取拉丁词元与整串包含，空知识库（0 篇文档）仅凭中文简介与小记正文重合（如「首页」「设计方案」）无法触发推荐 | ① `parseNoteForTodo()` 改为显式清单/列表自动拆子待办，普通多行默认保留全文进备注并由转化弹窗提供可选「按行拆分子待办」开关，同时补充自定义标签继承、纯本地正则日期建议与防重复提醒；② `convertNoteToKnowledge()` 补齐 `recordEntryMutation` 与 `markPendingSync`（选中目标库时同步更新父库 `updatedAt` 并标记待同步）；③ `getNoteToKbTargetGroups()` 增加去停用词的中文双字（bigram）重合评分，确保 0 文档新建知识库同样能命中相关推荐 |

---

## 四、其他模块（待办 / 小说创作 / 移动端导航）

**保存与隐私更新**  回归时模拟 1,001 条、低于客户端页长的返回上限、中途失败和连续两页编辑。同步状态覆盖所有模块，未成功落盘的内容应立刻导出。

- **其他模块**：
  - 移动端仅靠 CSS `overscroll-behavior: none` 在 iOS Safari / 部分移动端浏览器仍会触发根视口橡皮筋回弹；需在 `≤700px` 锁定 `html, body { height: 100%; overflow: hidden }` 改由 `.main-area`（`100dvh`）承载滚动，并在 `document` 上通过 `{ passive: false }` 的 `touchmove` 边界拦截阻止越界拖拽。
- **待办（`todos`）**：
  - 清单、视图与标签持久化：收集箱使用固定 ID `inbox` 而不新建清单记录，避免与云端列表重复；`todoListScope`（`tianzi.todo-list-scope.v1`）、`todoView`（`tianzi.todo-view.v1`）与 `todoTagFilterId`（`tianzi.todo-tag-filter.v1`）均持久化至 `localStorage`，其中清单与自定义标签会在云端同步完成后二次校验归属与有效性（`syncStoredTodoListScopeAfterLoad`），避免离线缓存或云端延迟加载时被提前重置；行内双击/双点编辑待办文字（`.todo-inline-edit-input` / `.todo-inline-edit-textarea`）时临时取消卡片 `draggable` 并纳入静默同步重绘守卫，防止后台拉取打断输入。移动端顶部栏/标签栏通过 `min-width: 0` 与 `flex-wrap` 防止窄屏横向溢出。
  - **移动端双点待办行内编辑保持底部 `＋` 按钮固定不闪烁 & 防止视口偏移**：① 若在行内编辑态隐藏 `#mobile-note-add`，连续双击多个待办切换时会因失焦恢复与再聚焦隐藏产生明显闪烁，因此应保持 `#mobile-note-add` 固定在底部不切换显隐；② 移动端 `<input>` / `<textarea>` 字号保持 `16px` 防止 iOS Safari 自动放大，配合捕获阶段外部 `pointerdown` 触发 `editor.blur()` 与结束后 `window.scrollTo(0, 0)` 复位。
  - **新建任务弹窗打开后任务名称框未自动聚焦**：`openTodoDialog()` 表单首个 `<input>` 为 `<input type="hidden" name="listId">`，旧代码 `fields.querySelector("input")?.focus()` 在异步 `setTimeout` 中命中隐藏输入框导致无聚焦且移动端无法同步唤起软键盘。防错：必须精确选择 `input[name="title"]`（或 `input:not([type="hidden"])`）并在 `showModal("todo-modal")` 后同一用户手势同步调用 `focus({ preventScroll: true })`（可附带短延迟兜底检查）。
  - **工具栏二级下拉菜单被容器裁切 & 移动端精简表单编辑覆盖既有字段**：① `.todo-workspace` 早期设置了 `overflow: hidden`，当任务列表为空或较短时会导致绝对定位的 `#todo-view-menu` 下拉菜单被裁切；改为 `overflow: visible` 并由 `.todo-sidebar` / `.todo-main` 各自承接圆角。② 移动端精简任务抽屉隐藏了 `status`、`dueEnd` 与 `remindAt` 输入框，提交保存时必须使用 `values.has(...)` 判断字段是否存在，未渲染的字段继承 `old?.data` 原值（若移动后 `dueStart` 晚于隐藏的 `dueEnd` 则清空 `dueEnd`），防止移动端编辑已有任务时丢失进行中状态、结束时间或提醒时间。
  - **任务弹窗「任务」输入框按 `Enter` 连续创建两条重复任务**：移动端任务抽屉隐藏了表单内置 `.modal-actions` 并将保存按钮放到 `<header>`（`<button type="submit" form="todo-form">`），在 `#todo-form-fields` 的 `keydown` 中监听 `Enter` 调用 `requestSubmit()` 时，由于 `saveTodoEntry()` 本地路径同步 resolve 仅间隔 1 个微任务即把 `todoForm.dataset.submitting` 重置为 `"false"`，且新建态 `todoDialogId` 仍为空，导致同一弹窗会话中再次触发的提交流程绕过锁并生成新 UUID 创建重复任务。防错：增加 `todoDialogSubmitted` 会话级防重标志（仅在 `openTodoDialog()` 重置，校验通过并进入保存时置 `true`，`catch` 失败才恢复为 `false`）；`submit` 处理器前置校验 `#todo-modal` 未隐藏且 `!todoDialogSubmitted`；`keydown` `Enter` 同时校验 `!event.isComposing && !event.repeat` 并 `preventDefault()` + `stopPropagation()`。
  - **快速创建出现 1、3、9 倍重复**：重复渲染时给表单重复绑定提交事件会造成一次操作累计触发多次。快速创建改为只绑定一次的文档级委托处理，并用提交锁和按钮禁用挡住连点；同一次提交先生成并复用一个任务 ID。后续若调整渲染或事件绑定，不要把该监听器重新注册到每次渲染路径中。
  - **完成勾选或保存小记约有一秒卡顿**：高频操作若触发全量任务列表/卡片重绘，并同步序列化全部记录或等待网络，会让界面迟迟不反馈。当前任务完成只补丁更新对应卡片、筛选结果和计数；小记保存只替换或插入对应卡片。两者安排本机写入到下一帧/短队列，并在后台发起云端保存；`pagehide` 会冲刷延迟的本地写入。继续优化时须保留本机优先和待同步标记，不能因异步化而丢失离线修改。
  - **刚记录的待办短暂消失又重新出现**：① **原因**：`syncCloudEntries()` 在发起 `entries` 全量 `select` 期间，用户新建待办并触发 `saveRemote()`；当 `upsert` 早于在途的 `select`（由页面恢复 `handleAppResume`、初始化或前一次 Realtime 触发）完成并立即 `clearPendingSync(id)` 后，旧快照 `select` 返回结果不含该新待办且已无 `pendingSync` 标记，导致 `syncCloudEntries` 误将该新待办从 `entries` 中抹除并重绘；随后该 `upsert` 引发的 Supabase Realtime `INSERT` 推送再次拉取云端数据，使待办又重新出现。② **修复与防错**：引入单调递增的本地变更序号 `entryMutationSeq`（在 `markPendingSync`、`markPendingDelete` 及 `saveRemote` 上传成功清除标记前均递增记录）并在 `syncCloudEntries` 查询发起前捕获 `querySeq`——凡 `(entryMutationSeq.get(id) || 0) > querySeq` 的非待删本地记录，即使已清除 `pendingSync` 也不得被早先发起的 `select` 结果抹掉；同时在 `saveTodoEntry` / `convertNoteToTodo` 插入 `entries` 前即刻打上 `recordEntryMutation` 与 `markPendingSync` 标记，记录 `inFlightSaveRemotes` 防止 `mergePendingLocalEntries` 重复并发上传，在 Realtime 回调撞上 `cloudSyncPromise` 时标记 `realtimeEntriesDirty` 于当前同步结束后补跑一次拉取，并在静默同步重绘守卫中加入 `#todo-modal` 打开态与 `#todo-quick-form` 聚焦态。
  - **重构底部弹窗在「`＋ 添加子任务`」输入框按 `Enter` 误触发表单提交（含空标题报错）**：① **症状与原因**：移动端重构将子任务改为 `<form id="todo-form">` 内的 `<input type="text" data-todo-draft-subtask-new>`，按 `Enter` 时若受输入法合成/重复按键或浏览器隐式表单提交影响，冒泡 `keydown` 未能完全拦截，叠加提交处理器自带“回收未回车草稿子任务”逻辑，表现为子任务被加入但弹窗同时被提交关闭（或空标题弹出 `请输入要完成的事项`）。② **修复与防错**：在 `#todo-form-fields` 上改用**捕获阶段**（`useCapture = true`）监听 `keydown` 与 `keypress`（同时兼容 `event.key === "Enter"` 与 `keyCode === 13`）拦截子任务与标签输入框回车；并在 `todoForm` 的 `submit` 回调中拦截 `!event.submitter && document.activeElement?.matches("[data-todo-draft-subtask-new], [data-todo-draft-subtask-input], [data-todo-draft-tag-input]")` 的隐式提交。
  - **重构底部弹窗在多枚标签/日期/优先级胶囊下横向溢出撑宽视口**：① **症状与原因**：`#todo-modal.todo-sheet-mode` 继承 `.modal-backdrop { display: grid }`，未显式设置 `grid-template-columns: minmax(0, 1fr)`，且 `.todo-dialog` / `#todo-form` / `#todo-form-fields` / `.todo-sheet-body` 缺少 `min-width: 0`，导致内部 `flex-wrap: nowrap; overflow-x: auto` 的胶囊行把 Grid 轨道撑宽超过 `390px`，左侧裁切且右下角 `↑` 提交按钮被顶出屏幕。② **修复与防错**：在 `#todo-modal.todo-sheet-mode` 上锁定 `grid-template-columns: minmax(0, 1fr)`，对全链路父容器补齐 `min-width: 0; max-width: 100%` 与弹窗 `overflow-x: hidden`，让溢出严格收敛在 `.todo-sheet-chips` 内部横向滚动。
  - **已完成态子待办删除线渲染缺失 & 卡片底部弥散阴影被裁切**：① **症状与原因**：① 在 `1x` 低 DPI 屏下，`.todo-subtask` 的 `line-height: 1.4`（`18.9px` 小数行高）叠加过浅 `text-decoration-color: #b8bdb6` 与 flex `<button>` 上的 `text-decoration`，导致部分子待办首行 `line-through` 几乎不可见（包括规则 4 下直接完成总待办后视觉置灰但底层 `completed: false` 的子待办）；② `.todo-task-wrap` 常态设置 `overflow: hidden` 裁切了卡片底部 `box-shadow`。② **修复与防错**：将子待办行高规整为整数 `20px`，把 `text-decoration: line-through; text-decoration-thickness: 1.25px; text-decoration-color: #9ca39b; text-decoration-skip-ink: none` 直接下沉到 `.todo-subtask > span`；`.todo-task-wrap` 改为常态 `overflow: visible`，仅在 `.is-collapsing` 折叠动画期间开启 `overflow: hidden`。
  - **存量「清单」迁移后若用户删除迁移生成的标签可能复活**：`migrateTodoEntries()` 必须同时在旧 `list` 记录写入 `data.migratedAt` / `data.migratedToTagId` 并在已迁移 `task` 上写入 `data.listMigratedAt`；后续重载或云端合并时跳过已带标记的记录，确保迁移严格幂等且不会复活用户已删除的标签。
  - **存量账号含旧版待办清单时打开页面白屏、仅显示顶部栏（`app.js` 顶层 TDZ）**：① **症状与原因**：`183634e` 在 [`app.js`](../app.js) 顶层提前调用 `const _initTodoMig = migrateTodoEntries(entries);`，而函数内部处理未迁移旧清单时访问了 `TODO_INBOX_ID`，此时 `const TODO_INBOX_ID = "inbox"` 尚未初始化，直接抛出 `ReferenceError: Cannot access 'TODO_INBOX_ID' before initialization`，中断整个 ES 模块执行（`render()`、底部导航与云同步均未运行），仅留下 `index.html` 的静态顶部栏；空白/新设备本地无旧 `list` 记录故不易复现。② **修复与防错**：将 `TODO_INBOX_ID` 及 `TODO_VALID_VIEWS` / `TODO_VALID_STATUS_FILTERS` / `TODO_VALID_SORTS` / `TODO_VALID_MODES` 统一上移至 `migrateTodoEntries(entries)` 调用之前，并将 `index.html` 的 `app.js` 查询参数递增至 `?v=todo-redesign-4`；凡调整顶层启动迁移逻辑，必须核查其全部依赖声明顺序并用含旧版未迁移数据的快照做验证。
  - **`overlay-store.js` 查询参数不一致导致双单例**：① **症状与原因**：[`app.js`](../app.js) 引入 `./overlay-store.js?v=todo-redesign-1`，而 [`kb-cards.js`](../kb-cards.js)、[`knowledge.js`](../knowledge.js)、[`link-rich.js`](../link-rich.js) 仍引入 `?v=confirm-motion-1`，浏览器按完整 URL 区分 ES 模块缓存，导致加载出两份独立的 `OverlayStore` 状态单例。② **修复与防错**：统一所有模块对 `overlay-store.js` 的引用为 `?v=todo-redesign-1`，并同步将 `app.js` / `kb-cards.js` / `knowledge.js` 中对 `knowledge.js`、`kb-cards.js`、`link-rich.js` 的导入参数递增至 `?v=todo-redesign-1`，确保全站共享同一 `OverlayStore` 单例。
  - **切页到待办时顶栏文字渐现闪烁、长子待办带动整张编辑弹窗滚动及已完成子待办满 5 条未立即隐藏/计数不同步**：① **症状与原因**：(a) `body.todos-view .breadcrumb b`、`.mobile-sync-pill` 与 `#mobile-todo-tag-title-btn` 带有 `transition` / `todo-pop-in` 动画，切页时出现明显渐现；(b) `#todo-modal.todo-sheet-mode .todo-dialog` 整体 `overflow-y: auto`，子待办过多时将标题、备注、标签与工具栏一并滚出视口，且 Windows 预览原生滚动条显示上下箭头按钮（易被误认为旧版排序按钮）；(c) 初期按总条数 `≥ 6` 而非已完成条数 `≥ 5` 判断折叠，`handleTodoSubtaskToggle()` 仅就地切换单个按钮 `.is-complete` 未重渲染卡片子任务区，且编辑态 `keepVisibleSubtaskIds` 把刚勾选的项强行留在原地，导致已完成满 5 项不立即隐藏、取消勾选后计数不同步。② **修复与防错**：(a) 移除待办顶栏标题/同步点/标签标题的渐现 `transition` 与 `animation`；(b) 改为纵向 Flex 布局（外层 `overflow: hidden`），仅 `.todo-sheet-subtasks-list` 开启 `overflow-y: auto; overscroll-behavior: contain` 配 `4px` 细滚动条并隐藏 `::-webkit-scrollbar-button`；(c) 阈值统一为 `TODO_HIDE_COMPLETED_SUBTASKS_THRESHOLD = 5`（按已完成条数 `≥ 5` 判定），卡片勾选/取消后立即调用 `refreshTodoListRegion()` 并自动清理 `< 5` 的展开记录，编辑态移除 `keepVisibleSubtaskIds` 实现「隐藏态勾选即消失」、实时更新 `已完成 X/Y` 并保持 `scrollTop` 不跳回顶部。
- **小说创作（`novels`）**：
  - **桌面多栏意外上下堆叠**：曾因 501–700px 强制桌面网格规则与断点冲突、拖动分隔线向 `localStorage` 写入非法网格比例值导致 `grid-template-columns` 失效、以及旧版 `styles.css` 缓存未刷新，出现三栏/五栏垂直堆叠。防错：内嵌浏览器与外部浏览器共用同一套视口断点（窄屏切换面板、宽屏同排且空间不足时横向滚动）；读取/保存分隔线宽度比例时校验合法性并兼容旧格式；修改 CSS 后递增 `?v=...` 版本参数。
  - **兼容旧数据与响应式布局**：兼容历史无 `entityType` 的旧章节数据，按旧作品名归入书架；无栏目标记的旧素材默认归入「灵感」；窄屏写作台使用章节目录、章节正文、项目正文、项目目录、项目栏目五个面板切换。修改小说响应式样式时对照当前 CSS 规则，避免沿用早期三栏/上下堆叠描述。
- **安卓外壳构建（`android-app/`）**：
  - **包名校验与 Gradle 代理认证弹窗**：Android 包名每一段必须以字母开头，不可直接使用纯数字域名段（需用 `xyz.a2633310.tianzi` 而非 `xyz.2633310.tianzi`）；Android Studio 默认 `Auto-detect proxy settings` 会抓取 Windows 本地代理并弹出 `127.0.0.1` 认证框阻断 Gradle Sync，应将 `HTTP Proxy` 设为 `No proxy`（不影响系统 VPN）或填写本地代理软件实际端口与凭据。
  - **软键盘弹起/收起时贴底面板跳变、逐帧缩放 `WebView` 卡顿或相对键盘迟滞超速**：① 初版 `MainActivity.kt` 仅在 `OnApplyWindowInsetsListener` 一次性切换 `paddingBottom` 导致跳变；② 在 `WindowInsetsAnimationCompat.Callback.onProgress` 逐帧调用 `rootContainer.setPadding` 缩放 `WebView` 会触发全页重排与 `window.resize` 风暴；③ 若下发裁去 `systemBars.bottom` 后的 `overlapPx` 或使用 `(1 - p) * sheetHeight - ime` 位移，会造成导航栏起步死区与 `1.74×` 超速追赶。**终极防错红线**：**严禁在 `onProgress` 中缩放 `WebView`**；握手 `TianziAndroid.enableNativeImeBridge()` 后 `rootContainer` 恒定仅留 `systemBars` 内边距，由 `MainActivity.kt` 下发完整 `imeBottom` + `sysBottom`，结合单调阻尼速度前瞻（`22ms × 0.78`）与在途帧合并（`progressJsInFlight`）抵消跨线程延迟，前端严格以 `1:1` 刚性公式 `y = sysBottomCss - predImeCss` 同步驱动 GPU `translate3d`（并在 `onEnd` 才更新非抽屉视图 `--tz-ime-settled`）；改动原生代码后需重新 Build APK 覆盖安装。
- **移动端全局侧栏与滚动锁定 / 隔一段时间回访后左侧「我的空间」目录一直滞留**：
  - **现象与原因**：① 知识库单库聚焦模式（`body.kb-focus-mode`）通过 `#app-edge-hotzone` `mouseenter` 触发 `kb-space-overlay-open`，但既未对移动/触控端禁用（左边缘误触或切屏恢复会触发 `mouseenter` 且手机无 `mouseleave`），又仅依赖 `#sidebar` 的 `mouseleave` 关闭（鼠标未进入侧栏或窗口失焦/切后台后 `kb-space-overlay-open` 永久滞留）；② `document` 冒泡阶段 `click` 监听仅检查 `.sidebar.open` 而未检查 `kb-space-overlay-open`，且子模块（知识库、待办、链接浮层等）大量使用 `stopPropagation()` 拦截了冒泡点击导致点击其余空白处无法退出目录。
  - **预防与修复**：将关闭逻辑收口至 `closeMobileSidebar()`（同时清理 `.sidebar.open`、`body.sidebar-open`、`body.kb-space-overlay-open` 与 `spaceOverlayTimer`）；在 CSS（`@media(max-width:700px),(hover:none)`）与 JS 共同禁用触控/移动端边缘热区；在 `pagehide`、`visibilitychange`（`hidden` 与 `visible`）、`pageshow` 与 `window.blur` 时清理滞留态；采用**捕获阶段** `click` 监听配合触屏短点击 `pointerdown`/`pointerup` 兜底，确保点击侧栏外任意位置（不受 `stopPropagation()` 影响）均能立即自动退出左侧「我的空间」目录。
  - 打开侧栏时为 `body` 添加 `sidebar-open`（`overflow: hidden; overscroll-behavior: none`），避免背景穿透滚动；关闭设置或切换“本地空间”时保持移动端目录状态稳定。
- **移动端底部导航与左侧拖入自定义组件**：
  - 长按拖动 `.primary-nav .nav-item` 时，若 `.nav-item.is-dragging` 未设置 `pointer-events: none`，`document.elementFromPoint(x, y)` 会被自身遮挡而无法命中 `#mobile-custom-drop-banner` / `#mobile-custom-slot-dropzone` / 底部 `custom` 槽位；为 `.nav-item.is-dragging` 设置 `pointer-events: none` 并在拖入自定义目标后用 `orderBeforeDrag` 还原左侧导航顺序，避免误改原工作空间排序。
  - 移动端小记页在 `showNotePlus` 开启时隐藏原 `#mobile-note-add`，其他页将其上移至右下角 `bottom: calc(78px + env(safe-area-inset-bottom))`，避免与底部栏及悬浮 `＋` 重叠；`.toast` 同步上移至 `calc(88px + env(safe-area-inset-bottom))`；左侧抽屉改为 `height: 100dvh; overflow-y: auto; overscroll-behavior: contain` 独立滚动。
- **移动端系统返回手势/返回键直接退出**：
  - **原因**：单页应用（SPA）默认不写入浏览器历史栈，且安卓外壳 `MainActivity` 仅判断 `webView.canGoBack()`，导致在子页面按返回键时直接退出。
  - **防错**：`app.js` 提供统一的 `window.__tianziHandleBack` 层级返回逻辑（依次收起侧栏/搜索/弹层/弹窗 → 知识库「正文 → 目录 → 知识库首页 → 总览」→ 小说写作台返回书架 → 其他模块返回总览），并在非安卓外壳环境下配合 `popstate` + `tianziGuard` 历史守卫；`MainActivity.kt` 使用 `OnBackPressedCallback` 优先调用 `window.__tianziHandleBack()`，仅在返回 `false` 时退出应用；同时在 `AndroidManifest.xml` 显式设置 `android:enableOnBackInvokedCallback="false"`，避免 `targetSdk = 37` 默认开启预测性返回手势（Predictive Back）导致边缘侧滑直接退出。
- **移动端重构抽屉：叠层遮罩遮不住抽屉、「小记」居中锁定与窄宽文案截断**：
  - **现象与根因**：① 全局共享遮罩 `#overlay-backdrop` 位于 `--z-l3-backdrop: 290`，低于展开态左侧抽屉 `#sidebar.open`（`--z-l3-modal: 300`），若 `#custom-slot-sheet-modal` 仅依赖共享遮罩则无法压暗抽屉；② 拖拽重排或历史 `localStorage` 配置若未强约束，`notes`（「小记」）可能偏离底部第 3 位；③ 抽屉宽度收窄至 `<50vw` 时，第 5 行绑定 4 字模块（`财产管理 ▾`）及长副标题易出现省略号截断，且旧 `.mobile-bnav-order-icon svg`（`15px`）会覆盖新尺寸。
  - **防错与修复**：① `#custom-slot-sheet-modal` 挂载于 `#overlay-modal-root`（DOM 序位于 `.app-shell` 之后）且严格使用 `var(--z-l3-modal)`，传 `backdrop: false` 并由自身 `.modal-backdrop` 绘制淡入淡出 `rgba(0,0,0,0.35)` 遮罩，既无 `z-index` 魔数又能完整压暗抽屉且点击遮罩仅弹栈关闭 Bottom Sheet；② `normalizeMobileNavConfig()` 强制将 `notes` 锁定在 `order[2]`，拖拽让位逻辑采用固定可移动槽位 `[0, 1, 3, 4]`，`notes` 行渲染锁定图标且不绑定拖拽手柄；③ 抽屉最终定宽为 `min(62vw, 272px)`（`390px` 视口实测 `241.8px`），行文案使用 `自定义`、底部副标题精简为 `本机保存 · 云同步`，同步更新 `.mobile-bnav-order-icon svg` 尺寸至 `18px`，各选项与 4 字胶囊均完整呈现无截断。
- **移动端底部导航升级 `v2` 挖孔中心 `+` 后的防错要点（隐藏重复入口、默认启动页与底栏联动、挖孔裁切对齐）**：① **症状与根因**：(a) 从 `v1`（`showNotePlus` 悬浮在小记上方）升级为独立中心 `+` 槽位（`v2`）后，若仍沿用 `v1` 键名或仅在 `notes-view` 隐藏 `.mobile-note-add`，会导致旧缓存出现多余 `custom` 项、其他模块与待办页顶栏 `#mobile-todo-add` 出现双新建按钮；(b) 关闭 `+` 后若存在未绑定的「自定义」槽位且中间已放置模块，直接开启 `+` 会遮住原中间模块并留下空位；(c) 若允许将未在底栏中的模块设为移动端启动默认页，或移出默认模块未回退，打开应用时底部栏将无高亮对应项；(d) `.mobile-bottom-nav` 设 `padding-top: 4px` + `border-top: 1px`，若挖孔白圆拱的遮线伪元素从 `top: 0` 起算会漏出一段水平顶边线。② **修复与防错**：(a) 升级配置键为 `tianzi.mobile-bottom-nav.v2` 并以 `body.mobile-center-plus-on` 统一隐藏 `.mobile-note-add`（`notes-view` / `mobile-fab-view`）与待办顶栏 `#mobile-todo-add`（关闭 `+` 后自动恢复待办顶栏入口）；(b) 开启 `showCenterPlus` 时自动将 `slots[2]` 迁移至首个未绑定外槽 `unboundIdx !== 2`，同时 `normalizeMobileNavConfig()` 清理隐藏 `slots[2]` 与可见槽位的重复绑定；(c) `ensureDefaultViewInBottomNav()`、`getDefaultInitialView()`（移动端）及 `#custom-slot-sheet-modal` 的 `"default-view"` 模式统一以 `getActiveBottomNavViews()` 为准，未在底栏板块置灰 `disabled` 禁选并支持移出后自动回退；(d) `.mobile-bottom-nav-slot.is-center-plus::after` 从 `top: -5px`（覆盖 `4px` 上内边距与 `1px` 顶边）起算，`width: 52px` 精确匹配 `62px` 圆拱（`top: -18px`）与底栏顶线的弦宽交点，消除接缝穿线。
- **安卓 WebView / 移动端长按底部 `+` 语音录入时自动中断并提示「已取消语音输入」且按钮右移**：
  - **现象与三重叠加根因**：① **触控手势被系统抢占派发 `pointercancel`**：`.mobile-bottom-nav-plus`、`#mobile-note-add`、`#mobile-todo-add` 初版缺少 `touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none`，且未对触发按钮调用 `setPointerCapture(activePointerId)` 与窗口级长按 `contextmenu`/`touchmove` 拦截；在 Android WebView 下按住约 `400–500ms`（接近系统 `ViewConfiguration.getLongPressTimeout()`）或手指微动/弹出 `#voice-capture-modal` 覆盖按钮时，浏览器会接管触控并向页面派发 `pointercancel`。② **按钮水平跳移脱离指尖**：`.mobile-bottom-nav-plus` 依赖 `left: 50%; transform: translateX(-50%)` 居中，但初版 `.mobile-bottom-nav-plus.is-voice-holding` 误写为裸 `transform: scale(1.12)`，在 `340ms` 触发长按瞬间覆盖掉 `translateX(-50%)`，导致按钮向右跳移 `25px` 脱离手指。③ **`pointercancel` 与 `preparing` 被当成用户取消**：初版 `onGlobalPointerUpOrCancel` 将 `pointercancel` 等同于上滑取消（`finishRecordingSession(isCancelEvent || phase === "canceling")`），且在 `getUserMedia` 尚未完成（`phase === "preparing"`）时松手也一律提示「已取消语音输入」，导致按着按着就被强行中止录音。
  - **修复与防错规范**：① 为三个语音触发按钮补充 `touch-action: none; user-select: none; -webkit-touch-callout: none`（卡片浮层同步禁用文本选区与长按呼出菜单），并将 `.mobile-bottom-nav-plus.is-voice-holding` 修正为 `transform: translateX(-50%) scale(1.12)`（实测保持 `0px` 水平偏移）；② **原生 `touchstart` 触控主权接管（根治安卓 WebView 按着按着仍触发 `pointercancel` 自动锁定）**：仅靠 CSS `touch-action: none` 与 `setPointerCapture` 仍无法阻止部分安卓 WebView 在 `400–500ms` 触发原生 `GestureLongPress` 并派发 `pointercancel`；因此在按钮上改由非被动 `touchstart`（`{ passive: false }`）第一时间调用 `event.preventDefault()` 接管整段触控流（`pointerdown` 忽略 `pointerType === "touch"` 防双触发），并通过 `touchmove`/`touchend` 追踪手势，短按（`<340ms` 且未移动）在可信 `touchend` 内同步回放 `tappedBtn.click()` 保证软键盘正常弹起；同时在 `touchstart`/`pointerdown` 同步手势内预先唤醒可复用 `sharedAudioCtx`（防首次长按落在 `setTimeout` 内导致 `AudioContext` 挂起、`onaudioprocess` 无帧）；③ **统一居中实时卡片与原地锁定防错**：按住态与上滑锁定态均收敛在单一 `#voice-capture-modal`（L3 `300`）中，上滑仅原地切换 `.is-locked`、释放指针捕获、点亮「取消 / 暂停·继续 / 完成」三按钮并放开 `.voice-capture-backdrop.is-locked-backdrop` 内的文本框 `touch-action: pan-y` 滚动（零跨弹窗切换、零 IME 冲突），点「完成」冲刷尾句后再通过 `onTranscript` 打开预填新建小记/待办抽屉，`pagehide` / `visibilitychange(hidden)` 静默清理麦克风与 WakeLock 确保零泄漏；**重要网页版本发布时须同步递增 [`version.json`](../version.json) 与 `APP_WEB_VERSION`（当前 `2027.01.01.7` / `?v=voice-live-8`）**，确保安卓外壳可通过「设置 → 检查更新 → 立即更新网页」即时刷新。
- **移动端语音录入经常「检测不到声音 / 未识别出文字」且易出现错字、断句乱**：
  - **现象与五重叠加根因**：① **安卓 WebView 开启 `echoCancellation: true` + `noiseSuppression: true` 触发 VoIP 低音量压音**：单向语音记事开启回声消除后，Chromium/Android 会将输入路由切换为通话模式并施加激进降噪门限，导致正常/偏轻人声被大幅衰减甚至吞掉首字；② **前端 VAD 阈值过高且未触发时直接丢弃音频**：旧版要求 `rms >= Math.max(0.008, noiseFloor * 2.3)` 才把帧写入 `segmentFrames`，未达标时只留在 `320ms` 滚动窗口内不断丢弃，且 `noiseFloor` 上限高达 `0.02`（反向把阈值拉高至 `0.046`），导致轻声说话松手时 `segmentFrames` 为空、一字节未发即提示「未录到清晰声音」；③ **`ScriptProcessorNode` 全零静音帧逃过看门狗**：旧版 `AudioContext.resume()` 未等待，且部分安卓 WebView 下 `ScriptProcessorNode` 会输出全 `0` 静音帧（此时 `pcmFrameCount > 0`，`1100ms` 看门狗不触发；即使触发也已丢掉前 `1.1s` 声音）；④ **强制 4.2s~6.5s 暴力切段 + 无音量归一化**：旧版停顿 `650ms` 或连续 `4.2s/6.5s` 就无重叠硬切，将完整句子与词语拦腰截断并失去上下文，同时弱振幅 PCM 未归一化直接编码 WAV，放大同音错字和空返回；⑤ **结束等待超时仅 `5s` 且 API 报错被吞**：`FINISH_FLUSH_WAIT_MS = 5000` 在云端中转或冷启动时过早中断尾段请求，且上游失败在收尾时被通用文案「未识别到清晰语音内容」掩盖。
  - **修复与防错规范**：① `requestMicrophoneStream()` 显式传入 `echoCancellation: false, noiseSuppression: false, autoGainControl: true, channelCount: 1`（仅在约束不兼容时降级 `{ audio: true }`），绝不在单向语音记事中开启回声消除；② **全量音频保留 + 自 `t=0` 并行 `MediaRecorder` 双轨兜底**：优先通过内联 `AudioWorklet`（降级 `ScriptProcessorNode(2048)`）采集 PCM，启动前带超时 `await` 唤醒 `AudioContext`，同时从 `t=0` 并行开启 `MediaRecorder` 兜底轨（仅当 PCM 连续收到 `≥12` 帧非零信号且峰值 `≥0.0025` 确认存活后才丢弃兜底轨；若 WebAudio 全零或挂起则收尾自动无缝上传完整 `MediaRecorder` 音频）；③ **按住整句直出 + 锁定态长上下文切分 + 软音量归一化**：按住态全帧入缓冲、不在短/中句中途硬切（仅 `≥12s` 长停顿或 `25s` 硬顶带 `320ms` 重叠切分），上滑锁定态无缝承接已缓冲音频并放宽至 `1.25s` 停顿 / `14s` 软切 / `22s` 硬切（带 `320ms` 重叠）且维护 `untriggeredFrames` 防漏录轻声；`noiseFloor` 严格钳制在 `[0.0008, 0.008]`；所有 WAV 编码前执行死寂首尾裁剪（保留 `300ms/350ms` 安全边距）与软限制音量归一化（目标 RMS `0.10` / Peak `0.78`，最大增益 `10x`，防裁剪爆音）；④ 收尾等待放宽至 `15s`（请求超时 `25s`），记录 `lastAsrError` 真实透出接口错误；⑤ **多引擎对接防错要点**：音频 Base64 编码必须分片（如 `8192` 字节步进）避免大音频触发 `String.fromCharCode` 栈溢出；豆包极速版响应码 `20000003`（静音无语音）须视为空转写而非异常报错；`.settings-voice-direct-box .field[hidden]` 必须显式声明 `display: none` 防止 `.field { display: grid }` 覆盖原生 `hidden` 属性；浏览器直连遇服务商 CORS `TypeError` 时明确提示改用「云端服务」经 Supabase 中转。
- **安卓 WebView 升级语音管线后一字未出（并行 `MediaRecorder` 与 Blob `AudioWorklet` 冲突）**：
  - **现象与根因**：`v2027.01.01.5–6` 在 `startAudioPipeline()` 中对同一条原始麦克风 `MediaStream` 同时启动 `MediaRecorder(stream)` 与 `AudioContext.createMediaStreamSource(stream)`，并采用 `URL.createObjectURL(blob)` 加载 `AudioWorklet` 且附带 `channelCount: 1` 及最多 `700ms` 额外 `await`；在安卓 WebView（`allowFileAccess = false` / `allowContentAccess = false`）下，同一硬件麦克风流被两个消费者并行抢占极易导致静音/空帧，Blob Worklet 亦可能静默失效，且按住态延后至 `12s` 才自动冲刷导致长按说话期间预览框始终空白。
  - **修复与防错规范**：① **严禁在同一原始 `MediaStream` 上并行运行 `MediaRecorder` 与 WebAudio**：改为同步独占启动 `ScriptProcessorNode(2048, 1, 1)`（零 `blob:` 依赖、零异步启动延迟）并挂载静音 `<audio>` 元素（`muted = true; playsInline = true`）防 Chromium 未挂载流静音 Bug；仅当 `850ms` 看门狗检测到零非零信号帧时，**先完整断开 WebAudio 节点再独占启动 `MediaRecorder`**；② 去掉 `getUserMedia` 中的 `channelCount: 1` 限制（防双麦手机选错通道），将有效峰值下限放宽至 `0.00025`（最大软增益 `16x`）；③ 恢复按住态 `1.2s` 自然停顿实时上屏（长句放宽至 `14s / 22s` 带 `320ms` 重叠）；④ 在收尾未识别到文字时于 Toast 中附带精简诊断指标（`帧数 / 峰值% / 管道` 或 `已发KB / 格式 / 峰值% / 通道`），杜绝真机盲查。
