# 天资 · 私人空间

天资是一个以文字为主的个人知识与创作空间，提供日常、知识库、小记、技能点、财产概览、小说创作和待办。网页适配桌面和手机；登录 Supabase 后可在网页和安卓外壳之间同步云端记录。

## 当前功能

- **日常（`daily`）：** 由 [`daily.js`](./daily.js) 提供健康与生活节律追踪视图，自动从小记标签（`体重 / 睡眠 / 步数 / 喝水 / 专注 / 咖啡 / 奶茶 / 娱乐`）汇总并渲染周焦点切换条、顶部四联概览卡、身体与作息（体重区间图 / 睡眠作息条）、活动与专注娱乐、咖啡与奶茶时刻、今日节律时间轴及今日日常小记，支持自定义模块显隐与排序、体重单位切换、快捷补录小记与点击卡片在底部抽屉 `#daily-sheet-modal` 查看关联小记；在安卓外壳 `v1.3` 及以上版本中，可按需授权「使用情况访问权限」并通过 `TianziAndroid` 桥接统计手机娱乐类应用时长。
- **知识库：** 保存、搜索和整理文字记录，大厅首页（桌面双栏 / 移动端 `≤700px` 顶部「全部知识库 / 最近访问」双段 Tab 切换）支持「全部知识库」卡片/列表双视图切换（移动端独立记忆 `tianzi.kb-mobile-view-mode.v1`，默认纯白圆角卡片式列表视图）、顶部按需出现的可折叠「待归档」收件区（收纳由小记转化且暂未指定知识库的文档，支持直接进入待归档聚焦目录、一键「移入知识库 ▾」归位与删除，无待归档文档时自动隐藏）、渐进式可折叠分组管理（无分组时平铺展示不显示「未分组」，有分组时支持内联新建/重命名/解散分组、置顶与分组解耦——桌面端独立「置顶与常用」区块，移动端已分组置顶留在原分组内顶部并带「置顶」徽章、未分组置顶位于所有分组之上；移动端分组标题行右侧提供 `⋯` 菜单支持在此新建/重命名/上下移/解散，大厅顶栏 `···` 提供专属菜单集成新建知识库/新建分组/回收箱/展示方式与排序方式切换；桌面端支持卡片/列表跨分组及组内拖拽排序与分组自身拖拽排序）与「最近访问」按时间/按库双模式回溯（待归档文档清晰归类为「待归档」）。**进入单库后默认打开知识库专属首页**（暖纸单列大纲视图，可在右上角首页菜单切换默认进入「首页 / 上次阅读 / 第一篇文档」）：顶部带扉页封面（新建默认 `sage` 渐变，支持更换与调位置）、悬浮知识库图标、行内可编辑标题/简介与可开关的自由前言；正文以单列暖纸卡片展示各一级文档并平铺呈现多级子文档大纲（支持智能识别卷/章编号自动切 `01/02` 编号或细竖标，亦可手动锁定，卡片右上角支持行内快速新建子文档）；桌面端提供内联搜索框、标签筛选胶囊及右侧悬浮「置顶」「最近更新」双卡片（侧栏节点菜单与文档顶栏均支持「置顶到首页 / 收藏」），移动端将搜索、标签筛选与新建文档收纳进右上角首页菜单并配激活筛选状态条与角标圆点；支持进首页自动收起左树（不覆盖普通文档的侧栏偏好），从首页打开或新建文档时以新标签打开并保留首页标签。文档头部对来自小记的文档提供可点击的「✎ 来自小记」来源胶囊（弹窗只读预览原文、复制原文或跳转回原小记，并兼容原小记在回收箱/已删除降级态）与未归档时的「📥 归档到知识库 ▾」按钮；文档文末提供可折叠「关联小记（N）」区块（精简展示时间与首标签，直接提供「复制原文」「跳转到小记」与「＋ 插入正文」）；回收站区分「单篇删除」与「整库打包删除」，提供「已删除文档 / 已删除知识库」双 Tab 弹窗、实时搜索、整库预览单篇捞出到其他库、原库已删文档二选一恢复及独立计数口径（大厅计数 = 零散已删文档数 + 已删知识库数；单库侧边栏仅统计当前库零散已删文档）。支持粘贴网页链接多形态切换（网址 / 网页名称 / 自定义名称 / 卡片简介图文信息卡）与切换，网页名称优先使用已有标题，缺少标题时按本机预览设置补全或回退到站名；移动端打开知识库具体页面默认开启阅读模式（屏蔽误触弹键盘，支持双击正文进入编辑模式，顶栏右侧提供 `[📖]` 按钮且右上角 `⋯` 菜单顶部始终包含「阅读模式」滑动开关，切换时即时提示状态），同时隐藏桌面快捷键提示。
- **小记：** 富文本正文支持图标栏与快捷键设置加粗（`Ctrl/Cmd+B`）、斜体（`Ctrl/Cmd+I`）、底部划线（`Ctrl/Cmd+U`）、高亮显示（`Ctrl/Cmd+Shift+H`，暖黄 `<mark>` 且支持无选区光标输入态切换）、中间划线（`Ctrl/Cmd+Shift+X`）、待办清单（`Ctrl/Cmd+Shift+L`，支持卡片与编辑器直接勾选持久化、回车续接、空行退出及退格还原）、点排列（`Ctrl/Cmd+Shift+8`）和序号排列（`Ctrl/Cmd+Shift+7`）；工具栏采用**单选互斥**模式，点选新格式自动取消上一项。打开编辑小记时自动将光标置于文本末尾并滚至底部。移动端新建小记仅展示 5 个核心功能（加粗 / 斜体 / 待办 / 无序列表 / 有序列表）与工具栏右侧正方形 `↑` 发送按钮；二次编辑小记显示全部 8 项（加粗 / 斜体 / 底部划线 / 高亮显示 / 删除线 / 待办 / 无序列表 / 有序列表），底部操作栏单行展示红色「移入回收箱」「查看历史版本」「转为待办」「关联知识库」与右侧正方形 `✓` 按钮；**标签栏重设计**（桌面与移动端统一）：移动端编辑抽屉取消旧版 `⋯` 溢出折叠菜单，改为左侧平滑横滑标签流 + 右侧固定单入口 `[ ＋ 搜/建 ]`（空态紧凑贴合文字宽度、打字按字数撑宽，失焦不盲建废标签；已选/新选标签自动置左并滚回最左，行内直接点选可见胶囊原地不跳动，新建默认 `随笔` 显示柔和虚线默认态）；聚焦/点击入口弹出**非模态就地组合浮窗**（移动端零遮罩漂浮在编辑抽屉顶边外上方 `10px` 并与抽屉左右平齐，含 `460px–700px` 移动端宽屏，打开时超长正文平滑收紧至 4 行避免压字；支持汉字包含、跳字模糊、拼音首字母与全拼及正文关键词 `关联推荐 · 来自正文`；所有候选与新建行左侧主体**单选即走**、右侧 `15×15px` 小圆点**多选保留浮窗**并切为 `完成 (N)`），移动端浮窗右上角提供 `全部 (N) ›` 原地切换复用同一遮罩的「全部标签」抽屉（无双遮罩变黑与软键盘闪烁）。移动端抽屉内去除标签栏下方细线并将标签行略下移、标签胶囊收紧为 `12px`、富文本工具栏图标放大（`B/I/U/S` 为 `15px`、SVG 为 `16px`），`↑`/`✓` 按钮改用绝对居中矢量 SVG 图标；抽屉进退场与软键盘实现零重排 120Hz `rAF` GPU 绑定：点击新建瞬间以纯实色（`opacity: 1`）配常驻 `180px` 实色底裙从底边平滑升起无缝承接系统键盘，利用本机键盘高度缓存（`tianzi.mobile-ime-metrics.v1`）预置限高消除首帧回流；安卓外壳通过 `TianziAndroid.enableNativeImeBridge()` 保持 `WebView` 恒定高度不逐帧缩放，由前端优先消费原始 `imeBottom` 并以凹型渐近前瞻 + 临界阻尼单调追踪驱动 `translate3d`（同时兼容现有已安装 APK v1.1 与升级版安卓外壳），手机浏览器结合缓存视口模式与 `window.visualViewport` 同步升起对齐，无软键盘时平滑回退至 `260ms / 220ms` 底部滑入滑出并经 `OverlayStore` 统一回收遮罩（无残余毛玻璃）。支持粘贴合法网页 URL 后通过轻量浮动快选条或 300ms 悬停气泡在「网址 / 网页名称 / 自定义名称」间切换（关联/转为知识库文档后自动解锁「卡片简介」）。列表上方提供横向可滚动的「全部 / 置顶标签 / `# 随笔` / `# 草稿` / 常用标签」筛选胶囊栏（支持与搜索叠加筛选，切换仅局部刷新列表）。按创建时间从新到旧排列并按日期分组。移动端（`≤700px`）采用**默认全展开连续时间流 + 吸顶顶替日期 + 底部半屏「日期目录」**方案：标签筛选栏与当前日期标题（仅显示左侧「日期 + `▾`」，如 `今天 12月19日` / `昨天 12月18日`，去掉中间 `·`，隐藏右侧条数，常驻纯色 `#f2f2eb` 不透底）按精确动态偏移依次无缝吸顶接力，点击任意可见日期标题即可呼出底部「日期目录」浮层（实时联动当前筛选/搜索结果、深墨绿高亮 `当前位置` 并展示 `共 X 天` 与各日条数，支持平滑跳转并触发到达高亮呼吸）；**单击小记卡片主体触发 C4「顶栏原地变形」**（卡片轻高亮、顶栏原地切换为 `[✎ 编辑] [复制] [转待办] [关联知识库] [×]`，同步展开折叠长文且滚动离开视口才自动收起；快速双击直进编辑抽屉；桌面端保持原样）。右上角 `···` 菜单与待办统一采用紧凑圆角白卡风格（`.is-todo-menu`），含 **`标签`（附实时数量徽标，点击打开标题为「小记标签」的抽屉）、`回收箱`（附数量角标）** 及持久化 **视图精简** 双开关（`隐藏标签栏` 支持平滑折叠与吸顶高度同步；`隐藏时间标记` 隐藏每条卡片时间及前导 `·` 并保留日期分组头）。移动端卡片与待办全面统一（贴底纯白卡片：圆角 `15px`、利落 `1px solid #e4e5dc` 暖灰描边与克制贴底微阴影 `0 1px 2px rgba(28,38,30,.035)`、上下均衡内边距 `13px 14px 13px 16px`、卡间距 `12px`、常规柔灰正文 `400 14px/1.8 #434b43` 配 `#1f2521` 加粗强调）；卡片右上角 `···` 菜单统一复用待办圆角样式（`.todo-dropdown-menu`），依次为 **`编辑`、`复制文本`、`查看历史版本`、`转为待办`（前置线性待办图标）、`关联知识库`（前置线性书本图标）、`移入回收箱`**；从卡片菜单或编辑抽屉点击「移入回收箱」直接跳过二次确认并执行与待办一致的 `240ms` 折叠退场动画，同时提示「已移入回收箱」。「小记回收箱」重做为贴底抽屉（`86dvh`、暖米灰 `#f5f4f0`、隐藏滚动条、抓手下拉关闭），支持常规态（2 行纯文本摘要、右侧浅灰绿 `恢复` 胶囊、点击卡片打开详情预览弹窗）与多选态（点「多选」或长按卡片 `450ms` 进入，支持 `全选 / 取消全选`、批量 `恢复` 与二次确认 `彻底删除`），并配卡片折叠退场与 `prefers-reduced-motion` 降级动画。小记卡片超过 6 行时自动收起下方内容，移动端末行可见正文后叠加淡绿色 6 点省略号（`......`，贴齐行底）并在末行右侧光学居中展示浅绿 `11px`「展开全文 ⌄」/「收起 ⌃」。移动端「小记」「待办」等全部页面顶栏统一为暖象牙白底 `rgba(251,250,247,.96)` 与细底边 `#e5e5dc`，切页标题直接呈现无渐现动画；未选中标签胶囊透出页面底色（`background: transparent`、`#d8d9d0` 描边、`6px 14px`、`12.5px`），选中态深森林绿 `#3d5a4b` 白字；卡片标签移至左上角与时间同行展示（`11.5px` 如 `15:10 · 随笔`，超长标签自动以省略号截断、不撑宽卡片或超出页面），中间空行按正常行高渲染、尾部空行自动收起，底部导航栏采用纯白底与 `46×46` 深墨绿悬浮 `＋` 圆环（无多余外凸白半圆，与底部文案基线对齐）。「小记标签」弹窗重做为底部抽屉，分为「自定义标签」（支持图钉**置顶**、铅笔行内重命名、删除及一键「清理空标签」——使用应用内自定义确认弹窗 `#app-confirm-modal` 预览待清理标签，无空标签或清理完毕后自动隐藏该按钮，云端同步仅统计未移入回收箱的小记标签并带串行队列与过期读取保护，防止已清理空标签被回收箱旧小记或云端回声复活；恢复回收箱小记时自动补回对应标签）与「系统默认」（`随笔` 同行备注「默认选中标签」，`草稿` 同行备注「中途退出编辑的小记 / 原有标签被删完」）；标签排序全局统一为 **置顶自定义标签 → 系统默认（随笔、草稿） → 其余自定义标签（按条数与最近更新时间降序）**。新建小记默认预选「随笔」；未完成编辑、删除标签后无归属或主动清空所有标签保存时，统一归入「草稿」（置顶状态当前存于本机 `localStorage`：`tianzi.note-pinned-tags.v1`，不改动 Supabase 表结构）。移动端全局禁用系统点击高亮方框、非输入元素焦点框与触摸悬停淡绿底闪烁，未手动配置启动页时默认进入「小记」。
- **技能点：** 记录技能及掌握进度。
- **财产管理：** 手动记录资产分类、估值和币种，不连接银行账户。
- **小说创作：** 书架管理作品；作品内管理卷、章节、顺序和范围。章节正文自动保存，支持加粗和斜体。大纲、章纲、灵感可以作为项目素材管理。
- **待办（日程 / 清单双视图）：** 位于工作空间导航末尾，升级为 **「日程 / 清单」双视图**（`todoActiveTab` 持久化切换，无需额外 SQL 迁移）：① **旧版待办自动迁移**：升级前按旧标签体系记录的存量待办在首次加载/云端同步时自动幂等迁入「清单」（`inList: true`），原带标签待办归入同名分组（无对应分组实体时自动补建以便管理），无标签待办归入默认「杂项」，并自动写回云端确保多端一致；② **日程视图**：顶部内置月历/周历折叠日历卡，按日期展示当日排期待办（新建时有日期时间自动入日程，支持自定义时刻或按创建时间排布），并在今日视图自动收纳过期未完成任务，支持一键「今天做」顺延至今日或转入清单；③ **清单视图**：按预设分组（默认「杂项」及常用分类）与自定义分组折叠收纳无明确日期的待办，支持随时点「今天做」排入日程，点击分组或右上角 `···` 菜单可打开「待办分组」抽屉管理自定义分组；④ 新建/编辑弹窗（移动端贴底抽屉 / 桌面端居中弹窗）统一支持日期日历+时刻选择浮层、分组选择浮层、重要程度小旗标、子任务连续回车新增与联动勾选（已完成子待办达到 5 条自动折叠隐藏）、以及顶栏「AI 整理」与撤销条；同时保留长按卡片 `450ms` 多选批量处理与 30 天自动清理的「待办回收箱」。提醒仅在网站或安卓应用打开时检查。
- **移动端底部导航栏（`≤700px`）：** 底部采用悬浮磨砂可折叠导航胶囊 + 独立快捷新建「+」悬浮圆球（长按「+」触发悬浮实时语音卡片），支持点击右侧箭头或向外滑收起为单圆球、轻点圆球展开（内置 `450ms` 捕获阶段防误触保护，避免合成点击穿透误选下方标签页）或按住圆球拖动扇形快切页面；左侧目录内「底部栏设置」支持 4 栏拖拽排序、槽位替换、「单手握持方向」（右手右下 / 左手左下切换）、「启动默认界面」联动与恢复默认（已移除旧版「底部栏显示快捷新建「+」」开关）。底部配置保存于本机 `localStorage`（`tianzi.mobile-bottom-nav.v2`）。
- **AI 智能整理（待办 / 小记 / 语音速记）：** 由 [`ai-organize.js`](./ai-organize.js) 与可选云函数 [`supabase/functions/ai-organize/index.ts`](./supabase/functions/ai-organize/index.ts) 提供一键 AI 整理能力。① **待办整理**：自动提炼清晰标题、识别日期/时刻排入日程、拆分多步子任务、推荐所属分组与重要标记，并支持一键撤销；② **小记整理**：优化正文排版、自动匹配/推荐已有标签（含移动端精简标签入口与已选标签胶囊条）、支持一键撤销与「转待办 ↗」；③ **语音速记联动**：松手直发小记/待办后可按配置在后台自动执行 AI 整理，并附带 Toast 撤销还原原文；④ **双通道切换**：在「设置 → AI 智能整理」中支持 **云端服务（推荐）**（经 `ai-organize` Edge Function 代理，支持通义千问极速/Plus、豆包、DeepSeek、智谱 GLM-4-Flash 与硅基流动免费模型，自动复用既有 `ALIYUN_ASR_API_KEY` / `ASR_API_KEY` Secrets）与 **本机直连**（自填各家 API Key，仅存本机 `localStorage`，绝不上传云端或进入 JSON 备份）。
- **长按悬浮实时语音卡片、松手直发与原地锁定听写（小记 / 待办）：** 在「小记」或「待办」页面长按底部中央 `+` 按钮（以及兜底新建按钮 `#mobile-note-add` / `#mobile-todo-add`，`≥340ms`）触发震动后，**在屏幕居中偏下黄金位弹出 L3 极简暖纸一体悬浮语音卡片（`#voice-capture-modal`，方案 A1-a）**；拾音由 [`voice-capture.js`](./voice-capture.js) 显式关闭回声消除与硬件降噪（`echoCancellation: false, noiseSuppression: false, autoGainControl: true`）以防安卓 WebView 切入 VoIP 低音量模式，豆包流式 2.0 模式下将 WebSocket 预建连与麦克风开启（`getUserMedia`）并行执行以缩短首字冷启动等待，底层采用 **独占 WebAudio `ScriptProcessorNode(2048)`（配静音 `<audio>` 保活防 WebView 静音帧、首尾死寂裁剪、流式自适应增益控制 AGC、自适应底噪跟踪、断线重连与音频重放缓冲、静音自动重连与 PCM 看门狗）+ `850ms` 无信号时先断 WebAudio 再独占降级 `MediaRecorder`**，并在流式鉴权失效时自动通过 `refreshAccessToken` 刷新会话重连（避免安卓 WebView 下同一原始麦克风流同时绑定 WebAudio 与 `MediaRecorder` 产生音轨抢占静音）：按住态与锁定态均全帧保留不丢轻声、在自然 `1.2s` 停顿实时上屏且单句放宽至 `14s / 22s`（带 `320ms` 重叠防腰斩词语），**识别文字直接呈现在无框暖纸卡面（配森林绿呼吸光标、自动增高并彻底隐藏滚动条、说话自动滚底跟随且顶部溢出柔淡渐隐）**。按住期间主卡下方固定 `52px` 槽位展示「左滑取消 / 上滑锁定」轻胶囊，支持三向手势：**松手直发**——收尾最后一句后直接落地保存为小记或待办（自动沿用当前标签筛选，待办同步运行本地中文日期正则预填截止时间），底部 `#284638` Toast 附带 `3.6s` **「编辑」** 轻按钮可随时点开补改；**上滑锁定**——主卡位置与体量零跳变，底栏切换为 `×` / 声波计时 / `⏸·▶` 紧凑图标行、开启防息屏 WakeLock，下方槽位原位变形为 **「再编辑」**（填入新建小记/待办抽屉继续编辑）与 **「一键发小记 / 一键建待办」**（直接落地保存并附 `3.6s`「编辑」Toast）双胶囊；**左滑**（或锁定态点 `×`）取消录入不产生任何草稿；短按 `<340ms` 保持原样打开常规新建抽屉。支持两种识别通道（在「设置 → 语音识别」自由切换，两模式均支持自定义常用词/热词纠偏）：① **云端服务（推荐，无浏览器跨域限制）**：已登录云端时调用 [`supabase/functions/transcribe/index.ts`](./supabase/functions/transcribe/index.ts)（经 Supabase JWT 鉴权，密钥托管在服务端 Supabase Secrets），可在设置下拉框内一键自由切换 **自动选择 / 火山引擎豆包流式 2.0（逐字实时，经同一 `transcribe` 云函数 WebSocket 代理转发至 `volc.seedasr.sauc.duration`，边说边逐字上屏并在停顿/松手时自动二遍精修标点，异常或断流自动无损降级至极速版 HTTP） / 火山引擎豆包录音文件 2.0 极速版（`volc.bigasr.auc_turbo`） / 阿里云百炼 `qwen3-asr-flash` / 硅基流动 `SenseVoiceSmall` / 硅基流动 `TeleSpeechASR`**；② **本机直连（自填 Key）**：支持在设置中选预设（阿里云百炼 / 火山引擎豆包极速版【同时兼容新版单 `X-Api-Key` 与旧版 `App ID + Access Token`】/ 硅基流动 / Groq / 自定义），各预设密钥按预设独立保存在当前设备 `localStorage`（`tianzi.voice-asr.v1`，切换服务互不覆盖），**绝不上传云端、绝不进入 JSON 备份**（若服务商接口拦截浏览器跨域 CORS，建议切回「云端服务」经 Supabase 中转）。
- **全局「暖纸森绿 · 贴底卡片极简风」抽屉与自定义选择器：** 设置（`#settings-modal`，含分段胶囊切换「云端服务 / 本机直连」、语音引擎/预设选择与 5 行纯白数据维护卡片）、历史版本（`#note-history-modal`）、云端账号与修改密码（`#auth-modal` / `#password-modal`）、知识库新建/分组/回收站（`#kb-create-modal` / `#kb-group-modal` / `#kb-trash-modal`）及小说弹窗（`#novel-dialog`）均统一为暖米灰 `#f5f4f0` 贴底抽屉（桌面端居中暖纸弹窗，支持抓手下拉关闭），所有下拉选项与删除/清理确认全部接入全局 Portal 底部选择抽屉（`#app-select-sheet-modal`）与应用内确认卡片（`#app-confirm-modal`），彻底告别安卓原生 `<select>` 与 `window.confirm` 系统弹窗。
- **多设备登录管理与超级管理员内测护栏：** 登录后在账号弹窗（`#auth-modal`）可查看当前账号的已登录设备列表、活跃时间与实时同步状态，支持点击刷新、通过 `#device-rename-modal` 为设备自定义备注名，以及单设备远程退出（调用 `public.revoke_user_device_session` 标记吊销、清理会话并通过 Realtime 触发目标设备自动清空本机缓存退回本机模式）。面向内测与多账号场景，设置面板内新增仅超级管理员（`public.app_admins` 白名单）可见的「**超级管理员控制台**」（查看 Supabase 500MB 免费数据库占用进度条与超额处理指引、已注册/已使用账号统计与各账号容量明细，以及内测护栏状态）；普通内测账号在云端语音中自动降级为免费模型（拒绝收费豆包流式/阿里云）、前端拦截本地图片/音频上传与 Base64 粘贴，并由数据库触发器 `entries_storage_guard_trg` 兜底拦截 Base64 媒体与单条超过 `512KB` 的写入。
- **备份：** 网页可导出 JSON，包含记录、小记标签和切换到云端前的本机记录快照。请定期下载并安全保存备份。

