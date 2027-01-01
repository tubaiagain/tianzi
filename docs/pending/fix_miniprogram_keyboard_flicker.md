# 分支交接：fix_miniprogram_keyboard_flicker

## 所属模块
- [ ] 总览 / 公共底层
- [ ] 知识库
- [x] 小记
- [x] 其他模块（待办 / 安卓外壳）

## 改动摘要
- **用户可见变化**：
  - 修复移动端点击 `+` 新建/编辑小记（以及移动端新建/编辑待办）时，输入抽屉比系统软键盘起步慢、随后以更快速度弹跳追赶，并伴随轻微透明闪烁与帧间微抖动的问题。
  - 点击新建瞬间抽屉以纯实色（`opacity: 1`）从屏幕底边平滑升起，无缝承接系统软键盘顶边并 1:1 同步上推至停靠位；收起/保存时随键盘平稳同步回落并顺滑收至底边外，不再出现半透明残影、缝隙闪烁或追赶跳帧。
  - 兼容现有已安装 Android APK v1.1（无需立刻重打 APK 即可生效大部分核心修复）、升级版 Android 外壳及手机浏览器（Chrome / Safari / 微信内置浏览器等）。
- **技术实现与涉及文件**：
  - `styles.css`：
    - 移除 `#entry-modal.note-sheet-mode.is-ime-pending` 与 `#todo-modal.todo-sheet-mode.is-ime-pending` 的 `opacity: 0` 隐藏逻辑与进退场 `opacity` 过渡，确保 `.is-ime-driven` 下全程 `opacity: 1` 且无 CSS transition 干扰；
    - 将 `180px` 实色底裙（`box-shadow: ..., 0 180px 0 0 #fbfaf6/#fff`）常驻在基础规则中（由父容器 `overflow: hidden` 在未抬升时自动裁切）并提前在 `.is-ime-driven` 锁定 `padding-bottom: 14px` 与 `backface-visibility: hidden`，彻底消除键盘唤起瞬间修改 `padding-bottom`/`box-shadow` 造成的样式重算与重绘闪烁。
  - `app.js`：
    - 新增 `tianzi.mobile-ime-metrics.v1` 本地缓存（按视口宽度校验，记录上次实测键盘高度、`sysBottom`、键盘唤醒延迟 EMA `wakeDelayMs` 及手机浏览器 `visual`/`layout` 视口模式），在打开弹窗前即预置 `--tz-ime-max-inset`，消除动画首帧 `max-height` 变化与强制回流；
    - 重构移动端输入抽屉动画引擎为统一 120Hz `requestAnimationFrame` 状态机（`stepMobileImeRaf`）：
      - **即刻底边入场（`pre-open`）**：点击新建瞬间即在 GPU 合成层以实色 `opacity: 1` 从 `+sheetHeight` 平滑升至 `sysBottom`（按实测唤醒耗时自适应节奏且到达 `sysBottom` 时保留上行初速度不停顿），避免冷光栅化与键盘先走 40–75ms 的滞后；
      - **原始键盘高度采样 + 零 DOM 写入 `progress`**：优先消费原生回调 `arg1`（未污染的原始 `imeBottom`）而非 APK v1.1 的尖峰预测值 `arg0`，跳过 APK v1.1 首帧未位移的 `imeBottom=0` 空采样避免冻住前 28ms 曲线桥接，且 `handleNativeImeProgress` 仅做 O(1) 数值状态更新与平滑速度 EMA，由 `rAF` 逐帧渲染；
      - **凹型渐近前瞻（`rem * (1 - exp(-v * leadDt / rem))`）+ 临界阻尼单调追踪**：同时平滑桥接 APK v1.1 的 `progressJsInFlight` 帧间隔与 WebView 约 16ms 合成管线延迟，数学上绝不超调 `target` 或触发硬截断卡顿，上行阶段严格单调防回抖；
      - **自愈 APK v1.1 `onStart` 方向误判**：在 `pre-open` 且键盘原为关闭态时自动纠正 `openingFlag === 0`；
      - **顺滑收尾与同步退场**：`onEnd` 仅余数像素时通过 `settling-open` 平滑过渡再移交 CSS `--tz-ime-inset` 消除终帧跳变；退场时通过 `(1 - closeRatio)^2 * sheetHeight` 在键盘背后自然收至底边外；
      - **手机浏览器（`!nativeBridge`）同步优化**：在触控设备上结合缓存的 `visualViewport` 高度与模式，以同一 `rAF` 曲线与键盘同步升起并在真实 `visualViewport.resize` 到达时无跳变微调对齐；
      - 在 `openTodoDialog()` 补齐 `refreshMobileSheetImeMetrics("todo-modal")` 以精确测量移动端待办抽屉初始高度。
  - `android-app/app/src/main/java/xyz/a2633310/tianzi/MainActivity.kt`：
    - 移除 `progressJsInFlight` / `queuedProgressScript` 往返阻塞队列与高噪声单帧线性速度外推（`velocity * 22 * 0.78`），改为每 VSYNC 帧直推 `evaluateJavascript(..., null)` 原始 `imeBottom` 并跳过紧随 `start()` 的冗余 `imeBottom=0` 首帧；
    - 在 `onPrepare` 记录 `preAnimImeVisible`，修复 `onStart` 先于 `onApplyWindowInsets` 执行时误判 `opening = false` 的问题；
    - 透传真实 `animation.durationMillis` 与 `elapsedMs`（向后兼容旧版前端 4/5 参数签名）。

