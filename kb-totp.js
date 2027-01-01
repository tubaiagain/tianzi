// 纯前端 RFC 6238 / RFC 4226 TOTP 2FA 密钥自动识别与动态验证码生成器（零外部依赖）

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BASE32_LOOKUP = new Int8Array(128).fill(-1);
for (let i = 0; i < BASE32_ALPHABET.length; i += 1) {
  BASE32_LOOKUP[BASE32_ALPHABET.charCodeAt(i)] = i;
}

function decodeBase32(input = "") {
  const clean = String(input || "")
    .replace(/[\s\-\u200B]+/g, "")
    .replace(/=+$/g, "")
    .toUpperCase();
  if (clean.length < 8) return null;
  const bytes = [];
  let bits = 0;
  let bitCount = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i);
    if (code >= 128) return null;
    const val = BASE32_LOOKUP[code];
    if (val < 0) return null;
    bits = (bits << 5) | val;
    bitCount += 5;
    if (bitCount >= 8) {
      bitCount -= 8;
      bytes.push((bits >>> bitCount) & 0xff);
    }
  }
  if (bytes.length < 5) return null;
  return { secret: clean, keyBytes: new Uint8Array(bytes) };
}

function normalizeAlgorithm(raw = "") {
  const up = String(raw || "SHA1").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (up === "SHA256") return "SHA256";
  if (up === "SHA512") return "SHA512";
  if (!up || up === "SHA1") return "SHA1";
  return "";
}

function parseOtpParams(params, extra = {}) {
  const secretRaw = params.get("secret") || "";
  const decoded = decodeBase32(secretRaw);
  if (!decoded) return { status: "invalid", reason: "invalid_secret" };
  const algorithm = normalizeAlgorithm(params.get("algorithm") || "SHA1");
  if (!algorithm) return { status: "invalid", reason: "unsupported_algorithm" };
  const digitsRaw = params.get("digits");
  const digits = digitsRaw == null || digitsRaw === "" ? 6 : Number(digitsRaw);
  if (!Number.isInteger(digits) || digits < 6 || digits > 8) {
    return { status: "invalid", reason: "invalid_digits" };
  }
  const periodRaw = params.get("period");
  const period = periodRaw == null || periodRaw === "" ? 30 : Number(periodRaw);
  if (!Number.isInteger(period) || period < 5 || period > 300) {
    return { status: "invalid", reason: "invalid_period" };
  }
  return {
    status: "ok",
    secret: decoded.secret,
    keyBytes: decoded.keyBytes,
    algorithm,
    digits,
    period,
    issuer: params.get("issuer") || extra.issuer || "",
    label: extra.label || ""
  };
}

/**
 * 自动识别多种 2FA 输入格式：
 * 1. 纯 Base32 密钥（支持大小写、空格、短横线、末尾 = 填充）
 * 2. 完整 otpauth://totp/... URI（自动提取 secret/algorithm/digits/period）
 * 3. secret=XXXX 参数片段或带前缀说明（如「2FA: XXXX」「密钥：XXXX」）
 */
export function parseTotpInput(raw = "") {
  const trimmed = String(raw || "").replace(/\u200B/g, "").trim();
  if (!trimmed) return { status: "empty" };

  // 1) otpauth:// URI
  const otpMatch = trimmed.match(/otpauth:\/\/[^\s]+/i);
  if (otpMatch) {
    try {
      const url = new URL(otpMatch[0]);
      if (url.protocol.toLowerCase() !== "otpauth:" || url.hostname.toLowerCase() !== "totp") {
        return { status: "invalid", reason: "unsupported_otp_type" };
      }
      const label = decodeURIComponent(url.pathname.replace(/^\/+/, ""));
      return parseOtpParams(url.searchParams, { label });
    } catch {
      return { status: "invalid", reason: "invalid_uri" };
    }
  }

  // 2) URL query / secret=... 片段
  if (/(?:^|[?&;\s])secret=/i.test(trimmed)) {
    const queryPart = trimmed.includes("?") ? trimmed.slice(trimmed.indexOf("?") + 1) : trimmed;
    const params = new URLSearchParams(queryPart.replace(/\s+/g, "&"));
    const parsed = parseOtpParams(params);
    if (parsed.status === "ok") return parsed;
  }

  // 3) 直接 Base32 密钥
  const direct = decodeBase32(trimmed);
  if (direct) {
    return {
      status: "ok",
      secret: direct.secret,
      keyBytes: direct.keyBytes,
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      issuer: "",
      label: ""
    };
  }

  // 4) 带前缀标签（如 "密钥：JBSW Y3DP EHPK 3PXP" / "2FA: JBSWY3DPEHPK3PXP"）
  const colonIdx = Math.max(trimmed.lastIndexOf(":"), trimmed.lastIndexOf("："));
  if (colonIdx >= 0 && colonIdx < trimmed.length - 1) {
    const afterColon = decodeBase32(trimmed.slice(colonIdx + 1));
    if (afterColon) {
      return {
        status: "ok",
        secret: afterColon.secret,
        keyBytes: afterColon.keyBytes,
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        issuer: "",
        label: ""
      };
    }
  }

  return { status: "invalid", reason: "invalid_secret" };
}

function rotl32(value, bits) {
  return ((value << bits) | (value >>> (32 - bits))) >>> 0;
}

