// 统一网页链接多形态数据模型、元数据异步抓取、快选条与悬停管理气泡（知识库 & 小记共享）
import { OverlayStore } from "./overlay-store.js?v=confirm-motion-1";

export const LINK_DISPLAY_MODES = ["url", "title", "custom", "card"];
const META_CACHE_KEY = "tianzi.link-meta-cache.v2";
const META_CACHE_MAX = 80;
const memMetaCache = new Map();
const inflightMetaRequests = new Map();

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function normalizeHttpUrl(raw = "") {
  const text = String(raw || "").trim();
  if (!text || /[\s\r\n]/.test(text)) return "";
  if (!/^https?:\/\//i.test(text)) return "";
  try {
    const u = new URL(text);
    if (u.protocol !== "http:" && u.protocol !== "https:") return "";
    if (!u.hostname || (!u.hostname.includes(".") && u.hostname !== "localhost")) return "";
    return u.href;
  } catch {
    return "";
  }
}

export function safeMediaUrl(raw = "") {
  const text = String(raw || "").trim();
  if (!text) return "";
  if (/^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon);base64,/i.test(text)) {
    return text;
  }
  try {
    const u = new URL(text);
    return (u.protocol === "http:" || u.protocol === "https:") ? u.href : "";
  } catch {
    return "";
  }
}

