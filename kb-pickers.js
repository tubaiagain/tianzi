// Rich Icon Picker (Emoji + 1500+ Lucide Vector Icons + 64x64 Upload) & Cover Picker (16 Gradients/Patterns + Online Gallery + Local Upload)

export const ICON_THEME_COLORS = [
  { id: "ink", label: "墨黑", hex: "#37352f" },
  { id: "green", label: "森绿", hex: "#496c57" },
  { id: "blue", label: "湖蓝", hex: "#2383e2" },
  { id: "amber", label: "暖琥珀", hex: "#c88757" },
  { id: "purple", label: "暮紫", hex: "#9065b0" },
  { id: "red", label: "珊瑚红", hex: "#d44c47" }
];

export const KB_COVERS = {
  sage: { label: "森绿晨雾", css: "linear-gradient(135deg,#dce7da,#b9ccb7)" },
  amber: { label: "琥珀暖阳", css: "linear-gradient(135deg,#f3e1cf,#dec09f)" },
  slate: { label: "莫兰迪灰", css: "linear-gradient(135deg,#e2e5ea,#c5ccd6)" },
  rose: { label: "樱花粉雾", css: "linear-gradient(135deg,#f2dde0,#dfb8bf)" },
  ocean: { label: "静谧深海", css: "linear-gradient(135deg,#cde4f2,#8dbad8)" },
  aurora: { label: "极光薄荷", css: "linear-gradient(135deg,#d4f0e8,#96d6c6)" },
  violet: { label: "暮色紫罗兰", css: "linear-gradient(135deg,#e6dff3,#c2b1e3)" },
  sunset: { label: "珊瑚落日", css: "linear-gradient(135deg,#fbd8c9,#f0a48c)" },
  obsidian: { label: "曜石暗夜", css: "linear-gradient(135deg,#3a4149,#1f242a)" },
  terracotta: { label: "大地陶土", css: "linear-gradient(135deg,#ead3c5,#c99a82)" },
  dots: { label: "极简点阵", css: "radial-gradient(#c6cdc4 1.2px,#f7f8f5 1.2px) 0 0/14px 14px" },
  grid: { label: "方格坐标", css: "linear-gradient(#e7ebe5 1px,transparent 1px) 0 0/18px 18px,linear-gradient(90deg,#e7ebe5 1px,#fafbf9 1px) 0 0/18px 18px" },
  diagonal: { label: "斜纹肌理", css: "repeating-linear-gradient(45deg,#f4f6f2,#f4f6f2 8px,#e9eee6 8px,#e9eee6 9px)" },
  sageGrid: { label: "绿意网格", css: "linear-gradient(rgba(73,108,87,.12) 1px,transparent 1px) 0 0/20px 20px,linear-gradient(90deg,rgba(73,108,87,.12) 1px,#eef3ec 1px) 0 0/20px 20px" },
  sandDots: { label: "暖砂点阵", css: "radial-gradient(rgba(200,135,87,.35) 1.3px,#faf5ef 1.3px) 0 0/16px 16px" },
  blueGrid: { label: "蓝图细格", css: "linear-gradient(rgba(35,131,226,.12) 1px,transparent 1px) 0 0/16px 16px,linear-gradient(90deg,rgba(35,131,226,.12) 1px,#f3f8fd 1px) 0 0/16px 16px" }
};