## 数据完整性与隐私

- **知识库** 折叠块标题与详情分开保存，旧版详情原样保留，可搜索、复制及撤销。已经被旧版覆盖的文字无法自动还原。分屏逐篇保存，切到后台时立即尝试提交未发出的修改。多列并排卡片行（如每行多张账号卡）在复制整行或复制页面时会为每张卡片生成独立 ID，存量含重复卡片 ID 的页面在下次打开或同步时自动无损补齐唯一 ID（保留全部已有文字与旧字段），避免多选串行或编辑错位。
- **登录与同步** 所有模块共用的记录按 ID 分页核对总数。读取到一半失败时保留本机记录，见到“云端读取不完整”请用设置中的立即同步重试。待同步数量尚未清零或提示本机写入失败时，请勿清除缓存或直接退出账号。导出全局或单库 JSON 时会尝试重新检查云端，失败后可确认仅导出本机缓存（scope 为 cache）。本机存储仍有容量上限，导出后请妥善保存。
- **小记转换与双向关联** 小记与待办列表卡片均保持极简（不叠加额外关联角标），双向关联与溯源收敛于编辑弹窗、极简暖纸抽屉与文档详情底部：原「转为知识库」统一收口为 **「关联知识库」**（覆盖移动端 C4 变形顶栏、小记 `···` 菜单与编辑抽屉按钮，文案统一为「关联知识库」无数量后缀），打开「关联知识库文档」抽屉 `#note-kb-link-modal`（顶部固定新建入口槽、列表区独立滚动，移动端适配软键盘限高与 `16px` 防缩放输入框）可实时检索已有文档建立纯双向关联（写入 `note.data.linkedDocIds`，不改原正文），或点击新建入口切换极简新建卡片并按需勾选「同时将小记内容填入正文」（本地记忆 `tianzi.note-kb-link-fill-body.v1`，默认不勾选，仅建空白文档并双向关联；勾选时写入小记正文与 `fromNoteId`）；知识库文档底部提供可折叠 **`关联小记（N）`** 区块（直接提供「复制原文」「跳转到小记」及按需「＋ 插入正文」追加至末尾）。小记编辑弹窗展示已关联的待办/知识库胶囊（点击直达高亮），待办编辑弹窗/抽屉顶部展示「来自小记」原文摘要条（移动端单击已有待办卡片打开抽屉不再自动弹软键盘，方便先看备注/勾子任务，点输入框再弹键盘；新建待办或 `··· → 编辑` 仍自动聚焦），点击弹出全局 L3 只读「来源小记」预览弹窗（支持复制原文与跳转高亮原小记）。转为待办时，显式清单/列表自动拆分子待办，普通多行纯文本默认首行作标题、完整原文写入备注（弹窗提供可选「按行拆分子待办」开关），自动继承自定义标签（过滤「随笔」「草稿」）、通过纯本地正则识别常见中文日期时间给出可取消的建议胶囊并带防重复提醒。待办标题或子项超长时，原始各行文本同时保留在备注中。若超过 4,000 字符备注上限，或转为待办、文档时未能保存和上传，保留原小记，即使此前勾选过转换后删除。
- **网页预览** 小记和知识库共用“设置 → 网页预览”，仅在本机生效。默认“智能获取”优先用剪贴板标题和缓存，缺少有效标题时，按 HTTPS 主机与路径规则识别首页、常见文章、哔哩哔哩视频、知乎问答等并尝试自动补全。“始终询问”在切换网页名称或卡片、需要查询时先确认。“关闭”不再请求新预览。带参数、片段、凭据、IP 或明显本地地址的链接不请求预览。获取时完整网址会交给 Iframely，预览图可能从外站加载。规则无法识别所有私人路径，处理私密资料前请关闭此功能。已存图片和主动打开链接仍可能联网。
- **账号卡密码与 2FA** 账号卡密码与 2FA 密钥均采用直接明文存储与行内直编，打开页面即可直接查看、编辑与一键「点击复制」（账号、密码、简介、2FA 密钥及自动生成的 2FA 验证码均支持一键点击复制；简介行与 2FA 行的「删除」按钮均位于「点击复制」左侧；卡片顶部与工具栏支持点击「＋ 2FA」新增 2FA 行，输入或粘贴 Base32 密钥、`otpauth://totp/...` 链接或带前缀片段后，下方自动实时识别并生成动态 TOTP 验证码与倒计时圆环，点击「编辑内容」弹窗也支持编辑）；输入后自动随页面保存到本机并正常云端同步（依托 HTTPS 传输、Supabase 私人账号登录与 RLS 行级隔离，非端到端零知识加密；正文全文搜索索引仍自动排除密码与 2FA 密钥字段）。
- **导出密码与 2FA 密钥** 全局与单库 JSON 默认不含账号卡密码与 2FA 密钥。所选范围有未删除的账号卡密码或 2FA 密钥时，弹窗会提供「本次包含账号卡密码与 2FA 密钥」复选框，每次默认不勾选；勾选后直接导出带 `-含明文密码.json` 后缀的明文备份，持有该文件的人能直接读取密码与 2FA 密钥。回收站和登录前快照中的密码与 2FA 密钥始终排除，正文里自行输入的敏感内容无法过滤。
- 兼容原 entries.data，无需 SQL、账号配置或 APK 变更。回归测试可用 Node.js 24、Playwright 和 Chromium（Windows 默认 Edge）运行 node tests/integrity.mjs，测试使用模拟账号和独立浏览器上下文。

