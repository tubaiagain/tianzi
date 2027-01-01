# 功能分支待归档交接区（`docs/pending/`）

此目录用于 **多 AI / 多分支并行开发** 时避免冲突：

- 在非 `main` 分支（如 `feat/todos-ui`、`fix/kb-scroll`）开发时，AI **不要直接修改** `README.md` 或 `开发者须知/*`，而是将本分支的变更摘要与 Bug 复盘草稿写入本目录下的独立文件：
  - 命名规则：`docs/pending/<branch-slug>.md`（将分支名中的 `/` 替换为 `-`，例如 `docs/pending/feat-todos-ui.md`）。
- 当分支合入 `main` 时，由主干对话的 AI 将对应暂存文件的内容统一归档进 `README.md` 与 `开发者须知/*`（含强制 Bug 复盘门禁），随后使用 `git rm` 删除该暂存文件，保持 `main` 干净。

---

## 交接文件模板（复制到 `docs/pending/<branch-slug>.md`）

```markdown
# 分支交接：<branch-name>

## 所属模块
- [ ] 总览 / 公共底层
- [ ] 知识库
- [ ] 小记
- [ ] 其他模块（待办 / 小说 / 技能点 / 财产 / 安卓外壳 / 语音）

## 改动摘要
- **用户可见变化**：
  - （列出新增、调整或修复的功能点）
- **技术实现与涉及文件**：
  - `xxx.js`：...
  - `styles.css`：...

## Bug 复盘草稿（无 Bug 修复则写「无」）
- **现象**：
- **根因**：
- **修复与防错要点**：

## 合并与发布注意事项
- **需刷新 `?v=` 缓存版本号的资源**：（例如 `styles.css`、`app.js`、`knowledge.js`）
- **是否改动公共底层文件**（`overlay-store.js` / `record-integrity.js` / `supabase/schema.sql` / `index.html` 骨架）：否 / 是（说明）
- **是否需要额外上线操作**（Supabase SQL / Edge Function / 重打 APK）：否 / 是（说明）
```
