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

// 旧账号卡的密码只允许用户手动迁出。备份、复制及粘贴不能传播这个字段。
export function omitPasswords(key, value) {
  return key === "password" ? undefined : value;
}

export function hasLegacyPassword(value) {
  if (!value || typeof value !== "object") return false;
  return Boolean(value.password) || Object.values(value).some(hasLegacyPassword);
}