## 网页运行与发布

### 本机预览

在项目根目录打开 PowerShell，运行：

```powershell
python -m http.server 8000
```

保持该窗口运行，并在同一台电脑的浏览器打开 <http://127.0.0.1:8000/>。停止预览时回到 PowerShell 按 `Ctrl+C`。若电脑未安装 Python，可用其他能提供静态文件服务的工具预览。

### 多 AI / 多对话并行开发（方案 C 混合自动隔离）

如需同时使用多个 AI（如 Antigravity、Claude Code、Cursor、Codex 等）或多个并行对话修改不同板块，项目内置混合自动隔离机制与脚本 [`scripts/wt.ps1`](./scripts/wt.ps1)（隔离工作区默认创建在被 `.gitignore` 忽略的 `.worktrees/<任务名>` 下，不污染 `main` 与线上站点；若需外置目录可加 `-External`）：

```powershell
# 1. 手动或由 AI 自动创建专属隔离工作区与分支（自动分配 8001+ 预览端口并写入 .wt-port / .wt-meta.json）
.\scripts\wt.ps1 new todos-ui

# 2. 查看全部隔离工作区、分支、端口、交接单及 main 合并互斥锁状态
.\scripts\wt.ps1 list

# 3. 合并入 main 前后加锁/解锁（由 AI 合并 SOP 自动调用，防止多对话同时写 main）
.\scripts\wt.ps1 lock -Branch feat/todos-ui
.\scripts\wt.ps1 unlock

# 4. 合入上线后清理已完成的工作区与本地分支（合并上线 SOP 也会自动执行）
.\scripts\wt.ps1 clean todos-ui
```