export function extractDomain(url = "") {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return String(url || "").replace(/^https?:\/\/(?:www\.)?/i, "").split(/[/?#]/)[0] || "";
  }
}

const KNOWN_SITE_NAMES = {
  "github.com": "GitHub",
  "gitlab.com": "GitLab",
  "gitee.com": "Gitee",
  "baidu.com": "百度",
  "google.com": "Google",
  "bing.com": "必应",
  "zhihu.com": "知乎",
  "bilibili.com": "哔哩哔哩",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "mp.weixin.qq.com": "微信公众号",
  "weixin.qq.com": "微信",
  "qq.com": "腾讯网",
  "weibo.com": "微博",
  "xiaohongshu.com": "小红书",
  "douyin.com": "抖音",
  "toutiao.com": "今日头条",
  "juejin.cn": "掘金",
  "csdn.net": "CSDN",
  "cnblogs.com": "博客园",
  "segmentfault.com": "SegmentFault",
  "v2ex.com": "V2EX",
  "douban.com": "豆瓣",
  "taobao.com": "淘宝",
  "tmall.com": "天猫",
  "jd.com": "京东",
  "163.com": "网易",
  "sina.com.cn": "新浪",
  "sohu.com": "搜狐",
  "notion.so": "Notion",
  "notion.site": "Notion",
  "figma.com": "Figma",
  "vercel.com": "Vercel",
  "netlify.com": "Netlify",
  "cloudflare.com": "Cloudflare",
  "supabase.com": "Supabase",
  "openai.com": "OpenAI",
  "chatgpt.com": "ChatGPT",
  "claude.ai": "Claude",
  "anthropic.com": "Anthropic",
  "gemini.google.com": "Gemini",
  "wikipedia.org": "维基百科",
  "reddit.com": "Reddit",
  "x.com": "X",
  "twitter.com": "X",
  "stackoverflow.com": "Stack Overflow",
  "npmjs.com": "npm",
  "pypi.org": "PyPI",
  "developer.mozilla.org": "MDN",
  "medium.com": "Medium",
  "substack.com": "Substack",
  "2633310.xyz": "天资",
  "localhost": "本地站点"
};

export function isUrlOrDomainLike(text = "", url = "") {
  const t = String(text || "").trim().toLowerCase();
  if (!t) return true;
  if (/^https?:\/\//i.test(t)) return true;
  const domain = extractDomain(url).toLowerCase();
  if (domain && (t === domain || t === `www.${domain}`)) return true;
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+(?::\d+)?(?:\/.*)?$/i.test(t);
}

/**
 * 过滤把 URL 末段 ID / 编号（如 BV1xx411c7mD、纯数字文章 ID）误当成网页标题的返回值。
 */
export function isLikelyBareIdTitle(text = "", url = "") {
  const t = String(text || "").trim();
  if (!t || /\s/.test(t) || !url) return false;
  try {
    const segs = new URL(url).pathname.split("/").filter(Boolean);
    const last = decodeURIComponent(segs[segs.length - 1] || "").replace(/\.[a-z0-9]{1,6}$/i, "");
    if (!last || t.toLowerCase() !== last.toLowerCase()) return false;
    return /^\d+$/.test(t) || /^(?=.*\d)[a-z0-9_-]{5,}$/i.test(t);
  } catch {
    return false;
  }
}

export function needsLinkTitleHydration(link) {
  if (!link?.url) return false;
  const title = String(link.siteTitle || "").trim();
  if (!title || isUrlOrDomainLike(title, link.url) || isLikelyBareIdTitle(title, link.url)) return true;
  return title.toLowerCase() === deriveSiteNameFromDomain(link.url).trim().toLowerCase();
}

export function deriveSiteNameFromDomain(url = "") {
  const host = extractDomain(url).toLowerCase();
  if (!host) return "网页链接";
  if (KNOWN_SITE_NAMES[host]) return KNOWN_SITE_NAMES[host];
  const parts = host.split(".").filter(Boolean);
  for (let i = 1; i < parts.length - 1; i += 1) {
    const parent = parts.slice(i).join(".");
    if (KNOWN_SITE_NAMES[parent]) return KNOWN_SITE_NAMES[parent];
  }
  const secondLevelSuffixes = new Set(["com", "net", "org", "edu", "gov", "co", "ac"]);
  let brand = parts[0] || host;
  if (parts.length >= 3 && secondLevelSuffixes.has(parts[parts.length - 2])) {
    brand = parts[parts.length - 3];
  } else if (parts.length >= 2) {
    brand = parts[parts.length - 2];
  }
  return brand ? brand.charAt(0).toUpperCase() + brand.slice(1) : "网页链接";
}

/**
 * 判断剪贴板内容是否为单条合法 URL 粘贴，并在地址栏复制附带单 <a> HTML 时提取网页标题。
 */
export function extractPastedLinkData(plainData = "", htmlData = "") {
  const plain = String(plainData || "").trim();
  const directUrl = normalizeHttpUrl(plain);
  if (directUrl) {
    if (!htmlData) return { url: directUrl, title: "" };
    if (htmlData.includes("data-kb-") || htmlData.includes("data-link-id")) return null;
    const doc = new DOMParser().parseFromString(htmlData, "text/html");
    if (!doc.body.querySelector("h1,h2,h3,h4,h5,h6,p,ul,ol,blockquote,pre,hr,table,img")) {
      const anchors = [...doc.body.querySelectorAll("a")];
      if (anchors.length <= 1) {
        const aText = anchors[0] ? (anchors[0].textContent || "").replace(/\u200B/g, "").trim() : "";
        const title = aText && !isUrlOrDomainLike(aText, directUrl) && !isLikelyBareIdTitle(aText, directUrl)
          ? aText.slice(0, 160)
          : "";
        return { url: directUrl, title };
      }
    }
    return null;
  }
  if (htmlData && !htmlData.includes("data-kb-") && !htmlData.includes("data-link-id")) {
    const doc = new DOMParser().parseFromString(htmlData, "text/html");
    const nonEmptyText = (doc.body.textContent || "").trim();
    const anchors = [...doc.body.querySelectorAll("a")];
    if (anchors.length === 1 && !doc.body.querySelector("h1,h2,h3,h4,h5,h6,ul,ol,blockquote,pre,hr,table,img")) {
      const aHref = normalizeHttpUrl(anchors[0].getAttribute("href") || "");
      const aText = (anchors[0].textContent || "").replace(/\u200B/g, "").trim();
      if (aHref && nonEmptyText === aText && normalizeHttpUrl(nonEmptyText) === aHref) {
        return { url: aHref, title: "" };
      }
    }
  }
  return null;
}

export function extractPastedSingleUrl(plainData = "", htmlData = "") {
  return extractPastedLinkData(plainData, htmlData)?.url || "";
}

export function normalizeDisplayMode(mode = "url", { allowCard = true } = {}) {
  const m = LINK_DISPLAY_MODES.includes(mode) ? mode : "url";
  if (!allowCard && m === "card") return "title";
  return m;
}

export function createWebLinkData(url, overrides = {}) {
  const normalizedUrl = normalizeHttpUrl(url) || String(url || "").trim();
  const cached = getCachedLinkMetadata(normalizedUrl);
  const mode = normalizeDisplayMode(overrides.displayMode || "url", { allowCard: true });
  return {
    id: overrides.id || crypto.randomUUID(),
    url: normalizedUrl,
    displayMode: mode,
    prevInlineMode: normalizeDisplayMode(overrides.prevInlineMode || (mode !== "card" ? mode : "title"), { allowCard: false }),
    customText: String(overrides.customText || "").trim(),
    siteTitle: String(overrides.siteTitle || cached?.siteTitle || "").trim(),
    description: String(overrides.description || cached?.description || "").trim(),
    favicon: safeMediaUrl(overrides.favicon || cached?.favicon || ""),
    coverImage: safeMediaUrl(overrides.coverImage || cached?.coverImage || "")
  };
}

export function getLinkDisplayLabel(link) {
  if (!link) return "";
  const siteName = deriveSiteNameFromDomain(link.url);
  const validTitle = link.siteTitle && !isUrlOrDomainLike(link.siteTitle, link.url) && !isLikelyBareIdTitle(link.siteTitle, link.url)
    ? link.siteTitle
    : "";
  if (link.displayMode === "custom") {
    return link.customText || validTitle || siteName;
  }
  if (link.displayMode === "title" || link.displayMode === "card") {
    return validTitle || siteName;
  }
  return link.url || siteName;
}

export function readLinkDataFromElement(el) {
  if (!el) return null;
  const rawUrl = el.getAttribute("data-link-url") || el.getAttribute("href") || "";
  const url = normalizeHttpUrl(rawUrl);
  if (!url) return null;
  const mode = normalizeDisplayMode(el.getAttribute("data-display-mode") || "url", { allowCard: true });
  const fallbackText = (el.textContent || "").replace(/\u200B/g, "").trim();
  const customText = el.getAttribute("data-custom-text") || (mode === "custom" ? fallbackText : "");
  const siteTitle = el.getAttribute("data-site-title") || (mode === "title" && fallbackText !== url ? fallbackText : "");
  return createWebLinkData(url, {
    id: el.getAttribute("data-link-id") || crypto.randomUUID(),
    displayMode: mode,
    prevInlineMode: el.getAttribute("data-prev-mode") || undefined,
    customText,
    siteTitle,
    description: el.getAttribute("data-description") || "",
    favicon: el.getAttribute("data-favicon") || "",
    coverImage: el.getAttribute("data-cover-image") || ""
  });
}

export function renderInlineLinkInnerHtml(link) {
  const label = getLinkDisplayLabel(link);
  const showFavicon = link.displayMode !== "url";
  const favHtml = showFavicon
    ? (link.favicon
      ? `<span class="tz-link-icon" aria-hidden="true"><img class="tz-link-favicon" src="${esc(link.favicon)}" alt="" loading="lazy" /></span>`
      : `<span class="tz-link-icon is-fallback" aria-hidden="true"></span>`)
    : `<span class="tz-link-icon is-url" aria-hidden="true"></span>`;
  return `${favHtml}<span class="tz-link-label">${esc(label)}</span>`;
}

export function applyLinkDataToElement(el, link) {
  if (!el || !link) return;
  el.className = "tz-web-link";
  el.setAttribute("href", link.url);
  el.setAttribute("target", "_blank");
  el.setAttribute("rel", "noopener noreferrer");
  el.setAttribute("contenteditable", "false");
  el.setAttribute("data-link-id", link.id);
  el.setAttribute("data-link-url", link.url);
  el.setAttribute("data-display-mode", link.displayMode === "card" ? (link.prevInlineMode || "title") : link.displayMode);
  if (link.prevInlineMode) el.setAttribute("data-prev-mode", link.prevInlineMode);
  else el.removeAttribute("data-prev-mode");
  if (link.customText) el.setAttribute("data-custom-text", link.customText);
  else el.removeAttribute("data-custom-text");
  if (link.siteTitle) el.setAttribute("data-site-title", link.siteTitle);
  else el.removeAttribute("data-site-title");
  if (link.description) el.setAttribute("data-description", link.description);
  else el.removeAttribute("data-description");
  if (link.favicon) el.setAttribute("data-favicon", link.favicon);
  else el.removeAttribute("data-favicon");
  if (link.coverImage) el.setAttribute("data-cover-image", link.coverImage);
  else el.removeAttribute("data-cover-image");
  el.setAttribute("title", link.siteTitle ? `${link.siteTitle}\n${link.url}` : link.url);
  el.innerHTML = renderInlineLinkInnerHtml(link);
}

export function renderWebLinkHtml(link) {
  const attrs = [
    `href="${esc(link.url)}"`,
    `target="_blank"`,
    `rel="noopener noreferrer"`,
    `class="tz-web-link"`,
    `contenteditable="false"`,
    `data-link-id="${esc(link.id)}"`,
    `data-link-url="${esc(link.url)}"`,
    `data-display-mode="${esc(link.displayMode === "card" ? (link.prevInlineMode || "title") : link.displayMode)}"`
  ];
  if (link.prevInlineMode) attrs.push(`data-prev-mode="${esc(link.prevInlineMode)}"`);
  if (link.customText) attrs.push(`data-custom-text="${esc(link.customText)}"`);
  if (link.siteTitle) attrs.push(`data-site-title="${esc(link.siteTitle)}"`);
  if (link.description) attrs.push(`data-description="${esc(link.description)}"`);
  if (link.favicon) attrs.push(`data-favicon="${esc(link.favicon)}"`);
  if (link.coverImage) attrs.push(`data-cover-image="${esc(link.coverImage)}"`);
  const titleAttr = link.siteTitle ? `${link.siteTitle}\n${link.url}` : link.url;
  attrs.push(`title="${esc(titleAttr)}"`);
  return `<a ${attrs.join(" ")}>${renderInlineLinkInnerHtml(link)}</a>`;
}

/**
 * 清理并标准化现有 DOM 中的 <a> 网页链接节点（供 sanitizeInlineHtml 与 sanitizeNoteHtml 共用）。
 */
export function sanitizeAnchorElement(doc, anchorEl) {
  const href = normalizeHttpUrl(anchorEl.getAttribute("data-link-url") || anchorEl.getAttribute("href") || "");
  if (!href) return false;
  const isRich = anchorEl.classList.contains("tz-web-link") || anchorEl.hasAttribute("data-link-id") || anchorEl.hasAttribute("data-display-mode");
  if (!isRich) {
    // 普通外部链接保留安全属性，不强制改写旧手写超链接外观
    anchorEl.setAttribute("href", href);
    anchorEl.setAttribute("target", "_blank");
    anchorEl.setAttribute("rel", "noopener noreferrer");
    [...anchorEl.attributes].forEach((attr) => {
      if (!["href", "target", "rel"].includes(attr.name)) anchorEl.removeAttribute(attr.name);
    });
    return true;
  }
  const linkData = readLinkDataFromElement(anchorEl);
  if (!linkData) return false;
  applyLinkDataToElement(anchorEl, linkData);
  return true;
}

function readPersistentMetaCache() {
  try {
    const raw = JSON.parse(localStorage.getItem(META_CACHE_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

function writePersistentMetaCache(url, meta) {
  try {
    const store = readPersistentMetaCache();
    store[url] = { ...meta, cachedAt: Date.now() };
    const entries = Object.entries(store)
      .sort((a, b) => Number(b[1]?.cachedAt || 0) - Number(a[1]?.cachedAt || 0))
      .slice(0, META_CACHE_MAX);
    localStorage.setItem(META_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // 忽略 localStorage 配额异常
  }
}

export function getCachedLinkMetadata(url = "") {
  const norm = normalizeHttpUrl(url);
  if (!norm) return null;
  const isUsable = (m) => m && !m.failed && !isUrlOrDomainLike(m.siteTitle, norm) && !isLikelyBareIdTitle(m.siteTitle, norm);
  if (memMetaCache.has(norm)) {
    const m = memMetaCache.get(norm);
    if (isUsable(m)) return m;
  }
  const stored = readPersistentMetaCache()[norm];
  if (isUsable(stored) && (Date.now() - Number(stored.cachedAt || 0)) < 7 * 24 * 3600 * 1000) {
    memMetaCache.set(norm, stored);
    return stored;
  }
  return null;
}

function probeImageUrl(url, timeoutMs = 2600) {
  const safe = safeMediaUrl(url);
  if (!safe) return Promise.resolve("");
  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      img.src = "";
      resolve("");
    }, timeoutMs);
    img.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(img.naturalWidth > 0 ? safe : "");
    };
    img.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve("");
    };
    img.src = safe;
  });
}

async function fetchJsonWithTimeout(endpoint, timeoutMs = 4500) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function resolveUrlMaybe(raw = "", baseUrl = "") {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return "";
  try {
    const resolved = new URL(trimmed, baseUrl).href;
    return safeMediaUrl(resolved);
  } catch {
    return "";
  }
}

function sameBrandToken(a = "", b = "") {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
  const na = norm(a);
  const nb = norm(b);
  return Boolean(na && nb && na === nb);
}

function parseMetaFromHtmlString(html = "", baseUrl = "") {
  if (!html) return null;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const pickMeta = (selectors) => {
    for (const sel of selectors) {
      const val = doc.querySelector(sel)?.getAttribute("content")?.trim();
      if (val) return val;
    }
    return "";
  };
  const acceptCandidate = (val) => {
    const cleaned = String(val || "").replace(/\s+/g, " ").trim();
    return cleaned && !isUrlOrDomainLike(cleaned, baseUrl) && !isLikelyBareIdTitle(cleaned, baseUrl) ? cleaned : "";
  };
  const ogTitle = acceptCandidate(pickMeta([
    'meta[property="og:title"]',
    'meta[name="twitter:title"]',
    'meta[property="twitter:title"]'
  ]));
  const docTitle = acceptCandidate(doc.querySelector("title")?.textContent || "");
  const siteName = acceptCandidate(pickMeta([
    'meta[property="og:site_name"]',
    'meta[name="application-name"]'
  ]));
  const fallbackBrand = deriveSiteNameFromDomain(baseUrl);
  let title = ogTitle || docTitle;
  if (ogTitle && docTitle && docTitle.length > ogTitle.length && (sameBrandToken(ogTitle, siteName) || sameBrandToken(ogTitle, fallbackBrand))) {
    title = docTitle;
  }
  const hasPageTitle = Boolean(title);
  const description = pickMeta([
    'meta[property="og:description"]',
    'meta[name="description"]',
    'meta[name="twitter:description"]'
  ]);
  const rawImage = pickMeta([
    'meta[property="og:image"]',
    'meta[property="og:image:url"]',
    'meta[name="twitter:image"]',
    'meta[name="twitter:image:src"]'
  ]);
  const rawIcon = doc.querySelector('link[rel="apple-touch-icon"], link[rel="icon"], link[rel="shortcut icon"], link[rel*="icon"]')?.getAttribute("href") || "";
  return {
    siteTitle: title.slice(0, 160),
    siteName: siteName.slice(0, 80),
    hasPageTitle,
    description: description.slice(0, 320),
    favicon: resolveUrlMaybe(rawIcon, baseUrl),
    coverImage: resolveUrlMaybe(rawImage, baseUrl)
  };
}

/**
 * 异步抓取网页元数据（网页标题、简介、Favicon、封面图），支持超时控制、多通道回退、图片有效性探测与优雅降级。
 */
export function fetchLinkMetadata(url, { timeoutMs = 4000 } = {}) {
  const normalized = normalizeHttpUrl(url);
  if (!normalized) {
    return Promise.resolve({ siteTitle: "", hasPageTitle: false, description: "", favicon: "", coverImage: "", failed: true });
  }
  const cached = getCachedLinkMetadata(normalized);
  if (cached && cached.siteTitle) return Promise.resolve(cached);
  if (inflightMetaRequests.has(normalized)) return inflightMetaRequests.get(normalized);

  const task = (async () => {
    const fallbackName = deriveSiteNameFromDomain(normalized);
    let siteTitle = "";
    let siteName = "";
    let description = "";
    let rawFavicon = "";
    let rawCover = "";
    let hasSubPath = false;
    try {
      const parsedUrl = new URL(normalized);
      hasSubPath = parsedUrl.pathname.replace(/\/+$/, "").length > 0;
    } catch { /* ignore */ }

    const acceptTitle = (candidate) => {
      const cleaned = String(candidate || "").replace(/\s+/g, " ").trim().slice(0, 160);
      return cleaned && !isUrlOrDomainLike(cleaned, normalized) && !isLikelyBareIdTitle(cleaned, normalized) ? cleaned : "";
    };
    const isSiteOnlyTitle = (title, site) => (
      Boolean(title) && (sameBrandToken(title, site) || sameBrandToken(title, fallbackName))
    );
    const mergeCandidate = ({ title, site, desc, fav, cover }) => {
      const nextTitle = acceptTitle(title);
      const nextSite = acceptTitle(site);
      if (nextSite && !siteName) siteName = nextSite;
      if (nextTitle) {
        if (!siteTitle) {
          siteTitle = nextTitle;
        } else if (
          hasSubPath
          && isSiteOnlyTitle(siteTitle, siteName || nextSite)
          && !isSiteOnlyTitle(nextTitle, siteName || nextSite)
        ) {
          siteTitle = nextTitle;
        }
      }
      if (!description && desc) description = String(desc).replace(/\s+/g, " ").trim().slice(0, 320);
      if (!rawFavicon && fav) rawFavicon = safeMediaUrl(fav);
      if (!rawCover && cover) rawCover = safeMediaUrl(cover);
    };

    // 通道 0：同源页面直接抓取
    try {
      if (typeof location !== "undefined" && new URL(normalized).origin === location.origin) {
        const ctrl = new AbortController();
        const t = window.setTimeout(() => ctrl.abort(), 2500);
        const res = await fetch(normalized, { signal: ctrl.signal }).finally(() => clearTimeout(t));
        if (res.ok) {
          const parsed = parseMetaFromHtmlString(await res.text(), normalized);
          if (parsed) {
            mergeCandidate({
              title: parsed.siteTitle,
              site: parsed.siteName,
              desc: parsed.description,
              fav: parsed.favicon,
              cover: parsed.coverImage
            });
          }
        }
      }
    } catch { /* ignore */ }

    // 通道 1：站点官方 CORS API（维基百科词条）
    if (!siteTitle) {
      try {
        const u = new URL(normalized);
        if (/\.wikipedia\.org$/i.test(u.hostname) && /^\/wiki\/([^/?#]+)/i.test(u.pathname)) {
          const slug = u.pathname.match(/^\/wiki\/([^/?#]+)/i)[1];
          const wk = await fetchJsonWithTimeout(`${u.origin}/api/rest_v1/page/summary/${slug}`, Math.min(timeoutMs, 3000));
          if (wk?.title) {
            mergeCandidate({
              title: wk.title,
              site: "维基百科",
              desc: wk.extract || wk.description || "",
              cover: wk.thumbnail?.source || ""
            });
          }
        }
      } catch { /* ignore */ }
    }

    // 通道 2：Iframely Open API（支持 CORS，稳定返回网页真实标题与图标/封面）
    if (!siteTitle) {
      const ifr = await fetchJsonWithTimeout(`https://open.iframe.ly/api/iframely?url=${encodeURIComponent(normalized)}&origin=d`, timeoutMs);
      if (ifr && !ifr.error && !(Number(ifr.status) >= 400) && ifr.meta) {
        const icons = Array.isArray(ifr.links?.icon) ? ifr.links.icon : [];
        const thumbs = Array.isArray(ifr.links?.thumbnail) ? ifr.links.thumbnail : [];
        mergeCandidate({
          title: ifr.meta.title,
          site: ifr.meta.site,
          desc: ifr.meta.description,
          fav: icons[0]?.href || "",
          cover: thumbs[0]?.href || ""
        });
      }
    }

    // 通道 3：未拿到完整网页标题（或子页面仅返回站名）时并发回退 oEmbed / Microlink / Noembed / AllOrigins
    if (!siteTitle || (hasSubPath && isSiteOnlyTitle(siteTitle, siteName))) {
      const subTimeout = Math.min(timeoutMs, 3800);
      const [oe, ml, ne, ao] = await Promise.all([
        fetchJsonWithTimeout(`https://open.iframe.ly/api/oembed?url=${encodeURIComponent(normalized)}&origin=d`, subTimeout),
        fetchJsonWithTimeout(`https://api.microlink.io?url=${encodeURIComponent(normalized)}`, subTimeout),
        fetchJsonWithTimeout(`https://noembed.com/embed?url=${encodeURIComponent(normalized)}`, subTimeout),
        fetchJsonWithTimeout(`https://api.allorigins.win/get?url=${encodeURIComponent(normalized)}`, subTimeout)
      ]);
      if (ao?.contents) {
        const parsed = parseMetaFromHtmlString(ao.contents, normalized);
        if (parsed) {
          mergeCandidate({
            title: parsed.siteTitle,
            site: parsed.siteName,
            desc: parsed.description,
            fav: parsed.favicon,
            cover: parsed.coverImage
          });
        }
      }
      if (oe && !oe.error && !(Number(oe.status) >= 400)) {
        mergeCandidate({
          title: oe.title,
          site: oe.provider_name,
          desc: oe.description,
          cover: oe.thumbnail_url
        });
      }
      if (ml?.status === "success" && ml.data) {
        mergeCandidate({
          title: ml.data.title,
          site: ml.data.publisher,
          desc: ml.data.description,
          fav: ml.data.logo?.url,
          cover: ml.data.image?.url
        });
      }
      if (ne && !ne.error) {
        mergeCandidate({
          title: ne.title,
          site: ne.provider_name,
          cover: ne.thumbnail_url
        });
      }
    }

    // 仅在网络允许时探测常规 /favicon.ico 兜底（若不可达则置空，杜绝裂图）
    if (!rawFavicon) {
      try {
        const u = new URL(normalized);
        rawFavicon = `${u.origin}/favicon.ico`;
      } catch { /* ignore */ }
    }

    const [favicon, coverImage] = await Promise.all([
      rawFavicon ? probeImageUrl(rawFavicon, 2400) : Promise.resolve(""),
      rawCover ? probeImageUrl(rawCover, 2800) : Promise.resolve("")
    ]);

    const resolvedTitle = siteTitle || siteName || "";
    const result = {
      siteTitle: resolvedTitle,
      hasPageTitle: Boolean(siteTitle),
      description,
      favicon,
      coverImage,
      failed: !resolvedTitle
    };
    memMetaCache.set(normalized, result);
    if (!result.failed) {
      writePersistentMetaCache(normalized, result);
    }
    return result;
  })().finally(() => {
    inflightMetaRequests.delete(normalized);
  });

  inflightMetaRequests.set(normalized, task);
  return task;
}

// ============================================================
// 全局防裂图守卫（捕获任意阶段加载失败的 favicon / 卡片封面图）
// ============================================================
let brokenImageGuardBound = false;
export function bindGlobalBrokenImageGuard() {
  if (brokenImageGuardBound || typeof document === "undefined") return;
  brokenImageGuardBound = true;
  document.addEventListener("error", (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.classList.contains("tz-link-favicon")) {
      const wrap = img.closest(".tz-link-icon");
      img.remove();
      if (wrap) wrap.classList.add("is-fallback");
      return;
    }
    if (img.classList.contains("kb-info-web-favicon")) {
      const iconBtn = img.closest(".kb-info-icon");
      img.remove();
      if (iconBtn) iconBtn.textContent = "🌐";
      return;
    }
    if (img.closest(".kb-info-media")) {
      const mediaBox = img.closest(".kb-info-media");
      img.remove();
      if (mediaBox) mediaBox.remove();
    }
  }, true);
}

// ============================================================
// 统一浮动快选条（粘贴 URL 后） & 悬停管理气泡（300ms）
// ============================================================
let sharedLinkUi = null;

function ensureSharedLinkUi() {
  if (sharedLinkUi) return sharedLinkUi;
  bindGlobalBrokenImageGuard();

  const quickBar = document.createElement("div");
  quickBar.id = "tz-link-quickbar";
  quickBar.className = "tz-link-quickbar";
  quickBar.hidden = true;

  const hoverBubble = document.createElement("div");
  hoverBubble.id = "tz-link-hover-bubble";
  hoverBubble.className = "tz-link-hover-bubble";
  hoverBubble.hidden = true;

  const state = {
    quick: null, // { linkEl, linkId, scope, editorEl, onModeChange, onClose, editingCustom }
    hover: null, // { linkEl, linkId, scope, canEdit, onModeChange, onCopy, onRemove, editingCustom }
    hoverOpenTimer: 0,
    hoverCloseTimer: 0,
    hoverPendingEl: null
  };

  const positionFloatingBelow = (panel, anchorEl, { preferAbove = false, maxWidth = 360 } = {}) => {
    if (!panel || !anchorEl || !anchorEl.isConnected) return;
    const rect = anchorEl.getBoundingClientRect();
    panel.hidden = false;
    const pRect = panel.getBoundingClientRect();
    const width = Math.min(maxWidth, Math.max(200, pRect.width || maxWidth));
    const height = pRect.height || 44;
    const left = Math.max(10, Math.min(window.innerWidth - width - 10, rect.left));
    let top = preferAbove ? rect.top - height - 8 : rect.bottom + 8;
    if (!preferAbove && top + height > window.innerHeight - 12) {
      top = Math.max(10, rect.top - height - 8);
    } else if (preferAbove && top < 10) {
      top = Math.min(window.innerHeight - height - 10, rect.bottom + 8);
    }
    panel.style.left = `${Math.round(left)}px`;
    panel.style.top = `${Math.round(top)}px`;
  };

  const cleanupQuickBarState = ({ focusEditor = false } = {}) => {
    if (!state.quick) {
      quickBar.hidden = true;
      return;
    }
    const { editorEl, onClose } = state.quick;
    state.quick = null;
    quickBar.hidden = true;
    quickBar.innerHTML = "";
    onClose?.();
    if (focusEditor && editorEl?.isConnected) {
      editorEl.focus({ preventScroll: true });
    }
  };

  const closeQuickBar = ({ focusEditor = false } = {}) => {
    if (!state.quick) return;
    if (OverlayStore.isPopoverOpen("tz-link-quickbar")) {
      const editorEl = focusEditor ? state.quick.editorEl : null;
      OverlayStore.closePopoverIf("tz-link-quickbar");
      if (editorEl?.isConnected) editorEl.focus({ preventScroll: true });
      return;
    }
    cleanupQuickBarState({ focusEditor });
  };

  const cleanupHoverBubbleState = () => {
    clearTimeout(state.hoverOpenTimer);
    clearTimeout(state.hoverCloseTimer);
    state.hoverPendingEl = null;
    if (!state.hover) {
      hoverBubble.hidden = true;
      return;
    }
    state.hover = null;
    hoverBubble.hidden = true;
    hoverBubble.innerHTML = "";
  };

  const closeHoverBubble = () => {
    clearTimeout(state.hoverOpenTimer);
    clearTimeout(state.hoverCloseTimer);
    state.hoverPendingEl = null;
    if (OverlayStore.isPopoverOpen("tz-link-hover-bubble")) {
      OverlayStore.closePopoverIf("tz-link-hover-bubble");
      return;
    }
    cleanupHoverBubbleState();
  };

  const modeItemsForScope = (scope) => (
    scope === "knowledge"
      ? [
          { mode: "url", label: "网址" },
          { mode: "title", label: "网页名称" },
          { mode: "custom", label: "自定义名称" },
          { mode: "card", label: "卡片简介" }
        ]
      : [
          { mode: "url", label: "网址" },
          { mode: "title", label: "网页名称" },
          { mode: "custom", label: "自定义名称" }
        ]
  );

  const renderQuickBar = () => {
    const q = state.quick;
    if (!q || !q.linkEl?.isConnected) {
      closeQuickBar();
      return;
    }
    const linkData = readLinkDataFromElement(q.linkEl);
    if (!linkData) {
      closeQuickBar();
      return;
    }
    if (q.editingCustom) {
      const seed = linkData.customText || linkData.siteTitle || deriveSiteNameFromDomain(linkData.url);
      quickBar.innerHTML = `<form class="tz-link-custom-form" data-tz-quick-custom-form>
        <input type="text" class="tz-link-custom-input" value="${esc(seed)}" placeholder="输入自定义显示名称…" maxlength="120" data-tz-quick-custom-input />
        <button type="submit" class="tz-link-custom-ok">确定</button>
        <button type="button" class="tz-link-custom-cancel" data-tz-quick-custom-cancel>取消</button>
      </form>`;
      OverlayStore.openPopover({
        id: "tz-link-quickbar",
        type: "tz-link-quickbar",
        el: quickBar,
        anchorEl: q.linkEl,
        updateIfSame: true,
        closeOnScroll: false,
        positionFn: (panel, anchor) => positionFloatingBelow(panel, anchor, { maxWidth: 360 }),
        onClose: (reason) => cleanupQuickBarState({ focusEditor: reason === "escape" })
      });
      const input = quickBar.querySelector("[data-tz-quick-custom-input]");
      input?.focus({ preventScroll: true });
      input?.select();
      quickBar.querySelector("[data-tz-quick-custom-form]")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = (input?.value || "").trim();
        if (!text) return;
        const targetId = q.linkId;
        const cb = q.onModeChange;
        const ed = q.editorEl;
        closeQuickBar();
        cb?.(targetId, "custom", { customText: text });
        if (ed?.isConnected) ed.focus({ preventScroll: true });
      });
      quickBar.querySelector("[data-tz-quick-custom-cancel]")?.addEventListener("click", () => {
        q.editingCustom = false;
        renderQuickBar();
      });
      return;
    }

    const items = modeItemsForScope(q.scope);
    quickBar.innerHTML = `<div class="tz-link-quick-row">
      <span class="tz-link-quick-hint">链接显示：</span>
      ${items.map((it) => `<button type="button" class="tz-link-mode-btn${linkData.displayMode === it.mode ? " active" : ""}" data-tz-quick-mode="${it.mode}">${it.label}</button>`).join("")}
      <button type="button" class="tz-link-quick-close" data-tz-quick-close title="关闭 (Esc)" aria-label="关闭">×</button>
    </div>`;
    OverlayStore.openPopover({
      id: "tz-link-quickbar",
      type: "tz-link-quickbar",
      el: quickBar,
      anchorEl: q.linkEl,
      updateIfSame: true,
      closeOnScroll: true,
      positionFn: (panel, anchor) => positionFloatingBelow(panel, anchor, { maxWidth: 420 }),
      onClose: (reason) => cleanupQuickBarState({ focusEditor: reason === "escape" })
    });

    quickBar.querySelectorAll("[data-tz-quick-mode]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const mode = btn.dataset.tzQuickMode;
        if (mode === "custom") {
          q.editingCustom = true;
          renderQuickBar();
          return;
        }
        const targetId = q.linkId;
        const cb = q.onModeChange;
        if (mode === "card") {
          closeQuickBar();
          cb?.(targetId, mode, {});
          return;
        }
        cb?.(targetId, mode, {});
        closeQuickBar({ focusEditor: true });
      });
    });
    quickBar.querySelector("[data-tz-quick-close]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      closeQuickBar({ focusEditor: true });
    });
  };

  const renderHoverBubble = () => {
    const h = state.hover;
    if (!h || !h.linkEl?.isConnected) {
      closeHoverBubble();
      return;
    }
    const linkData = readLinkDataFromElement(h.linkEl);
    if (!linkData) {
      closeHoverBubble();
      return;
    }
    const domain = extractDomain(linkData.url) || linkData.url;
    const items = modeItemsForScope(h.scope);
    const favHtml = linkData.favicon
      ? `<img class="tz-link-favicon" src="${esc(linkData.favicon)}" alt="" />`
      : "";

    hoverBubble.innerHTML = `
      <div class="tz-link-bubble-head">
        <span class="tz-link-bubble-domain">${favHtml}<span>${esc(domain)}</span></span>
        <a class="tz-link-bubble-open" href="${esc(linkData.url)}" target="_blank" rel="noopener noreferrer" title="${esc(linkData.url)}">打开 ↗</a>
      </div>
      <div class="tz-link-bubble-modes">
        ${items.map((it) => `<button type="button" class="tz-link-mode-btn${linkData.displayMode === it.mode ? " active" : ""}" data-tz-hover-mode="${it.mode}">${it.label}</button>`).join("")}
      </div>
      ${h.editingCustom ? `<form class="tz-link-custom-form" data-tz-hover-custom-form>
        <input type="text" class="tz-link-custom-input" value="${esc(linkData.customText || linkData.siteTitle || deriveSiteNameFromDomain(linkData.url))}" placeholder="输入自定义名称…" maxlength="120" data-tz-hover-custom-input />
        <button type="submit" class="tz-link-custom-ok">确定</button>
      </form>` : ""}
      <div class="tz-link-bubble-actions">
        <button type="button" class="tz-link-act-btn" data-tz-hover-edit>编辑自定义名称</button>
        <button type="button" class="tz-link-act-btn" data-tz-hover-copy>复制链接</button>
        ${h.canRemove ? `<button type="button" class="tz-link-act-btn danger" data-tz-hover-remove>移除链接</button>` : ""}
      </div>
    `;
    OverlayStore.openPopover({
      id: "tz-link-hover-bubble",
      type: "tz-link-hover-bubble",
      el: hoverBubble,
      anchorEl: h.linkEl,
      updateIfSame: true,
      ignoreSelectors: [".tz-web-link"],
      closeOnScroll: !h.editingCustom,
      positionFn: (panel, anchor) => positionFloatingBelow(panel, anchor, { preferAbove: true, maxWidth: 360 }),
      onClose: () => cleanupHoverBubbleState()
    });

    if (h.editingCustom) {
      const input = hoverBubble.querySelector("[data-tz-hover-custom-input]");
      input?.focus({ preventScroll: true });
      input?.select();
      hoverBubble.querySelector("[data-tz-hover-custom-form]")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const text = (input?.value || "").trim();
        if (!text) return;
        const targetId = h.linkId;
        const cb = h.onModeChange;
        h.editingCustom = false;
        cb?.(targetId, "custom", { customText: text });
        renderHoverBubble();
      });
    }

    hoverBubble.querySelectorAll("[data-tz-hover-mode]").forEach((btn) => {
      btn.addEventListener("mousedown", (e) => e.preventDefault());
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const mode = btn.dataset.tzHoverMode;
        if (mode === "custom") {
          h.editingCustom = true;
          renderHoverBubble();
          return;
        }
        const targetId = h.linkId;
        const cb = h.onModeChange;
        if (mode === "card") {
          closeHoverBubble();
          cb?.(targetId, mode, {});
          return;
        }
        cb?.(targetId, mode, {});
        renderHoverBubble();
      });
    });

    hoverBubble.querySelector("[data-tz-hover-edit]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      h.editingCustom = !h.editingCustom;
      renderHoverBubble();
    });

    hoverBubble.querySelector("[data-tz-hover-copy]")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      try {
        await navigator.clipboard.writeText(linkData.url);
        h.onNotify?.("已复制链接");
      } catch {
        h.onNotify?.("复制失败，请手动复制");
      }
      closeHoverBubble();
    });

    hoverBubble.querySelector("[data-tz-hover-remove]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetId = h.linkId;
      const onRemove = h.onRemove;
      closeHoverBubble();
      onRemove?.(targetId);
    });
  };

  // Hover 移入气泡时取消关闭定时器；离开时延迟关闭
  hoverBubble.addEventListener("mouseenter", () => {
    clearTimeout(state.hoverCloseTimer);
  });
  hoverBubble.addEventListener("mouseleave", () => {
    if (state.hover?.editingCustom) return;
    clearTimeout(state.hoverCloseTimer);
    state.hoverCloseTimer = window.setTimeout(() => closeHoverBubble(), 180);
  });

  // 继续输入普通字符时自动关闭粘贴快选条（Esc / 外部 pointerdown / scroll / popstate 均由全局 OverlayStore 统一接管）
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") return;
    if (state.quick && !quickBar.contains(event.target)) {
      const mod = event.metaKey || event.ctrlKey || event.altKey;
      const isModifierOnly = ["Shift", "Control", "Alt", "Meta", "CapsLock"].includes(event.key);
      if (!mod && !isModifierOnly) {
        closeQuickBar();
      }
    }
  }, true);

  sharedLinkUi = {
    showQuickBar({ linkEl, linkId, scope, editorEl, onModeChange, onClose }) {
      if (!linkEl || !linkEl.isConnected) return;
      closeHoverBubble();
      state.quick = { linkEl, linkId, scope, editorEl, onModeChange, onClose, editingCustom: false };
      renderQuickBar();
    },
    refreshIfTarget(linkId, nextLinkEl = null) {
      if (state.quick && state.quick.linkId === linkId) {
        if (nextLinkEl) state.quick.linkEl = nextLinkEl;
        if (!state.quick.editingCustom) renderQuickBar();
      }
      if (state.hover && state.hover.linkId === linkId) {
        if (nextLinkEl) state.hover.linkEl = nextLinkEl;
        if (!state.hover.editingCustom) renderHoverBubble();
      }
    },
    closeQuickBar,
    closeHoverBubble,
    bindScope(containerEl, resolveHandlers) {
      if (!containerEl || containerEl.dataset.tzLinkScopeBound) return;
      containerEl.dataset.tzLinkScopeBound = "true";

      containerEl.addEventListener("mouseover", (event) => {
        const linkEl = event.target?.closest?.(".tz-web-link");
        if (!linkEl || !containerEl.contains(linkEl)) return;
        const related = event.relatedTarget;
        if (related && linkEl.contains(related)) return;
        clearTimeout(state.hoverCloseTimer);
        if (state.hover && state.hover.linkEl === linkEl) return;
        clearTimeout(state.hoverOpenTimer);
        state.hoverPendingEl = linkEl;
        state.hoverOpenTimer = window.setTimeout(() => {
          if (!linkEl.isConnected || state.hoverPendingEl !== linkEl) return;
          const handlers = resolveHandlers(linkEl);
          if (!handlers) return;
          const linkData = readLinkDataFromElement(linkEl);
          if (!linkData) return;
          closeQuickBar();
          state.hover = {
            linkEl,
            linkId: linkData.id,
            scope: handlers.scope,
            canRemove: handlers.canRemove !== false,
            onModeChange: handlers.onModeChange,
            onRemove: handlers.onRemove,
            onNotify: handlers.onNotify,
            editingCustom: false
          };
          renderHoverBubble();
        }, 300);
      });

      containerEl.addEventListener("mouseout", (event) => {
        const linkEl = event.target?.closest?.(".tz-web-link");
        if (!linkEl) return;
        const related = event.relatedTarget;
        if (related && (linkEl.contains(related) || hoverBubble.contains(related))) return;
        if (state.hoverPendingEl === linkEl) {
          clearTimeout(state.hoverOpenTimer);
          state.hoverPendingEl = null;
        }
        if (state.hover && state.hover.linkEl === linkEl && !state.hover.editingCustom) {
          clearTimeout(state.hoverCloseTimer);
          state.hoverCloseTimer = window.setTimeout(() => closeHoverBubble(), 180);
        }
      });

      // 触摸设备无悬停：点击编辑态行内链接时也可弹出管理气泡，否则新标签页打开
      containerEl.addEventListener("click", (event) => {
        const linkEl = event.target?.closest?.(".tz-web-link");
        if (!linkEl || !containerEl.contains(linkEl)) return;
        const isTouch = window.matchMedia?.("(hover: none) and (pointer: coarse)")?.matches;
        const inEditor = Boolean(linkEl.closest('[contenteditable="true"]'));
        if (isTouch && inEditor) {
          event.preventDefault();
          event.stopPropagation();
          const handlers = resolveHandlers(linkEl);
          const linkData = readLinkDataFromElement(linkEl);
          if (!handlers || !linkData) return;
          closeQuickBar();
          state.hover = {
            linkEl,
            linkId: linkData.id,
            scope: handlers.scope,
            canRemove: handlers.canRemove !== false,
            onModeChange: handlers.onModeChange,
            onRemove: handlers.onRemove,
            onNotify: handlers.onNotify,
            editingCustom: false
          };
          renderHoverBubble();
          return;
        }
        // 在 contenteditable 内确保点击链接能打开新标签页
        const url = normalizeHttpUrl(linkEl.getAttribute("data-link-url") || linkEl.getAttribute("href") || "");
        if (url && inEditor) {
          event.preventDefault();
          event.stopPropagation();
          window.open(url, "_blank", "noopener,noreferrer");
        }
      });
    }
  };
  return sharedLinkUi;
}

export function showLinkQuickBar(opts) {
  return ensureSharedLinkUi().showQuickBar(opts);
}

export function refreshLinkFloatingUi(linkId, nextLinkEl = null) {
  ensureSharedLinkUi().refreshIfTarget(linkId, nextLinkEl);
}

export function closeLinkFloatingUi() {
  const ui = ensureSharedLinkUi();
  ui.closeQuickBar();
  ui.closeHoverBubble();
}

export function bindLinkHoverScope(containerEl, resolveHandlers) {
  return ensureSharedLinkUi().bindScope(containerEl, resolveHandlers);
}
