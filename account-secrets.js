// 仅用于一次性解密历史加密账号卡（passwordBox v1）转为直接可见明文，以及导出未迁移历史卡。
// 不再创建新密文，不在内存中持久化缓存口令或密钥。
import { OverlayStore } from "./overlay-store.js?v=voice-asr-1";

const encoder = new TextEncoder();
const modalId = "account-secret-modal";
let promptGeneration = 0;

const bytes = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));

async function derive(passphrase, salt) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

function params(id, iv) {
  return { name: "AES-GCM", iv, additionalData: encoder.encode("tianzi/account/v1/" + id) };
}

async function decryptBox(card, key) {
  const box = card?.passwordBox;
  if (box?.v !== 1 || !key || typeof box.iv !== "string" || typeof box.data !== "string" || bytes(box.iv).length !== 12) {
    throw new Error("历史加密密码格式不受支持");
  }
  const clear = await crypto.subtle.decrypt(params(card.id, bytes(box.iv)), key, bytes(box.data));
  return new TextDecoder().decode(clear);
}

export function cancelSecretPrompt() {
  promptGeneration += 1;
  OverlayStore.popModal(modalId, "cancel");
}

// 兼容旧调用名（登出或切换账号时关闭未完成的解锁弹窗）
export const lockAccounts = cancelSecretPrompt;

function requestPassphrase({ title, desc, submitText = "解锁" }) {
  const modal = document.getElementById(modalId);
  if (!modal || OverlayStore.hasModal(modalId)) return Promise.resolve(null);
  const field = modal.querySelector("#account-secret-input");
  const repeat = modal.querySelector("#account-secret-repeat");
  const error = modal.querySelector("[role=status]");
  const submit = modal.querySelector("[data-secret-save]");
  modal.querySelector("h2").textContent = title;
  modal.querySelector("p").textContent = desc;
  field.type = "password";
  field.placeholder = "输入之前设置的账号卡解锁口令";
  field.setAttribute("aria-label", field.placeholder);
  field.autocomplete = "current-password";
  field.value = "";
  if (repeat) {
    repeat.value = "";
    if (repeat.parentElement) repeat.parentElement.hidden = true;
  }
  error.textContent = "";
  submit.textContent = submitText;
  return new Promise((resolve) => {
    let result = null;
    function accept() {
      if (!field.value) {
        error.textContent = "请输入解锁口令";
        return;
      }
      result = field.value;
      OverlayStore.popModal(modalId, "confirm");
    }
    submit.onclick = accept;
    modal.onkeydown = (event) => {
      if (event.key === "Enter" && !event.isComposing && event.target.tagName === "INPUT") {
        event.preventDefault();
        accept();
      }
    };
    OverlayStore.pushModal({
      id: modalId,
      level: "L4",
      type: "confirm",
      el: modal,
      onClose: () => {
        submit.onclick = null;
        modal.onkeydown = null;
        field.value = "";
        if (repeat) repeat.value = "";
        resolve(result);
      }
    });
    field.focus({ preventScroll: true });
  });
}