// Curated Unsplash/Pexels high-res cover photos (instant, reliable) + live search keywords
export const CURATED_COVER_PHOTOS = [
  { url: "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1400&q=80", title: "山川湖泊", tags: "自然 风景 山水 湖泊 nature landscape mountain lake" },
  { url: "https://images.unsplash.com/photo-1470071459604-3b5ec3a7fe05?auto=format&fit=crop&w=1400&q=80", title: "晨雾森林", tags: "森林 自然 雾 绿 forest nature green mist" },
  { url: "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1400&q=80", title: "海浪沙滩", tags: "海洋 海滩 夏日 ocean sea beach" },
  { url: "https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1400&q=80", title: "星空雪山", tags: "星空 宇宙 夜晚 雪山 night stars galaxy mountain" },
  { url: "https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1400&q=80", title: "极简建筑", tags: "建筑 极简 办公 空间 architecture minimal office" },
  { url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1400&q=80", title: "现代几何大厦", tags: "建筑 城市 几何 architecture city glass" },
  { url: "https://images.unsplash.com/photo-1497215728101-856f4ea42174?auto=format&fit=crop&w=1400&q=80", title: "桌面办公", tags: "桌面 办公 书房 工作 desk workspace office" },
  { url: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?auto=format&fit=crop&w=1400&q=80", title: "静谧图书馆", tags: "阅读 书房 图书馆 知识 books library reading" },
  { url: "https://images.unsplash.com/photo-1557683316-973673baf926?auto=format&fit=crop&w=1400&q=80", title: "抽象流体渐变", tags: "抽象 艺术 渐变 abstract art gradient" },
  { url: "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?auto=format&fit=crop&w=1400&q=80", title: "柔和霓虹色彩", tags: "抽象 艺术 色彩 abstract color" },
  { url: "https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1400&q=80", title: "深空星云", tags: "星空 宇宙 星云 space nebula cosmos" },
  { url: "https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=80", title: "科技电路微光", tags: "科技 代码 电路 tech code circuit" }
];

// Searchable Emoji catalog (Chinese & English keywords)
export const EMOJI_CATALOG = [
  ["📄", "文档 页面 笔记 doc page file"], ["📝", "记录 写作 笔记 note write edit"], ["📚", "书籍 知识库 学习 books library"],
  ["📖", "阅读 书本 翻开 book read"], ["🗂️", "文件夹 归档 分类 folder archive"], ["📁", "目录 文件夹 folder"],
  ["📌", "置顶 图钉 标记 pin"], ["📍", "定位 坐标 location"], ["🔖", "书签 标记 bookmark"],
  ["🏷️", "标签 tag label"], ["💡", "灵感 想法 提示 idea lightbulb"], ["🧠", "思考 脑图 认知 brain mind"],
  ["✨", "闪光 亮点 魔法 sparkle"], ["🔥", "热门 重点 燃烧 fire hot"], ["⭐", "星标 收藏 重要 star"],
  ["🌟", "闪亮 精选 star glow"], ["✅", "完成 对勾 待办 check done"], ["☑️", "任务 清单 todo"],
  ["🚀", "发布 启动 火箭 rocket launch"], ["🎯", "目标 专注 target goal"], ["🧭", "指南 导航 compass guide"],
  ["⚡", "快速 效率 闪电 bolt fast"], ["🔍", "搜索 查找 search"], ["🔑", "关键 密钥 权限 key"],
  ["🔒", "隐私 安全 锁定 lock"], ["🛠️", "工具 设置 维护 tools"], ["⚙️", "设置 配置 gear settings"],
  ["💻", "电脑 开发 代码 laptop code"], ["🖥️", "桌面 显示器 desktop"], ["📱", "手机 移动 mobile"],
  ["🌐", "网络 网页 全球 web globe"], ["🔗", "链接 关联 link"], ["📊", "图表 数据 分析 chart data"],
  ["📈", "增长 趋势 上升 trend up"], ["💰", "财产 金融 资金 money finance"], ["🪙", "货币 硬币 coin"],
  ["🏠", "主页 家 空间 home"], ["🏢", "公司 建筑 组织 office"], ["🌱", "成长 萌芽 植物 plant grow"],
  ["🌿", "森绿 叶子 自然 leaf nature"], ["🌲", "森林 树 tree forest"], ["🌊", "海洋 波浪 ocean wave"],
  ["☀️", "晴天 太阳 温暖 sun"], ["🌙", "夜晚 月亮 moon night"], ["🌈", "彩虹 灵感 rainbow"],
  ["🎨", "设计 艺术 绘画 art design"], ["🎵", "音乐 旋律 music"], ["🎬", "影视 视频 video"],
  ["📷", "摄影 照片 camera photo"], ["🎮", "游戏 娱乐 game"], ["🧩", "模块 拼图 puzzle"],
  ["☕", "咖啡 休息 coffee"], ["🍵", "茶 静心 tea"], ["🍎", "苹果 水果 apple"],
  ["❤️", "喜欢 爱心 heart love"], ["👍", "点赞 认可 like"], ["🎉", "庆祝 完成 party"],
  ["⚠️", "警告 注意 warning"], ["❗", "重要 提醒 alert"], ["❓", "疑问 问题 question"],
  ["💬", "评论 对话 chat"], ["📅", "日程 日历 calendar"], ["⏰", "闹钟 提醒 clock time"],
  ["✍️", "手写 创作 write"], ["🧾", "账单 收据 receipt"], ["📦", "打包 项目 盒子 box package"]
];

// Built-in offline fallback Lucide SVG inner nodes (so icons render instantly even offline)
const FALLBACK_LUCIDE_NODES = {
  "file-text": [["path", { d: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" }], ["path", { d: "M14 2v4a2 2 0 0 0 2 2h4" }], ["path", { d: "M10 9H8" }], ["path", { d: "M16 13H8" }], ["path", { d: "M16 17H8" }]],
  "book-open": [["path", { d: "M12 7v14" }], ["path", { d: "M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" }]],
  "folder": [["path", { d: "M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z" }]],
  "sparkles": [["path", { d: "M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z" }]],
  "lightbulb": [["path", { d: "M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" }], ["path", { d: "M9 18h6" }], ["path", { d: "M10 22h4" }]],
  "rocket": [["path", { d: "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" }], ["path", { d: "m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" }]],
  "star": [["polygon", { points: "12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" }]],
  "heart": [["path", { d: "M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" }]],
  "code": [["polyline", { points: "16 18 22 12 16 6" }], ["polyline", { points: "8 6 2 12 8 18" }]],
  "terminal": [["polyline", { points: "4 17 10 11 4 5" }], ["line", { x1: "12", x2: "20", y1: "19", y2: "19" }]],
  "database": [["ellipse", { cx: "12", cy: "5", rx: "9", ry: "3" }], ["path", { d: "M3 5V19A9 3 0 0 0 21 19V5" }], ["path", { d: "M3 12A9 3 0 0 0 21 12" }]],
  "layers": [["polygon", { points: "12 2 2 7 12 12 22 7 12 2" }], ["polyline", { points: "2 17 12 22 22 17" }], ["polyline", { points: "2 12 12 17 22 12" }]],
  "compass": [["circle", { cx: "12", cy: "12", r: "10" }], ["polygon", { points: "16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" }]],
  "target": [["circle", { cx: "12", cy: "12", r: "10" }], ["circle", { cx: "12", cy: "12", r: "6" }], ["circle", { cx: "12", cy: "12", r: "2" }]],
  "zap": [["path", { d: "M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z" }]],
  "bookmark": [["path", { d: "m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" }]],
  "tag": [["path", { d: "M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" }], ["circle", { cx: "7.5", cy: "7.5", r: ".5", fill: "currentColor" }]],
  "calendar": [["path", { d: "M8 2v4" }], ["path", { d: "M16 2v4" }], ["rect", { width: "18", height: "18", x: "3", y: "4", rx: "2" }], ["path", { d: "M3 10h18" }]],
  "clock": [["circle", { cx: "12", cy: "12", r: "10" }], ["polyline", { points: "12 6 12 12 16 14" }]],
  "globe": [["circle", { cx: "12", cy: "12", r: "10" }], ["path", { d: "M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20" }], ["path", { d: "M2 12h20" }]],
  "home": [["path", { d: "M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" }], ["path", { d: "M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" }]],
  "palette": [["circle", { cx: "13.5", cy: "6.5", r: ".5", fill: "currentColor" }], ["circle", { cx: "17.5", cy: "10.5", r: ".5", fill: "currentColor" }], ["circle", { cx: "8.5", cy: "7.5", r: ".5", fill: "currentColor" }], ["circle", { cx: "6.5", cy: "12.5", r: ".5", fill: "currentColor" }], ["path", { d: "M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" }]],
  "cpu": [["rect", { width: "16", height: "16", x: "4", y: "4", rx: "2" }], ["rect", { width: "6", height: "6", x: "9", y: "9", rx: "1" }], ["path", { d: "M15 2v2" }], ["path", { d: "M15 20v2" }], ["path", { d: "M2 15h2" }], ["path", { d: "M2 9h2" }], ["path", { d: "M20 15h2" }], ["path", { d: "M20 9h2" }], ["path", { d: "M9 2v2" }], ["path", { d: "M9 20v2" }]],
  "shield": [["path", { d: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" }]]
};

let lucideNodesCache = { ...FALLBACK_LUCIDE_NODES };
let lucideLoadedAll = false;
let lucideLoadPromise = null;

export async function ensureAllLucideIcons() {
  if (lucideLoadedAll) return lucideNodesCache;
  if (lucideLoadPromise) return lucideLoadPromise;
  lucideLoadPromise = fetch("https://cdn.jsdelivr.net/npm/lucide-static@0.469.0/icon-nodes.json")
    .then((r) => (r.ok ? r.json() : null))
    .then((data) => {
      if (data && typeof data === "object") {
        lucideNodesCache = { ...FALLBACK_LUCIDE_NODES, ...data };
        lucideLoadedAll = true;
      }
      return lucideNodesCache;
    })
    .catch(() => lucideNodesCache);
  return lucideLoadPromise;
}

export function getLucideIconNames() {
  return Object.keys(lucideNodesCache);
}

export function renderLucideSvg(name, color = "#37352f", size = 18) {
  const nodes = lucideNodesCache[name] || FALLBACK_LUCIDE_NODES["file-text"];
  const inner = nodes.map(([tag, attrs]) => {
    const attrStr = Object.entries(attrs || {}).map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`).join(" ");
    return `<${tag} ${attrStr}/>`;
  }).join("");
  return `<svg class="kb-lucide-svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

export function renderPageIconHtml(page, { size = 16, fallback = "📄", className = "kb-icon-glyph" } = {}) {
  const icon = page?.data?.icon;
  if (icon?.type === "lucide" && icon.name) {
    return `<span class="${className} is-lucide">${renderLucideSvg(icon.name, icon.color || "#37352f", size)}</span>`;
  }
  if (icon?.type === "image" && icon.src) {
    return `<span class="${className} is-image"><img src="${String(icon.src).replace(/"/g, "&quot;")}" alt="" width="${size}" height="${size}" /></span>`;
  }
  const emoji = page?.data?.emoji || fallback;
  return `<span class="${className} is-emoji">${String(emoji).replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c])}</span>`;
}

export function compressFileTo64Icon(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext("2d");
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, 64, 64);
        const dataUrl = canvas.toDataURL("image/webp", 0.9);
        resolve(dataUrl.startsWith("data:image/webp") ? dataUrl : canvas.toDataURL("image/png"));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function compressFileToCoverImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("read failed"));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("decode failed"));
      img.onload = () => {
        const maxW = 1400;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export async function searchOnlineCovers(query = "") {
  const q = query.trim().toLowerCase();
  const localMatches = q
    ? CURATED_COVER_PHOTOS.filter((p) => `${p.title} ${p.tags}`.toLowerCase().includes(q))
    : CURATED_COVER_PHOTOS;
  if (!q) return localMatches;
  try {
    const res = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(query.trim())}&page_size=12`, {
      headers: { Accept: "application/json" }
    });
    if (res.ok) {
      const json = await res.json();
      const live = (json?.results || [])
        .filter((item) => item?.url && /^https:\/\//i.test(item.url))
        .map((item) => ({ url: item.url, thumb: item.thumbnail || item.url, title: item.title || query }));
      if (live.length) return [...localMatches, ...live].slice(0, 15);
    }
  } catch { /* fallback to curated */ }
  return localMatches.length ? localMatches : CURATED_COVER_PHOTOS.slice(0, 6);
}