- **单 AI 零开销 + 并行自动隔离**：日常单个 AI 改小需求时，直接在主目录 `main` 改动；当你在主目录提到 `并行 / 隔离`，或当前 `.worktrees/` 中已有其他活跃并行任务、或 `main` 存在其他会话的未提交改动时，AI 会依据 [`AGENTS.md`](./AGENTS.md)（并附 `CLAUDE.md`、`GEMINI.md`、`.cursor/rules/tianzi-agents.mdc`、`.github/copilot-instructions.md` 跨 AI 入口）自动生成本对话独享的 `.worktrees/<slug>` 与 `--no-track` 分支，全部读写和 Git 操作限定在该目录内，暂不改 `README.md` / `开发者须知/*` / `?v=`，仅将变更摘要与 Bug 复盘草稿写入 [`docs/pending/`](./docs/pending/README.md) 下的分支交接单并推至自身远程分支。
- **原生 Worktree 无缝兼容**：在 Antigravity 新建对话时直接点选内置 **`Worktree`** 选项也会自动命中上述分支隔离规则（若以 detached HEAD 启动会自动切出命名分支），验收后回主目录 `main` 对话一句 **`合并 <分支名>`** 即可走同一套加锁上线流程，且 `wt.ps1 clean` 默认保护外部 IDE 托管的 Worktree 目录不被误删。
- **快速预览与批量收口**：在任意并行 Worktree 中**默认自动开启 `快速模式`**（除非明确强调不用/关闭）；在主目录 `main` 中可通过 **`快速模式` / `预览模式` / `快速预览模式` / `快速预演模式`** 手动开启。遇 UI/交互类需求会先在被 `.gitignore` 忽略的 `.preview/<slug>-v1.html` 构建独立可交互预演沙盒（每次迭代递增版本号为 `<slug>-v2.html`、`<slug>-v3.html` 等而非覆盖旧版；内置 **预设方案切换 + 4–5 维度自由混搭开关 + 一键直达测试场景与自动交互/动效演示【含自动滑动、模拟点击弹出与过渡动画】 + 右下角精简方案对比卡**），选定方案后再快速落地调试（暂不写文档与提交）；多个并行 Worktree 均调满意后无需逐个 `同步`，直接新开主目录 `main` 对话一句 **`批量合并`** / **`同步当前所有 worktree`**——AI 会先扫描全部有改动的 Worktree、标出语法异常或疑似半成品并请你选定确认，随后经 `.git/tz-merge.lock` 原子互斥锁依次提交合入 `main`，**一次性**完成文档归档、Bug 复盘、刷新 `?v=` 与 `version.json`、校验并推送发布至 `https://2633310.xyz/`，最后自动清理临时隔离目录与释放合并锁。单分支仍支持 **`合并上线`** / **`合并 <分支名>`**。