## Bug 复盘草稿（无 Bug 修复则写「无」）
- **现象**：移动端新建/编辑小记弹出软键盘时，系统键盘从下往上平滑升起，但与之绑定的输入抽屉仍晚起步、随后以更快速度从下往上弹跳追赶，并伴随轻微半透明闪烁与帧间微抖动。
- **根因**：
  1. **隐藏等待 + 首帧同步回流 + 冷光栅化叠加滞后**：旧实现通过 `.is-ime-pending`（`opacity: 0; translate3d(0, 100%, 0)`）完全隐藏抽屉直到 Android `onStart` 跨进程抵达 JS；随后 `handleNativeImeStart` 在首帧同时切换 `html.tz-ime-active`（修改 `max-height`、`padding-bottom`、`box-shadow`）并读取 `offsetHeight` 触发同步重排与冷 GPU 光栅化，叠加 Chromium 渲染管线导致抽屉比键盘晚 40–75ms 才首帧上屏；
  2. **`progressJsInFlight` 往返阻塞 + 线性速度尖峰外推造成高速追赶与微抖动**：APK v1.1 的 `MainActivity.kt` 使用带回调的 `evaluateJavascript` 串行阻塞后续 `onProgress` 帧，每次 IPC 往返丢弃 2–5 帧，随后在 Android `FastOutSlowIn` 减速曲线初段用单帧差分 `velocity * 22 * 0.78` 叠加 `+150~300px` 尖峰外推（且 `app.js` 消费了带尖峰的 `arg0` 而忽略原始 `arg1`），导致抽屉先静止再单帧暴冲、减速段因外推值回落触发 `maxOf` 硬截断停顿抖动；
  3. **半透明淡入闪影与方向误判**：旧版在 `y = +sysBottomCss`（抽屉已高出底边约 196dp）处以 `opacity: 0.15 → 0.18 → 1.0` 淡入产生半透明白块闪影；且 `MainActivity.kt` 在 `pendingImeOpening == null` 时回退读取旧 `rootInsets.isVisible(ime)`，易在开键盘瞬间误报 `opening = false` 丢弃前两帧；
  4. **手机浏览器（无原生桥接）双段弹跳**：`!nativeBridge` 时先跑 `260ms` 滑到 `y = 0`（被键盘遮挡），待 150–250ms 后 `visualViewport.resize` 触发再以 `260ms` 过渡从键盘后快速冲出。
- **修复与防错要点**：
  1. **永远不在键盘进场过程中使用 `opacity: 0 → 0.15 → 1` 遮掩位移，也不在 `onStart` 切换 `padding-bottom`/`box-shadow`/读取 `offsetHeight`**：将实色底裙常驻于基础样式（靠外层 `overflow: hidden` 裁切），预置缓存 `--tz-ime-max-inset` 并于点击瞬间在 GPU 合成层实色入场；
  2. **原生 `onProgress` 禁止做往返回调阻塞与无阻尼线性外推**：原生侧按 VSYNC 直推干净的原始 `imeBottom` + `durationMillis`（不等待 `ValueCallback`），Web 侧 `progress` 回调零 DOM 写入，统一交由 120Hz `rAF` 状态机使用凹型渐近前瞻 `rem * (1 - exp(-v * leadDt / rem))` 与临界阻尼单调追踪驱动 `translate3d`；
  3. **方向判断必须对比动画前快照 `preAnimImeVisible`**，前端并对旧版 APK v1.1 的误报具备自愈兜底，确保新网页在旧版 APK v1.1 与新版 APK 上均表现一致顺滑。

## 合并与发布注意事项
- **需刷新 `?v=` 缓存版本号的资源**：`styles.css`、`app.js`（合入 `main` 时同步递增 `index.html` 与 `version.json` 版本号）
- **是否改动公共底层文件**（`overlay-store.js` / `record-integrity.js` / `supabase/schema.sql` / `index.html` 骨架）：否（仅改动 `app.js` 移动端 IME 引擎、`styles.css` 移动端输入抽屉样式及 `android-app/.../MainActivity.kt`）
- **是否需要额外上线操作**（Supabase SQL / Edge Function / 重打 APK）：
  - **无需 Supabase SQL / Edge Function**；
  - **网页发布即可直接生效主要修复**（`app.js` 与 `styles.css` 已完全兼容用户手机上的 APK v1.1 并消费原始 `arg1` + 120Hz `rAF` 桥接）；
  - **建议可选重打 APK（`v1.2`）**：本次同时优化了 `android-app/app/src/main/java/xyz/a2633310/tianzi/MainActivity.kt`（移除 `progressJsInFlight` 往返阻塞并透传 `durationMillis`），后续合入 `main` 并通过 Android Studio 重打安装新 APK 后原生 120Hz 同步精度将进一步提升。
