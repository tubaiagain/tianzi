// 仅持有本轮解锁的不可导出密钥。卡片只持久化带认证的密文，不保存口令。
import { OverlayStore } from "./overlay-store.js?v=voice-asr-1";

const keys = new Map();
const bindings = new WeakMap();
const encoder = new TextEncoder();
const modalId = "account-secret-modal";
let generation = 0;
let timer;
let lockAt = 0;
const encode = bytes => btoa(Array.from(bytes, n => String.fromCharCode(n)).join(""));
const bytes = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const random = size => crypto.getRandomValues(new Uint8Array(size));

async function derive(passphrase, salt) {
  const material = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({
    name: "PBKDF2", hash: "SHA-256", salt: bytes(salt), iterations: 600000
  }, material, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}

function params(id, iv) {
  return { name: "AES-GCM", iv, additionalData: encoder.encode("tianzi/account/v1/" + id) };
}

async function decrypt(card, key) {
  const box = card.passwordBox;
  if (box?.v !== 1 || !key || bytes(box.iv).length !== 12) throw new Error("密码尚未解锁或格式不受支持");
  const clear = await crypto.subtle.decrypt(params(card.id, bytes(box.iv)), key, bytes(box.data));
  return new TextDecoder().decode(clear);
}

export async function sealPassword(card, value, salt) {
  const key = keys.get(salt);
  if (!key || !value) throw new Error("请先解锁账号卡");
  const iv = random(12);
  const data = await crypto.subtle.encrypt(params(card.id, iv), key, encoder.encode(value));
  if (key !== keys.get(salt)) throw new Error("账号卡已锁定，请重试");
  return { v: 1, salt, iv: encode(iv), data: encode(new Uint8Array(data)) };
}

export async function readPassword(card) {
  const box = card.passwordBox;
  if (!box) return card.password || "";
  const key = keys.get(box.salt);
  const value = await decrypt(card, key);
  if (key !== keys.get(box.salt) || box !== card.passwordBox) throw new Error("账号卡状态已变更");
  return value;
}

function updateRows() {
  document.querySelectorAll("[data-secret-row]").forEach(el => bindings.get(el)?.());
}

export function lockAccounts() {
  generation++;
  keys.clear();
  lockAt = 0;
  clearTimeout(timer);
  OverlayStore.popModal(modalId, "lock");
  updateRows();
}

function startTimer() {
  clearTimeout(timer);
  const delay = document.hidden ? 60000 : 10 * 60 * 1000;
  lockAt = Date.now() + delay;
  timer = setTimeout(lockAccounts, delay);
}
window.addEventListener("pagehide", lockAccounts);
document.addEventListener("visibilitychange", () => {
  if (keys.size) {
    if (Date.now() >= lockAt) lockAccounts();
    else startTimer();
  }
});

// 口令和卡片值从不拼入 HTML，关闭、返回和取消时一并销毁输入内容。
function requestSecret(mode, initial = "") {
  const modal = document.getElementById(modalId);
  if (OverlayStore.hasModal(modalId)) return Promise.resolve(null);
  const setup = mode === "setup", edit = mode === "edit";
  const field = modal.querySelector("#account-secret-input");
  const repeat = modal.querySelector("#account-secret-repeat");
  const error = modal.querySelector("[role=status]");
  const submit = modal.querySelector("[data-secret-save]");
  modal.querySelector("h2").textContent = edit ? "编辑账号卡密码" : setup ? "设置账号卡解锁口令" : "解锁账号卡";
  modal.querySelector("p").textContent = edit ? "保存后加密存储。解锁期间，卡片会直接显示密码。" :
    setup ? "请单独设置至少 12 个字符的解锁口令，并另行保管。换设备时也要用它，忘记后无法找回密码。" :
    "输入账号卡解锁口令。解锁后可直接查看同一口令保护的密码，请留意屏幕隐私。";
  field.type = edit ? "text" : "password";
  field.placeholder = edit ? "输入要保管的密码" : "账号卡解锁口令";
  field.setAttribute("aria-label", field.placeholder);
  field.autocomplete = edit ? "off" : "new-password";
  field.value = initial;
  repeat.parentElement.hidden = !setup;
  repeat.value = "";
  error.textContent = "";
  submit.textContent = edit ? "加密保存" : setup ? "设置口令" : "解锁";
  return new Promise(resolve => {
    let result = null;
    function accept() {
      if (!field.value) { error.textContent = "请输入内容"; return; }
      if (setup && field.value.trim().length < 12) { error.textContent = "解锁口令至少需要 12 个字符"; return; }
      if (setup && field.value !== repeat.value) { error.textContent = "两次输入的口令不一致"; return; }
      result = field.value;
      OverlayStore.popModal(modalId, "confirm");
    }
    submit.onclick = accept;
    modal.onkeydown = event => {
      if (event.key === "Enter" && !event.isComposing && event.target.tagName === "INPUT") {
        event.preventDefault();
        if (setup && event.target === field) repeat.focus(); else accept();
      }
    };
    OverlayStore.pushModal({ id: modalId, level: "L4", type: "confirm", el: modal, onClose: () => {
      submit.onclick = null;
      modal.onkeydown = null;
      field.value = repeat.value = "";
      resolve(result);
    } });
    field.focus({preventScroll:true});
  });
}

export async function unlockAccount(example) {
  if (!window.isSecureContext || !crypto.subtle) throw new Error("请在安全连接下打开天资，再使用密码功能");
  const salt = example ? example.passwordBox.salt : keys.keys().next().value;
  if (keys.has(salt)) { startTimer(); return salt; }
  const epoch = generation;
  const phrase = await requestSecret(example ? "unlock" : "setup");
  if (phrase === null || epoch !== generation) return null;
  const newSalt = example ? salt : encode(random(16));
  let key;
  try {
    key = await derive(phrase, newSalt);
    if (example) await decrypt(example, key);
  } catch { throw new Error("口令不正确或密文损坏，原密码未变更"); }
  if (epoch !== generation) return null;
  keys.set(newSalt, key);
  startTimer();
  updateRows();
  return newSalt;
}

export async function editPassword(card, example) {
  const salt = await unlockAccount(card.passwordBox ? card : example);
  if (!salt) return null;
  const value = await requestSecret("edit", await readPassword(card));
  return value === null ? null : sealPassword(card, value, salt);
}

// 只有确认导出后才解密。任一卡解锁失败时取消整个下载，避免不完整的备份。
export async function unlockForBackup(cards) {
  const values = new Map();
  const epoch = generation;
  for (const card of cards) {
    if (card.passwordBox && !keys.has(card.passwordBox.salt) && !await unlockAccount(card)) return null;
    values.set(card, await readPassword(card));
    if (epoch !== generation) return null;
  }
  return values;
}

export function bindPasswordRow(row, card, onAction) {
  const field = row.querySelector("[data-secret-value]");
  const action = row.querySelector("[data-secret-action]");
  const copy = row.querySelector("[data-secret-copy]");
  const lock = row.querySelector("[data-secret-lock]");
  const readOnly = row.dataset.readonly === "true";
  const refresh = async () => {
    field.value = "";
    const box = card.passwordBox;
    const open = box && keys.has(box.salt);
    field.placeholder = !box ? "未设置" : open ? "正在解锁…" : "已加密";
    lock.hidden = !keys.size;
    action.hidden = readOnly && (!box || open);
    action.textContent = !box ? "添加密码" : open ? "编辑" : "解锁";
    copy.hidden = true;
    if (!open) return;
    try {
      const value = await readPassword(card);
      if (!row.isConnected || !keys.has(box.salt) || card.passwordBox !== box) return;
      field.value = value;
      copy.hidden = false;
    } catch {
      if (keys.has(box.salt)) field.placeholder = "无法解密";
    }
  };
  bindings.set(row, refresh);
  refresh();
  row.addEventListener("click", e => {
    e.stopPropagation();
    if (e.target === lock) lockAccounts();
    else if (e.target === copy) onAction("copy");
    else if (e.target === action) onAction(card.passwordBox && !keys.has(card.passwordBox.salt) ? "unlock" : "edit");
  });
}