### GitHub Pages 正式网站

- 正式域名：<https://2633310.xyz>
- 当前 Pages 发布源：GitHub 仓库 `main` 分支的根目录 `/(root)`。
- 网站入口 `index.html`、`overlay-store.js`、`app.js`、`daily.js`、`ai-organize.js`、`note-tag-search.js`、`knowledge.js`、`kb-atoms.js`、`kb-cards.js`、`kb-totp.js`、`kb-pickers.js`、`link-rich.js`、`voice-capture.js`、`record-integrity.js`、`styles.css`、`config.js`、`manifest.webmanifest` 和图标等静态资源应保持在发布目录中。资源链接采用相对路径，以兼容 GitHub Pages 项目路径。
- 更新网站：修改项目文件后，将变更提交到 GitHub 的 `main` 分支；Pages 完成部署后检查正式域名。若通过 GitHub 网页上传文件，请上传文件本身至仓库根目录，避免多套一层文件夹。
- 域名 DNS 由 Spaceship 当前名称服务器 `launch1.spaceship.net`、`launch2.spaceship.net` 管理。根域名使用 GitHub Pages 的四条 A 记录；`www` 使用指向 `tubaiagain.github.io` 的 CNAME。不要为网站发布随意更换名称服务器，也不要删除无关的 MX、TXT 等邮箱记录。
- 在 GitHub Pages 开启 **Enforce HTTPS**。改域名、发布分支或发布目录时，也要核对 Supabase Auth 的 Site URL 与 Redirect URLs。

## 安卓外壳

安卓项目位于 [`android-app/`](./android-app/)。它是联网加载 `https://2633310.xyz/` 的 Android WebView 外壳（当前 `versionCode = 4`、`versionName = "1.3"`），不把网页文件打包进 APK。它启用 JavaScript、DOM 存储与 `mediaPlaybackRequiresUserGesture = false`（确保静音保活 `<audio>` 在长按语音采集期间正常播放），以便网站运行、语音稳定采集和保存 Supabase 登录会话；外部网址会交给系统浏览器打开；清单声明 `INTERNET`、`REQUEST_INSTALL_PACKAGES`、`RECORD_AUDIO`、`MODIFY_AUDIO_SETTINGS` 与 `PACKAGE_USAGE_STATS` 权限（含 `<queries>` 主启动器应用查询，麦克风硬件设为 `required="false"`），并在 `WebChromeClient.onPermissionRequest` 中仅对 `https://2633310.xyz` / `https://www.2633310.xyz` 放行 `RESOURCE_AUDIO_CAPTURE` 录音权限（联动运行时动态权限申请），通过 `TianziAndroid` 桥接额外提供 `hasMicPermission()`、`requestMicPermission()`、`hapticTick()`、`hasUsageStatsPermission()`、`openUsageStatsSettings()` 与 `getAppUsageForDate(dateYmd)` 以支持小记/待办长按语音录入及「日常」模块按需读取手机应用使用时长；原生层启用透明状态栏与浅色状态栏图标（Edge-to-Edge，搭配 `#F5F4EF` 根背景与系统栏安全区留白），避免默认主题紫色遮挡；网页加载完成并调用 `TianziAndroid.enableNativeImeBridge()` 后，原生层仅保留系统栏（`systemBars`）内边距、不再在软键盘动画期间逐帧修改根容器 `paddingBottom` 缩放 `WebView`，而是通过 `WindowInsetsAnimationCompat.Callback`（`onPrepare` 记录动画前键盘可见态防方向误判，`onStart` 透传真实 `animation.durationMillis`，`onProgress` 按 VSYNC 零阻塞直推原始 `imeBottom`、`sysBottom`、`elapsedMs` 与 `durationMillis` 并跳过冗余 `imeBottom=0` 首帧，配合 `onEnd` 与非动画态 `OnApplyWindowInsetsListener`）推送至 `window.__tzNativeIme`，交由前端 120Hz `rAF` 状态机驱动小记/待办底部抽屉以纯 GPU `translate3d` 与软键盘平滑同步升降（网页端同时兼容已安装 `v1.1` APK；旧版网页或未握手前自动安全回退至动画结束后的系统内边距）；同时注入 `TianziAndroid` 桥接并配置 `REQUEST_INSTALL_PACKAGES` 与 `FileProvider`，支持在“设置 → 检查更新”中检测到新版 `androidVersionCode` 时通过系统 `DownloadManager` 自动下载并调起安装包更新。

