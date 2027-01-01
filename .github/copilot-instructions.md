# GitHub Copilot 项目协作入口

在执行任何代码修改、文档编辑或 Git 操作前，**必须先完整阅读根目录的 `AGENTS.md`**，并严格遵守其中的全部规范（单一规则源）。

## 核心防冲突硬性红线（方案 C 混合自动隔离摘要，完整细则见 `AGENTS.md`）

1. **开工先三查**：先检查 `git branch --show-current`、`git status --short` 及 `.worktrees/` 下是否已有其他活跃并行目录。
2. **何时自动进入隔离模式**：
   - 当前已在非 `main` 分支，**或**
   - 用户提到 `并行 / 隔离 / 多对话`，**或** `.worktrees/` 中已存在其他并行任务，**或** `main` 存在与本次无关的未提交改动（除非用户明确说 `直接改主干`）。
   - 若在主目录触发隔离：先运行 `.\scripts\wt.ps1 new <任务短名>` 生成本对话专属的 `.worktrees/<slug>`、分支与端口；**本对话后续全部文件读写限定在 `.worktrees/<slug>\...`，全部 Git 命令必须带 `git -C ".worktrees/<slug>"`，严禁改动主目录根目录文件或其他 `.worktrees/*`**。
   - 若主目录干净、无活跃 `.worktrees/` 且无并行触发：正常单 AI 直接在 `main` 改动。
3. **隔离模式硬性禁令**：
   - 开发期**严禁**碰 `main`，**严禁**直接修改 `README.md`、`开发者须知/*`、`?v=` 缓存版本号或 `version.json`。
   - 将变更摘要与 Bug 复盘草稿写入 `<WT_DIR>/docs/pending/<branch-slug>.md`，完成后仅推送到本分支 `origin <BRANCH>`，并提醒用户预览满意后直接回 **`合并上线`**（或 `合并 <BRANCH>`）。
4. **合并上线必须加锁**：执行 `合并上线` / `合并 <branch>` 时，先 `.\scripts\wt.ps1 lock -Branch <branch>` 获取互斥锁（被占用立即停止），串行合入 `main`、归档文档、刷 `?v=`、推 `main`、自动 `.\scripts\wt.ps1 clean <slug>`，最后务必 `.\scripts\wt.ps1 unlock`。
5. **UI / 浮层 / 安全红线**：严格遵守 `AGENTS.md` 中的视觉对齐规则、`OverlayStore` 5 级 `z-index` 管控与隐私凭据禁令。