// 一次性解密历史加密账号卡：先验证目标卡口令，验证通过后批量解密全部使用同一口令的历史加密卡。
// 任何解密失败都不会改动原卡，确保零数据丢失。
export async function decryptCardsForMigration(targetCard, allEncryptedEntries = []) {
  if (!window.isSecureContext || !crypto.subtle) {
    throw new Error("请在 HTTPS 正式网址或本机 localhost 下解锁迁移历史加密密码");
  }
  const targetBox = targetCard?.passwordBox;
  if (targetBox?.v !== 1 || typeof targetBox.salt !== "string" || !targetBox.salt) {
    throw new Error("历史加密密码格式不受支持，原数据未改动");
  }
  const entries = allEncryptedEntries.length ? allEncryptedEntries : [{ doc: null, card: targetCard }];
  const total = entries.length;
  const epoch = promptGeneration;
  const phrase = await requestPassphrase({
    title: "解锁并转为明文密码",
    desc: total > 1
      ? `输入之前设置的账号卡解锁口令。验证通过后，将把全部 ${total} 张历史加密账号卡一次性解密为直接可见的明文并同步保存，之后不再需要加密解锁。`
      : "输入之前设置的账号卡解锁口令。验证通过后，将把此历史加密账号卡解密为直接可见的明文并同步保存，之后不再需要加密解锁。",
    submitText: "解锁并转为明文"
  });
  if (phrase === null || epoch !== promptGeneration) return null;

  let targetKey;
  let targetPlaintext;
  try {
    targetKey = await derive(phrase, targetBox.salt);
    targetPlaintext = await decryptBox(targetCard, targetKey);
  } catch {
    throw new Error("口令不正确或密文损坏，原加密数据未改动");
  }
  if (epoch !== promptGeneration) return null;

  const derivedBySalt = new Map([[targetBox.salt, targetKey]]);
  const migrated = [];
  const skipped = [];
  for (const item of entries) {
    const { doc, card } = item;
    if (card === targetCard) {
      migrated.push({ doc, card, box: targetBox, plaintext: targetPlaintext });
      continue;
    }
    const box = card?.passwordBox;
    if (box?.v !== 1 || typeof box.salt !== "string" || !box.salt) {
      skipped.push(item);
      continue;
    }
    try {
      let key = derivedBySalt.get(box.salt);
      if (!key) {
        key = await derive(phrase, box.salt);
        derivedBySalt.set(box.salt, key);
      }
      const plaintext = await decryptBox(card, key);
      migrated.push({ doc, card, box, plaintext });
    } catch {
      skipped.push(item);
    }
  }
  if (epoch !== promptGeneration) return null;
  return { migrated, skipped };
}

// 导出含密码备份时解析全部账号卡密码：
// 明文账号卡直接读取，无需弹窗；若仍有未迁移的历史加密卡，则按需提示输入原口令解密，失败或取消时中止导出。
export async function unlockForBackup(cards) {
  const values = new Map();
  const encrypted = [];
  for (const card of cards) {
    if (card?.passwordBox) encrypted.push(card);
    else values.set(card, card?.password || "");
  }
  if (!encrypted.length) return values;
  if (!window.isSecureContext || !crypto.subtle) {
    throw new Error("请在安全连接下导出历史加密账号卡");
  }
  const epoch = promptGeneration;
  const triedPhrases = [];
  const derivedCache = new Map();
  for (const card of encrypted) {
    const box = card.passwordBox;
    if (box?.v !== 1 || typeof box.salt !== "string" || !box.salt) {
      throw new Error("历史加密密码格式不受支持");
    }
    let plaintext = null;
    for (let i = 0; i < triedPhrases.length; i += 1) {
      const cacheKey = `${i}:${box.salt}`;
      try {
        let key = derivedCache.get(cacheKey);
        if (!key) {
          key = await derive(triedPhrases[i], box.salt);
          derivedCache.set(cacheKey, key);
        }
        plaintext = await decryptBox(card, key);
        break;
      } catch {
        // 尝试下一条已输入口令
      }
    }
    if (plaintext === null) {
      const phrase = await requestPassphrase({
        title: "解锁历史加密账号卡以导出",
        desc: `导出范围内仍有 ${encrypted.length} 张未迁移的历史加密账号卡，请输入原解锁口令以导出明文密码（也建议在卡片上点击「解锁转明文」完成迁移）。`,
        submitText: "解锁导出"
      });
      if (phrase === null || epoch !== promptGeneration) return null;
      const key = await derive(phrase, box.salt);
      plaintext = await decryptBox(card, key);
      if (epoch !== promptGeneration) return null;
      const phraseIdx = triedPhrases.length;
      triedPhrases.push(phrase);
      derivedCache.set(`${phraseIdx}:${box.salt}`, key);
    }
    if (epoch !== promptGeneration) return null;
    values.set(card, plaintext);
  }
  return values;
}
