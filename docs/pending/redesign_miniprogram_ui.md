# 分支交接：redesign_miniprogram_ui

## 所属模块
- [x] 总览 / 公共底层（全局 Toast 可点击轻操作按钮支持）
- [ ] 知识库
- [x] 小记
- [x] 其他模块（待办 / 语音）

## 改动摘要
- **用户可见变化**：
  - **移动端语音小记 / 待办极简 UI 改版（方案 A1-a）**：
    - 取消旧版「暖米卡内套白框」、顶部「小记 · 实时语音」徽标、闪烁「逐字实时 / 识别中」标签及多余「正在聆听」大标题，改为暖纸一体无框悬浮卡片（`#faf9f6`），整体抬高至接近屏幕居中的偏下黄金位（`calc(clamp(168px, 27dvh, 238px) + env(safe-area-inset-bottom))`）。
    - 实时识别文字直接呈现在暖纸卡面上，配极简森林绿呼吸光标；多行长文时文本框自然增高至 `min(36dvh, 260px)`，**彻底隐藏右侧滚动条**，说话时自动滚动跟随至正在说的最新一行（向上回看/溢出时顶部带柔和淡出遮罩）。
    - 按住态下将「左滑取消 / 上滑锁定」轻胶囊（高 `34px`）移至主卡正下方 `52px` 固定槽位；上滑锁定后主卡位置与体量零跳变，底部槽位原位变形为同等轻巧（高 `35px`）的 **「再编辑」** 与 **「一键发小记」（待办页为「一键建待办」）** 双胶囊，主卡底栏切换为紧凑的 `×` / 声波计时 / `⏸·▶` 图标行。
  - **完成流程升级（松手直发 + 锁定二选一 + Toast 3.6s 快捷补改）**：
    - 按住未锁定直接松手，或锁定后点「一键发小记 / 一键建待办」，直接落地保存为小记或待办（自动沿用当前标签筛选，待办自动解析中文日期）而不强制弹编辑抽屉，同时底部 `#284638` Toast 附带 3.6 秒 **「编辑」** 轻按钮可随时点开补改。
    - 锁定后点「再编辑」，将转写文本填入新建小记 / 新建待办抽屉继续编辑、选标签后保存。
  - **语音冷启动提速**：豆包流式 2.0 模式下，将 WebSocket 预建连与麦克风权限/硬件开启（`getUserMedia`）并行执行，减少首字冷启动等待。
- **技术实现与涉及文件**：
  - `index.html`：重构 `#voice-capture-modal` 为 `.voice-capture-stage` + 无框 `.voice-capture-card` + 固定 `52px` `.voice-capture-lower-slot`（手势双胶囊 / 锁定双胶囊 / 收尾取消胶囊三态切换）。
  - `styles.css`：重写 `.voice-capture-*` 样式至方案 A1-a（严格复用 L3 `--z-l3-modal: 300` 与 L5 `--z-l5-toast: 500`，无新增魔法 `z-index`；隐藏 `.voice-capture-transcript` 滚动条并支持 `.is-scrolled-top` 顶缘渐隐；新增 `.toast.has-action` 与 `.toast-action-btn` 支持可点击轻按钮）。
  - `voice-capture.js`：重构 DOM 绑定与 `updateModalUi()`，支持 `finishSession({ fromHoldRelease, mode: "send" | "edit" })` 透传给 `onTranscript(targetView, finalText, { mode })`，仅在文本变化或非锁定态自动滚到底部防止打断手动回看，并将流式 WebSocket 建连提前与 `requestMicrophoneStream()` 并行（`preparing` 阶段握手失败时静默降级 HTTP 不误报错误）。
  - `app.js`：向后兼容扩展 `showToast(message, { actionLabel, onAction, duration })`；新增 `createQuickVoiceNote()` 与 `createQuickVoiceTodo()`，接入 `initVoiceCapture()` 的 `send / edit` 双模式回调。

## Bug 复盘草稿（无 Bug 修复则写「无」）
无（本次为移动端语音录入 UI 极简重构、完成双出口交互与冷启动并行优化；注：并行预建连已处理 `phase === "preparing"` 期间流式握手失败静默降级至 HTTP 的边界）。

## 合并与发布注意事项
- **需刷新 `?v=` 缓存版本号的资源**：`styles.css`、`app.js`、`voice-capture.js`（`index.html` 与 `app.js` 中导入的 `voice-capture.js?v=...`）。
- **是否改动公共底层文件**（`overlay-store.js` / `record-integrity.js` / `supabase/schema.sql` / `index.html` 骨架）：涉及 `index.html` 内 `#voice-capture-modal` 片段及 `app.js` 内 `showToast()`（完全向后兼容，未改 `overlay-store.js`、`record-integrity.js`、`supabase/schema.sql` 与全局底栏/壳层骨架）。
- **是否需要额外上线操作**（Supabase SQL / Edge Function / 重打 APK）：否（纯前端更新，合入 `main` 刷新 `?v=` 推送后网页与现有安卓 WebView 自动生效）。
