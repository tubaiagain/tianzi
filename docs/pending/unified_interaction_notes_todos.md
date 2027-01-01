# 分支交接：unified_interaction_notes_todos

## 所属模块
- [x] 总览 / 公共底层（`overlay-store.js` 弹窗注册、`index.html` L3 浮层容器与移动端 IME 桥无键盘开窗支持）
- [x] 知识库
- [x] 小记
- [x] 其他模块（待办）

## 改动摘要
- **用户可见变化**：
  - **移动端待办打开不自动弹软键盘**：移动端（`≤760px`）单击已有待办卡片打开底部抽屉时不再自动聚焦标题/强拉软键盘，方便直接查看备注、勾子任务或调整时间/标签/优先级，点标题或备注输入框时再弹键盘；点击底部 `+` 新建待办或点击 `··· → 编辑` 仍保持自动聚焦弹键盘；桌面端保持原样。
  - **移动端小记 C4「顶栏原地变形」**：移动端（`≤700px`）单击小记卡片主体时，卡片边框轻高亮、顶栏原地丝滑变形为 `[✎ 编辑] [复制] [转待办] [关联知识库] [×]`（零高度抖动、不做卡片内吸顶），并同步展开折叠的长小记原文；保留 flomo 风格快速双击直进编辑抽屉；列表上下滚动阅读长卡时聚焦条保持稳定，仅当整张聚焦卡片完全离开当前可视窗口后才自动收起；单卡互斥且点击卡片外空白区域可收起；桌面端维持原样。
  - **统一「关联知识库」（搜索即新建 + 极简抽屉 + 文末双向关联）**：
    - 将原「转为知识库」概念统一收口为「关联知识库」（覆盖 C4 变形顶栏、小记 `···` 菜单与编辑抽屉按钮）。
    - 点击打开暖纸贴底极简抽屉 `#note-kb-link-modal`（去掉冗余副标题与说明文字）：顶部展示已关联文档胶囊（支持点击直达与 `×` 解绑）；搜索框实时检索已有知识库文档，点「关联」建立纯双向关联（不改动原文档正文）；搜索无结果时自动切换为极简新建卡片（预填搜索词或小记首行作标题，可选 `待归档` 或已有知识库），确认后将小记内容写入新文档正文并同时建立双向关联。
    - 知识库文档底部新增可折叠 **`关联小记（N）`** 区块（无论是关联到已有文档，还是由小记新建的文档均自动呈现双向关联），支持点击「查看」打开来源小记预览（可跳转回原小记），对非原正文小记支持按需点击「＋ 插入正文」追加至文档末尾。
- **技术实现与涉及文件**：
  - `overlay-store.js`：在 `PORTAL_MODAL_IDS` 注册 L3 抽屉 `note-kb-link-modal`。
  - `index.html`：新增 L3 暖纸贴底抽屉 `#note-kb-link-modal`，并将 `#note-to-knowledge-button` 文案统一为「关联知识库」。
  - `app.js`：
    - `prepareMobileSheetImeOpen` / `showModal` 新增 `{ expectKeyboard }` 选项，避免移动端打开无键盘待办抽屉时在原生 Android IME 桥下触发 `.is-ime-pending` 320ms 透明等待，同时保留后续点击标题/备注时 1:1 跟随软键盘升降的能力；`openTodoDialog` 在移动端仅新建或显式 `autoFocus: true` 时自动聚焦。
    - 新增移动端小记 C4 顶栏状态机（`focusedNoteCardId`、`noteAutoExpandedByFocus`、`focusNoteCardC4`、`clearFocusedNoteCard`、`checkFocusedNoteCardInViewport`）、移动端快速双击直进编辑及 `updateNotesStickyState` 滚动视口离开检测。
    - 新增 `getLinkedKnowledgeDocsForNote`、`getLinkedNotesForKnowledgeDoc`、`noteToKnowledgeBlocks`、`toggleNoteKnowledgeLink`、`openNoteKbLinkModal`；升级 `convertNoteToKnowledge` 支持自定义 `title` 并在新建文档时同步写入 `note.data.linkedDocIds` 与 `doc.data.fromNoteId`（保持对现有测试与存量数据的完全向后兼容）；通过 `setKnowledgeContext` 向 `knowledge.js` 透传双向关联读取与插入块能力。
  - `knowledge.js`：新增 `kbState.linkedNotesOpen`、在 `renderEditor` 渲染文末 `.kb-linked-notes` 区块并绑定折叠、查看与「＋ 插入正文」交互，且将其纳入阅读模式双击豁免选择器。
  - `styles.css`：新增移动端 `≤700px` C4 顶栏变形样式（严格不提升列表卡片 `z-index`）、极简 `.note-kb-link-*` 暖纸抽屉样式与知识库 `.kb-linked-notes` 样式。

## Bug 复盘草稿（无 Bug 修复则写「无」）
- **现象**：
  1. 移动端长小记开启 C4 聚焦后，若在滚动超过固定像素时直接收起，用户上下滑读长文会被中断；若在卡片滚出顶部视口时顺带折叠正文高度，还会引发滚动条瞬间跳位。
  2. 原生 Android WebView IME 桥在 `prepareMobileSheetImeOpen` 中默认假定所有移动端编辑抽屉都会立刻拉起软键盘，直接给弹窗挂 `.is-ime-pending`（`opacity: 0`）等待 320ms 兜底定时器，会导致“不自动弹键盘的待办抽屉”白等 320ms 才显示。
- **根因**：
  1. 滚动自动收起以位移阈值代替了视口相交判定，且未区分「主动收起（连带折叠长文）」与「滚出视口收起（仅恢复顶栏不动高度）」。
  2. `showModal` / `prepareMobileSheetImeOpen` 未区分“开窗即弹键盘（新建）”与“开窗不弹键盘（浏览/调属性）”。
- **修复与防错要点**：
  1. 视口退出判定统一基于 `cardRect.bottom <= visibleTop || cardRect.top >= visibleBottom`，离开视口时显式传 `{ collapseAutoExpanded: false }`，仅恢复 0px 高度差的常态顶栏，杜绝滚动跳位。
  2. 为 `showModal` / `prepareMobileSheetImeOpen` 增加 `{ expectKeyboard }` 参数，仅预期拉起键盘时才进入 `opening-pending` 态；无键盘打开直接进入 `open` 态，后续点击输入框仍无缝接管原生 1:1 键盘联动。

## 合并与发布注意事项
- **需刷新 `?v=` 缓存版本号的资源**：`index.html` 中引用的 `styles.css`、`app.js`，以及 `app.js` / `knowledge.js` 中引用的 `overlay-store.js`、`knowledge.js`。
- **是否改动公共底层文件**：**是**——修改了 `overlay-store.js`（新增 `note-kb-link-modal` 到 `PORTAL_MODAL_IDS`）与 `index.html`（新增 `#note-kb-link-modal` 弹窗结构），且改动了 `app.js` 中的 `showModal` / `prepareMobileSheetImeOpen`，**建议本分支优先合入 `main`**。
- **是否需要额外上线操作**（Supabase SQL / Edge Function / 重打 APK）：否（双向关联复用现有 `entries.data` JSONB 字段 `linkedDocIds` 与 `fromNoteId`，无需任何数据库结构变更或重打 APK）。