- 正常网页内容更新只需发布网站，已安装的 APK 下次联网打开会读取线上版本，无须为网页改动重做 APK。
- 安卓外壳本身（例如启动地址、原生配置、麦克风权限或桥接方法）变化时，需要重新构建并覆盖安装调试 APK（构建后同步复制到 `downloads/tianzi-latest.apk` 并更新 `version.json` 即可支持应用内「设置 → 检查更新」一键覆盖安装；启用长按语音识别须安装 `v1.1` 及以上 APK，启用 120Hz 原生软键盘无阻塞直推桥接须安装 `v1.2` 及以上 APK，启用静音保活播放放行与「日常」手机娱乐应用时长桥接须安装 `v1.3` 及以上 APK 并在系统设置授予「使用情况访问权限」）。
- Supabase 登录、跨设备同步和读取线上网页都需要网络；离线时无法使用云端数据。
- 应用包名：`xyz.a2633310.tianzi`；最低 Android API 为 24（Android 7）。
- Android Studio 打开 `android-app/` 后，等待 Gradle Sync 完成，通过 **Build → Build APK(s)** 构建调试 APK。输出位置：`android-app/app/build/outputs/apk/debug/app-debug.apk`。
- 当前 APK 是由 Android Studio debug keystore 签名的个人安装版本，不是已发布到应用商店的正式发行包。要覆盖安装同一应用，签名必须一致；不要把签名 keystore 或密码提交到仓库。更换签名可能需要先卸载旧应用，卸载可能清除该外壳中的本地会话和缓存。

安卓 WebView 与手机浏览器是不同的本地存储空间。登录同一个 Supabase 账号后，云端记录会同步；仅保存在本机浏览器的未登录记录不会自动传到安卓外壳。

## Supabase 登录、同步与安全

云端使用 Supabase Auth、Postgres 和 Realtime。登录后应用从云端读取当前用户记录，保存和删除操作同步到云端；其他已登录设备通过 Realtime 更新，并在页面回到前台（`visibilitychange` / `focus` / `pageshow`）或恢复联网（`online`）时自动检查并重连 Realtime 频道、拉取最新数据。云端模式下启动时会先立即渲染 `localStorage` 中上次同步的本地缓存，待云端请求完成后静默刷新，避免启动瞬间计数显示为 0。数据库 RLS 策略按 `auth.uid()` 限制用户只能访问自己的行。

### 首次配置或更改数据库结构

1. 在 Supabase 创建项目。
2. 在 Supabase SQL Editor 执行 [`supabase/schema.sql`](./supabase/schema.sql)。它创建或更新 `entries`（含 `'daily'` 类型约束与 `entries_storage_guard_trg` 触发器）、`user_settings`、`user_devices`（多设备登录管理 + `revoke_user_device_session` RPC）、`app_admins`（超管白名单 + `is_app_admin` / `get_account_entitlements` / `get_db_storage_usage` RPC）、RLS 策略、索引及 Realtime 发布配置。已有 Supabase 项目在新增「日常」、登录设备管理或超管内测护栏后也必须重新执行此脚本，并在 SQL Editor 一次性写入本人超管邮箱（否则本人账号也会受内测免费模型与图片禁传限制）：
   ```sql
   insert into public.app_admins (email, note)
   values (lower('你的本人邮箱'), 'owner')
   on conflict (email) do nothing;
   ```
3. 在 Supabase Auth 中为自己创建或邀请登录账号，并按需要关闭公开注册。
4. 在 `config.js` 中填写 Supabase Project URL 与网页端 **publishable key**。该文件被网页加载，不能放管理员密钥。
5. 在 Supabase **Authentication → URL Configuration** 配置正式 **Site URL**（当前为 `https://2633310.xyz`），并允许正式域名作为 Redirect URL。若用 `www` 域名登录，也应配置对应网址；本机开发时按需保留 `http://127.0.0.1:8000/**` 和 `http://localhost:8000/**`。
6. 部署后分别在电脑浏览器、手机浏览器和安卓外壳登录同一账号，确认记录同步。
7. （可选）部署云端多引擎语音识别 Edge Function [`supabase/functions/transcribe/index.ts`](./supabase/functions/transcribe/index.ts)：在项目根目录登录 Supabase CLI 并关联项目后，按需配置以下任意一家或全部厂商的 Secrets（配完后即可在手机/电脑「设置 → 语音识别 → 云端识别引擎」中随时自由切换）：
   ```powershell
   # ① 阿里云百炼 Qwen3-ASR-Flash（推荐，同步 HTTP、单 Key）
   supabase secrets set ALIYUN_ASR_API_KEY="你的百炼DASHSCOPE_API_KEY"
   # 若百炼账号使用带 WorkspaceId 的专属域名，可额外覆盖：
   # supabase secrets set ALIYUN_ASR_API_URL="https://<WorkspaceId>.cn-beijing.maas.aliyuncs.com/compatible-mode/v1/chat/completions"

   # ② 火山引擎 · 豆包语音 2.0（同一密钥同时驱动「豆包流式 2.0 逐字实时」与「豆包录音文件 2.0 极速版」）
   npx supabase secrets set DOUBAO_ASR_API_KEY="你的豆包语音X-Api-Key" ASR_DEFAULT_PROVIDER="doubao"
   # 若控制台提供的是旧版 App ID + Access Token，则改设这两项：
   # npx supabase secrets set DOUBAO_ASR_APP_ID="你的APP_ID" DOUBAO_ASR_ACCESS_TOKEN="你的AccessToken" ASR_DEFAULT_PROVIDER="doubao"
   # 如需覆盖默认 Resource ID（极速版默认 volc.bigasr.auc_turbo；流式 2.0 默认 volc.seedasr.sauc.duration）：
   # npx supabase secrets set DOUBAO_ASR_RESOURCE_ID="volc.bigasr.auc_turbo" DOUBAO_STREAM_RESOURCE_ID="volc.seedasr.sauc.duration"

   # ③ 硅基流动 / 通用 OpenAI 兼容（向后兼容旧配置）
   npx supabase secrets set ASR_API_KEY="你的硅基流动Key" ASR_API_URL="https://api.siliconflow.cn/v1/audio/transcriptions" ASR_MODEL="FunAudioLLM/SenseVoiceSmall"

   # 可选：指定「自动选择」时的默认引擎（aliyun / doubao / siliconflow / siliconflow_tele）
   # npx supabase secrets set ASR_DEFAULT_PROVIDER="doubao"
   # 可选：指定非超管内测账号的默认免费模型（siliconflow / siliconflow_tele）及额外收费语音白名单
   # npx supabase secrets set ASR_FREE_DEFAULT_PROVIDER="siliconflow_tele"
   # npx supabase secrets set VOICE_PAID_ALLOWLIST="owner@example.com"

   # 部署 Edge Function（函数内部已通过 supabase.auth.getUser() 严格校验登录态，加 --no-verify-jwt 兼容新版 publishable key 与 WebSocket 握手）
   npx supabase functions deploy transcribe --no-verify-jwt
   ```
   部署完成后，所有已登录同一账号的设备默认即可经由云端无跨域限制地自由切换阿里云与豆包（手机端无需填写密钥）；若暂未部署 Edge Function，也可在应用内「设置 → 语音识别」切换为「本机直连」（注：豆包官方接口一般不允许浏览器直接跨域，推荐使用云端服务中转）。
