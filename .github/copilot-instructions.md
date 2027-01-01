# GitHub Copilot 项目协作入口

在执行任何代码修改、文档编辑或 Git 操作前，**必须先完整阅读根目录的 `AGENTS.md`**，并严格遵守其中的全部规范（单一规则源）。

## 核心防冲突硬性红线（摘要，完整细则见 `AGENTS.md`）

1. **开工先查分支**：每次开始任务前先执行 `git branch --show-current` 与 `git status --short`。
2. **非 `main` 分支自动进入「分支隔离模式」**：
   - **严禁**切回 `main`、合并进 `main`、推送到 `main` 或对公共分支执行 force-push。
   - **严禁**在功能分支上直接修改 `README.md`、`开发者须知/*`，也不要改 `index.html`/`app.js`/`knowledge.js` 里的 `?v=` 版本号或 `version.json`。
   - 将本分支的改动摘要、涉及文件及 Bug 复盘草稿写入 `docs/pending/<branch-slug>.md`（把分支名中的 `/` 替换为 `-`）。
   - 启动本地预览时读取当前目录 `.wt-port` 中的端口（若无则用 `8001–8099` 空闲端口），不要占用 `8000`。
   - 完成后仅显式暂存自己改动的文件与 `docs/pending/<branch-slug>.md`，提交并推送到当前远程分支 `origin <current-branch>`，并在回复末尾提醒用户验收后回主目录（`main`）说 `合并 <current-branch>`。
3. **在 `main` 分支上**：若发现与当前任务无关的未提交改动，先暂停并提醒用户；用户说 `合并 <branch>` 时按 `AGENTS.md` 中的串行合入 SOP 执行。
4. **UI / 浮层 / 安全红线**：严格遵守 `AGENTS.md` 中的视觉对齐规则、`OverlayStore` 5 级 `z-index` 管控与隐私凭据禁令。