function sha1(messageBytes) {
  const len = messageBytes.length;
  const paddedLen = Math.ceil((len + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(messageBytes);
  padded[len] = 0x80;
  const bitLenHi = Math.floor((len * 8) / 0x100000000);
  const bitLenLo = (len * 8) >>> 0;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 8, bitLenHi, false);
  view.setUint32(paddedLen - 4, bitLenLo, false);

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Uint32Array(80);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 80; i += 1) {
      w[i] = rotl32(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    for (let i = 0; i < 80; i += 1) {
      let f;
      let k;
      if (i < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (i < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (i < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (rotl32(a, 5) + f + e + k + w[i]) >>> 0;
      e = d;
      d = c;
      c = rotl32(b, 30);
      b = a;
      a = temp;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  const out = new Uint8Array(20);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, h0, false);
  outView.setUint32(4, h1, false);
  outView.setUint32(8, h2, false);
  outView.setUint32(12, h3, false);
  outView.setUint32(16, h4, false);
  return out;
}

function hmacSha1(keyBytes, messageBytes) {
  const blockSize = 64;
  const keyBlock = new Uint8Array(blockSize);
  keyBlock.set(keyBytes.length > blockSize ? sha1(keyBytes) : keyBytes);
  const inner = new Uint8Array(blockSize + messageBytes.length);
  const outer = new Uint8Array(blockSize + 20);
  for (let i = 0; i < blockSize; i += 1) {
    inner[i] = keyBlock[i] ^ 0x36;
    outer[i] = keyBlock[i] ^ 0x5c;
  }
  inner.set(messageBytes, blockSize);
  outer.set(sha1(inner), blockSize);
  return sha1(outer);
}

function counterToBytes(counter) {
  const buf = new Uint8Array(8);
  const view = new DataView(buf.buffer);
  const hi = Math.floor(counter / 0x100000000);
  const lo = counter >>> 0;
  view.setUint32(0, hi, false);
  view.setUint32(4, lo, false);
  return buf;
}

function truncateDigest(digest, digits) {
  const offset = digest[digest.length - 1] & 0x0f;
  const binary =
    ((digest[offset] & 0x7f) << 24)
    | ((digest[offset + 1] & 0xff) << 16)
    | ((digest[offset + 2] & 0xff) << 8)
    | (digest[offset + 3] & 0xff);
  const mod = 10 ** digits;
  return String((binary >>> 0) % mod).padStart(digits, "0");
}

function computeWindow(nowMs, period) {
  const epochSec = Math.floor(nowMs / 1000);
  const counter = Math.floor(epochSec / period);
  const remaining = period - (epochSec % period);
  return { counter, remaining };
}

/**
 * 同步生成 TOTP（SHA-1 零延迟首帧渲染；若 otpauth 指定 SHA256/SHA512 则返回 status: "async" 由 generateTotp 异步计算）
 */
export function generateTotpSync(rawInput, nowMs = Date.now()) {
  const parsed = parseTotpInput(rawInput);
  if (parsed.status !== "ok") return parsed;
  const { counter, remaining } = computeWindow(nowMs, parsed.period);
  if (parsed.algorithm !== "SHA1") {
    return {
      status: "async",
      algorithm: parsed.algorithm,
      digits: parsed.digits,
      period: parsed.period,
      remaining
    };
  }
  const digest = hmacSha1(parsed.keyBytes, counterToBytes(counter));
  const code = truncateDigest(digest, parsed.digits);
  return {
    status: "ok",
    code,
    formatted: formatTotpCode(code),
    remaining,
    period: parsed.period,
    digits: parsed.digits,
    algorithm: parsed.algorithm
  };
}

/**
 * 完整 TOTP 生成器（支持 SHA-1 / SHA-256 / SHA-512）
 */
export async function generateTotp(rawInput, nowMs = Date.now()) {
  const parsed = parseTotpInput(rawInput);
  if (parsed.status !== "ok") return parsed;
  const { counter, remaining } = computeWindow(nowMs, parsed.period);
  const counterBytes = counterToBytes(counter);

  if (parsed.algorithm === "SHA1") {
    const digest = hmacSha1(parsed.keyBytes, counterBytes);
    const code = truncateDigest(digest, parsed.digits);
    return {
      status: "ok",
      code,
      formatted: formatTotpCode(code),
      remaining,
      period: parsed.period,
      digits: parsed.digits,
      algorithm: parsed.algorithm
    };
  }

  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    return { status: "invalid", reason: "no_subtle_crypto" };
  }
  const hashName = parsed.algorithm === "SHA256" ? "SHA-256" : "SHA-512";
  const cryptoKey = await subtle.importKey(
    "raw",
    parsed.keyBytes,
    { name: "HMAC", hash: { name: hashName } },
    false,
    ["sign"]
  );
  const sig = await subtle.sign("HMAC", cryptoKey, counterBytes);
  const code = truncateDigest(new Uint8Array(sig), parsed.digits);
  return {
    status: "ok",
    code,
    formatted: formatTotpCode(code),
    remaining,
    period: parsed.period,
    digits: parsed.digits,
    algorithm: parsed.algorithm
  };
}

export function formatTotpCode(code = "") {
  const str = String(code || "");
  if (str.length === 6) return `${str.slice(0, 3)} ${str.slice(3)}`;
  if (str.length === 8) return `${str.slice(0, 4)} ${str.slice(4)}`;
  if (str.length === 7) return `${str.slice(0, 3)} ${str.slice(3)}`;
  return str;
}