8. （可选）部署云端 AI 智能整理 Edge Function [`supabase/functions/ai-organize/index.ts`](./supabase/functions/ai-organize/index.ts)：支持阿里云百炼（通义千问极速 / Plus）、豆包、DeepSeek、智谱 GLM-4-Flash 与硅基流动免费模型，未单独配置 `ALIYUN_AI_API_KEY` / `SILICONFLOW_AI_API_KEY` 时会自动复用已有的 `ALIYUN_ASR_API_KEY` / `ASR_API_KEY` Secrets；部署命令：
   ```powershell
   npx supabase functions deploy ai-organize --no-verify-jwt
   ```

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
| `kind` | 业务类型：`knowledge`、`notes`、`skills`、`assets`、`novels`、`todos`、`daily` |
| `title`、`content` | 标题与正文 |
| `tags` | 标签数组 |
| `data` | 各模块扩展字段（JSONB） |
| `created_at`、`updated_at` | 创建和更新时间 |

技能进度、财产分类/估值/币种、知识库页面结构，以及小说结构等模块字段保存在 `data` 中。知识库（`kind = 'knowledge'`）由 [`knowledge.js`](./knowledge.js) 提供 Notion 风格三态工作区（通过 `data.entityType` 区分知识库容器实体 `kb`、知识库分组实体 `kb_group` 与普通文档实体 `doc`：知识库容器实体同时承载单库专属首页的扉页封面、自由前言 `data.preface` 与首页偏好 `data.homeConfig`【`prefixMode` / `landingMode` / `sidebarAutoCollapse` / `showPreface`】且不计入文档总数，分组折叠态与移动端大厅视图/Tab 偏好持久化于本机 `localStorage`：`tianzi.kb-mobile-view-mode.v1`、`tianzi.kb-mobile-home-tab.v1`；支持无分组态平铺与有分组态可折叠分组渐进切换、置顶 `isPinned` 与分组 `groupId` 解耦、内联新建/重命名/确认解散分组（仅将组内库 `groupId` 置空，绝不删库）、卡片/列表 `⋯` 菜单移动到分组与基于 Pointer Events 的 `≥5px` 阈值跨分组/组内/分组排序拖拽；点击「＋ 新建知识库」先通过弹窗完成命名、图标、所属分组与简介填写再落库，取消/关闭不产生脏数据；普通文档预留 `data.deleteType` 标记独立删除 `'deleted_alone'` 或随库删除 `'deleted_with_kb'` 并支持旧数据自动平滑迁移；**知识库首页/全局模式**保留左侧 `200px` 主导航并展示全局搜索、最近访问与全部知识库卡片/列表视图；**单库聚焦模式**自动收起主导航并通过避开 `38px` 顶栏的左边缘 `7px` 热区停留 `200ms` 悬停 Overlay 唤出（移动端/纯触控设备禁用该左边缘悬停热区；抽屉展开后鼠标向右离开抽屉 `24px`、移出视口、失焦或点击侧栏外任意区域立即自动收回），展示 `250px` 单库目录边栏（浏览单库首页时默认自动收起左树而不覆盖普通文档侧栏偏好）与 `38px` `← 知识库 / [库图标] [库名]` 顶部栏（仅 `← 知识库` 可点击返回大厅，库图标与库名为纯静态展示），非激活分屏顶栏按钮支持单击同时激活分屏并直接触发功能；支持自适应页签路径 Tooltip（短路径保持单行，超长自动切换双行且次行常规字重不加粗、每级父目录独立截断）、页签长标题自动省略同时始终保留右侧关闭按钮 `×`，以及右侧按文档内相对标题层级映射刻度线宽度（`14/10/7/5px`、居中于正文安全走廊与滚动条之间）的悬停/零闪动平滑停靠（`196px`，`< 560px` 极窄分屏自动保护仅悬停，取消固定带防回弹冷却锁）迷你大纲，以及无限嵌套页面树（`data.parentId`、`data.sortOrder`，支持 `Cmd/Ctrl+点击` 切换多选与 `Shift+点击` 连续多选、按 `Esc` 或点击侧栏空白处清空、多选超过 2 项时底部出现批量操作栏进行批量移动/批量加标签/批量移入回收站，以及带数量角标的批量拖拽排序/嵌套）、收藏星标（`data.favorite`）、封面/图标、字体与全宽切换、Obsidian 风格递归二叉树多标签页分屏工作区（单面板及首页保持无顶栏与无边框极简视图，多面板时显示标签栏与激活边框；支持左右/上下无限嵌套拆分并约束横向分屏最小宽度 `300px`、`< 380px` 窄屏顶栏自动将阅读模式与收藏收纳进 `⋯` 菜单、正文与表格防裁切折行及独立横向滚动、激活面板隔离、标签拖拽停靠与自动坍缩、分割线拖拽调比与双击 50% 均分、以及多面板联动滚动）、块级编辑器（`data.blocks`，支持可折叠标题 `H1`–`H3` 与折叠块整棵子树拖拽/复制/剪切/跨页移动、拖拽临时单行幽灵卡片与数量角标、自定义 JSON + 标准 Markdown 双格式剪贴板、卡片式布局组件【信息卡 · 封面卡 · 导航卡 · 音频卡 · 账号卡（明文直编账号/密码/简介/2FA 密钥，全行支持一键点击复制，新增 2FA 自动附带 RFC 6238 实时动态验证码识别器与倒计时圆环）】与多列并排网格拖拽调比、原子组件与自适应工具栏系统（[`kb-atoms.js`](./kb-atoms.js)：内置 **容器**【`N=1/2/3/4` 自动列网及 `2×2`/`4×1`/`1×4` 切换、平铺网格与堆叠金字塔双模式、最多 2 层嵌套】、**基础元卡片**【标题/正文空槽自动折叠、左/居中对齐、常规/浅底/高亮语义态、金字塔被动梯形变形】、**连接开关**【容器内 `→/↓` 流向与 `⟲` 反馈闭环、容器间 `↓` 开关、窄屏自动转纵排 `↓`】、**极简数据表格**【无竖线 `1px` 水平分割线、首列加粗】与 **比例分配条**【4 档色阶自动继承与分段图例】，配套 `theme-green` / `neutral-gray` / `mist-blue` / `warm-amber` / `soft-red` 5 套低饱和配色与静默 `+` / 吸顶常驻胶囊 / `/` 速记三态工具栏及多分屏焦点独占）、粘贴网页链接多形态展示【`网址` / `网页名称` / `自定义名称` / `卡片简介` 图文信息卡】与无损互转、列表、待办、提示块、引用、代码块、表格、图片、`/` 指令、Markdown 快捷输入、文字悬浮条、`[[` / `@` 双向链接与反向链接、右侧悬浮迷你大纲、`Cmd/Ctrl+K` 快速跳转、`Cmd/Ctrl+A` 整页全选、`Cmd/Ctrl+Z` / `Cmd/Ctrl+Shift+Z`（`Ctrl+Y`）块级撤销重做、跨块与表格跨行列选中删除、保留行内格式/标题层级/嵌套列表缩进与表格的富文本复制剪切粘贴，以及知识库回收箱 `data.trashedAt` / `data.deletedAt`），同时保持 `content` 同步为纯文本摘要，旧版纯文本知识库条目会自动无损转为段落块，无需数据库迁移。小说仍使用 `kind = 'novels'`，并由 `data.entityType` 区分 `book`、`volume`、`chapter` 和 `reference`；关联与顺序使用 `bookId`、`volumeId`、`sortOrder`，章节名称和卷范围等字段也存于 `data`。参考素材可记录文字或网址及大纲/章纲/灵感栏目。旧小说章节即使没有 `entityType` 也按章节读取，并可按旧作品名归入书架，不应在升级时删除正文。

