// 一次只在内存中拼接分页。不能用“少于请求行数”判断末页，服务端可能另有限额。
export async function readCompleteEntries(client, userId, pageSize = 300) {
  const rows = [];
  let total;
  do {
    const start = rows.length;
    const { data, error, count } = await client.from("entries")
      .select("*", { count: "exact" }).eq("user_id", userId)
      .order("id", { ascending: true }).range(start, start + pageSize - 1);
    if (error) throw error;
    if (!Array.isArray(data) || !Number.isSafeInteger(count) || count < 0 ||
        (total !== undefined && total !== count) || (!data.length && start < count)) {
      throw new Error("云端记录数量变化或分页不完整，请重试");
    }
    total = count;
    for (const row of data) {
      // PostgreSQL 的 UUID 排序与规范化小写 UUID 文本排序一致。
      if (!row.id || row.user_id !== userId || (rows.length && row.id <= rows.at(-1).id) || rows.length >= total) {
        throw new Error("云端分页校验失败，请重试");
      }
      rows.push(row);
    }
  } while (rows.length < total);
  return rows.sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
}

// 每个文档独立合并高频输入。销毁或永久删除时撤销尚未执行的保存。
export function createSaveScheduler(delay = 550) {
  const pending = new Map();
  function cancel(id) {
    clearTimeout(pending.get(id)?.timer);
    pending.delete(id);
  }
  function flush(id) {
    const job = pending.get(id);
    if (!job) return;
    cancel(id);
    job.save();
  }
  return {
    schedule(id, save, immediate = false) {
      cancel(id);
      if (immediate) return save();
      pending.set(id, { save, timer: setTimeout(() => flush(id), delay) });
    },
    cancel,
    flushAll() { [...pending.keys()].forEach(flush); },
    cancelAll() { [...pending.keys()].forEach(cancel); },
    has(id) { return pending.has(id); }
  };
}

// 上传、剪贴板和默认备份始终过滤密码。仅用户明确选择的单次备份可例外。
export function omitPasswords(key, value) {
  return key === "password" ? undefined : value;
}

// 仅识别当前未删除的账号卡，用于原地加密和限定备份范围。
export function backupPasswordCards(records) {
  const cards = new Set();
  function collect(card) {
    if (card?.cardStyle === "account" && (card.passwordBox || (typeof card.password === "string" && card.password))) {
      cards.add(card);
    }
  }
  for (const entry of records) {
    if (entry.kind !== "knowledge" || entry.data?.trashedAt || entry.data?.deletedAt != null || !Array.isArray(entry.data?.blocks)) continue;
    for (const block of entry.data.blocks) {
      if (block?.type === "card") collect(block);
      if (block?.type === "cardRow" && Array.isArray(block.columns)) block.columns.forEach(collect);
    }
  }
  return cards;
}

export function hasLegacyPassword(value) {
  if (!value || typeof value !== "object") return false;
  return Boolean(value.password) || Object.values(value).some(hasLegacyPassword);
}