小记标签配置保存在 `public.user_settings` 的 `note_tags` 数组中（默认内置「随笔」与「草稿」两个不可删除的默认标签），富文本小记会在 `data.richText` 标记为 `true` 并对 HTML 标签做安全过滤（支持保留行内网页链接 `a.tz-web-link` 及其多形态元数据；旧版纯文本小记按换行兼容渲染，无需执行额外的数据库结构迁移）。已有小记支持卡片右上角 `···` 菜单（复用待办圆角浮层，含 **`编辑`、`复制文本`、`查看历史版本`、`转为待办`、`转为知识库`、`移入回收箱`**）与编辑弹窗操作（转为知识库保留富文本与网页链接结构并自动解锁「卡片简介」形态；点击「移入回收箱」直接执行 `240ms` 折叠动画并写入 `data.trashedAt` 软删除移入小记回收箱，支持从小记页面右上角 `···`「回收箱」或设置弹窗恢复与彻底删除）；其中 **转为待办**（`parseNoteForTodo` + `convertNoteToTodo`）采用结构感知解析：包含显式有序/无序列表或待办清单勾选项（`[data-todo="1"]`）时自动拆分子待办并保留原勾选状态；普通多行纯文本默认不再误拆子待办（首行作标题、完整原文保留于备注，弹窗提供「按行拆分子待办」开关按需切换），自动继承自定义标签（过滤系统默认「随笔」「草稿」并按需匹配/创建全局待办标签），支持通过纯本地正则（`detectNoteDateSuggestion`）识别常见中文日期时间表达并给出可一键取消的建议胶囊，同时提供防重复关联提示与默认「保留原小记」（仍支持勾选转换后删除并记住偏好）；**转为知识库**（`convertNoteToKnowledge`）弹窗默认选中「待归档」（`parentId: ""`，大厅顶部「待归档」卡片可见），同时基于上次选择（`tianzi.note-to-kb-target.v1`）与标签/正文关键词（含中文双字重合）展示快捷推荐与全部知识库，并补齐变更序号与待同步标记。小记列表与待办列表卡片保持极简不增加来源/关联角标，双向溯源集中呈现于小记编辑弹窗（`#note-derived-links-field`）、待办编辑弹窗/移动端抽屉（`.todo-source-bar`）、知识库文档头部（`.kb-source-pill`）及共享 L3 只读「来源小记」预览弹窗（`#note-source-preview-modal`）。小记视图精简开关状态持久化于本机 `localStorage`：`tianzi.note-hide-tag-bar.v1` 与 `tianzi.note-hide-time.v1`。每次新建和修改快照保存在 `data.history` 中（保留首次建立记录及最近修改记录，同样无需数据库迁移）。侧栏主导航支持长按拖动调整排序（保存在当前设备 `localStorage`，拖动时锁定背景滚动且移动端侧栏层级高于底部悬浮按钮），左下角提供独立设置按钮（`⚙`），支持读取 [`version.json`](./version.json) 检查并更新版本、设置默认启动页面、立即同步云端、管理标签、打开小记回收箱、导出备份及清理本地缓存；移动端点击“本地空间”或设置按钮及关闭对应弹窗时，左侧目录保持展开。`entries` 与 `user_settings` 都启用 RLS 并加入 Supabase Realtime。

待办继续使用 `kind = 'todos'`：`data.entityType` 现统一由 `task`（任务）与全局 `tag`（标签，移除原 `listId` 清单隔离，支持 `data.pinned` 置顶）承担分类功能。任务标题与备注存于 `title`、`content`；多标签 ID 数组 `data.tagIds`（同步镜像标签名到 `entry.tags` 以支持搜索与可读性，并保留 `data.tagId = tagIds[0] || ""` 兼容旧字段）、优先级 `data.priority`（`0–3`）、完成时间 `data.completedAt`、状态、截止时间、提醒时间、子任务原始状态数组 `data.subtasks` 以及回收箱时间 `data.trashedAt` 均存于 `data`。首次加载及云端合并时会运行幂等迁移 `migrateTodoEntries()`：将旧自定义 `list`（不含 `inbox` / `收集箱`）转为全局 `tag`、合并同名重复标签并写入 `migratedAt` / `listMigratedAt` 防止后续删除标签时被复活，无需执行 Supabase SQL 迁移。视图偏好通过 `localStorage` 持久化：`tianzi.todo-status-filter.v1`（`pending / completed / all`）、`tianzi.todo-tag-filter.v1`、`tianzi.todo-sort.v1`、`tianzi.todo-view-mode.v1`、`tianzi.todo-hide-tag-bar.v1` 与 `tianzi.todo-hide-filter-bar.v1`；待办回收箱通过 `purgeExpiredTrashedTodos()` 在本地启动、云端同步后及打开回收箱时真实清理超过 30 天的已删除待办。总览只显示今日未完成任务。小记新增和任务完成先局部更新界面，再延后写入本机存储并在后台同步云端；页面关闭时会立即写入待保存的本机数据。若日后新增业务类型或变更表结构，仍须在 SQL Editor 重新执行 `supabase/schema.sql` 并遵循下方迁移说明。

新增或变更数据库结构时，先更新 `supabase/schema.sql`，再在 Supabase SQL Editor 执行相应 SQL，并在 README 记录执行步骤和兼容影响。不要只改线上数据库而不更新项目脚本。

## 后续 Agent 交接

开始改动前，先阅读本文件、`app.js`、`config.js`、`supabase/schema.sql` 和相关安卓实现。不要假设仓库里没有的服务、构建步骤或离线能力。完成会影响用户操作、发布、认证、数据结构、安卓行为或安全说明的改动时，同一变更必须同步更新本 README；具体规则见 [`AGENTS.md`](./AGENTS.md)。
