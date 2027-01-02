// node tests/integrity.mjs (needs Playwright and Chromium or installed Edge)
// All browser traffic is intercepted. No live configuration, account or real storage is used.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { readCompleteEntries, createSaveScheduler, omitPasswords } from "../record-integrity.js";
import { parseTotpInput, generateTotpSync, generateTotp, formatTotpCode } from "../kb-totp.js";
const { chromium } = createRequire(import.meta.url)("playwright");
const rows = Array.from({length: 1001}, (_, i) => ({
  id: String(i).padStart(6, "0"), user_id: "owner", updated_at: new Date(1700000000000 + i).toISOString()
}));
function mockTable(makePage) {
  return { from: () => ({
    select(key, opt) { assert.equal(opt.count, "exact"); return this; },
    eq(key, value) { assert.deepEqual([key,value], ["user_id","owner"]); return this; },
    order(key, opt) { assert.equal(key,"id"); assert.equal(opt.ascending,true); return this; },
    range: makePage
  }) };
}
for (const size of [0, 1, 299, 300, 1000, 1001]) {
  const result = await readCompleteEntries(mockTable((start, end) => ({
    count:size, data:rows.slice(start, Math.min(size, end + 1, start + 78))
  })), "owner");
  assert.equal(new Set(result.map(r => r.id)).size,size);
}
for (const wrong of [{count:2,data:[]}, {count:2,data:[rows[0]]}, {count:3,data:[rows[1]]},
  {error:new Error("network")}, {count:null,data:[]}, {count:2,data:[{...rows[1],user_id:"other"}]}]) {
  await assert.rejects(readCompleteEntries(mockTable(start => start ? wrong : {count:2,data:[rows[0]]}),"owner"));
}
const saves = createSaveScheduler(10);
const seen = [];
saves.schedule("a", () => seen.push("old"));
saves.schedule("b", () => seen.push("b"));
saves.schedule("a", () => seen.push("a"), true);
saves.schedule("delete", () => seen.push("never"));
saves.cancel("delete");
await new Promise(resolve => setTimeout(resolve,30));
assert.deepEqual(seen, ["a","b"]);
console.log("PASS pagination, limits, interrupted reads and independent timers");

// RFC 6238 官方 TOTP 向量校验（SHA-1 8位 / 6位、SHA-256、多种自动识别输入格式）
const rfcSha1Base32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
for (const [sec, expected] of [
  [59, "94287082"],
  [1111111109, "07081804"],
  [1111111111, "14050471"],
  [1234567890, "89005924"],
  [2000000000, "69279037"],
  [20000000000, "65353130"]
]) {
  const res = generateTotpSync(`otpauth://totp/Test?secret=${rfcSha1Base32}&digits=8&period=30`, sec * 1000);
  assert.equal(res.status, "ok");
  assert.equal(res.code, expected);
}
assert.equal(generateTotpSync("gezd gnbv-gy3t qojq gezd gnbv gy3t qojq====", 59 * 1000).code, "287082");
assert.equal(generateTotpSync("密钥：gezd gnbv gy3t qojq gezd gnbv gy3t qojq", 59 * 1000).code, "287082");
assert.equal(generateTotpSync("secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&period=30", 59 * 1000).code, "287082");
const sha256SecretBase32 = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA";
const sha256Res = await generateTotp(`otpauth://totp/Test?secret=${sha256SecretBase32}&algorithm=SHA256&digits=8&period=30`, 59 * 1000);
assert.equal(sha256Res.status, "ok");
assert.equal(sha256Res.code, "46119246");
assert.equal(formatTotpCode("287082"), "287 082");
assert.equal(formatTotpCode("94287082"), "9428 7082");
assert.equal(parseTotpInput("abc").status, "invalid");
assert.equal(parseTotpInput("INVALID0189").status, "invalid");
assert.equal(parseTotpInput("otpauth://hotp/Test?secret=JBSWY3DPEHPK3PXP").status, "invalid");
assert.equal(omitPasswords("totpSecret", "JBSWY3DPEHPK3PXP"), undefined);
console.log("PASS RFC 6238 TOTP vectors, auto-recognition formats and totpSecret export filter");

const browser = await chromium.launch({ headless:true, ...(process.platform === "win32" ? {channel:"msedge"} : {}) });
try {
  const page = await browser.newPage({viewport:{width:1360,height:850}});
  page.setDefaultTimeout(3500);
  const errors = [], network = [];
  page.on("pageerror", e => {errors.push(e.message); console.error(e.stack);});
  const origin = "http://127.0.0.1:8024";
  const hook = [
    "window.check = { setView, openKnowledgePage, convertNoteToTodo, convertNoteToKnowledge, parseNoteForTodo, detectNoteDateSuggestion, getKnowledgeRootId, openNoteActionModal, openNoteSourcePreview, openTodoDialog, openEntry, saveRemote, deleteRemote, syncCloudEntries, exportBackupFile,",
    "get entries(){return entries}, get pending(){return readPendingSyncIds()},",
    "get deletes(){return readPendingDeleteIds()}, persistLocal,",
    "attach(client){cloud = client; session = client ? {user:{id:'owner'}} : null;},",
    "fetchLinkMetadata, showConfirmDialog, showModal, closeModal, flushKnowledgeSaves, OverlayStore };"
  ].join("\n");
  const extra = "window.kbCheck = {savePage, serializeBlocksClipboardPayload, parseClipboardHtmlToBlocks, blocksToPlainText, applyUndoRedo};";
  await page.route("**/*",async route => {
    const {origin:host,pathname} = new URL(route.request().url());
    if (host !== origin) { network.push(host); return route.abort(); }
    const file = pathname === "/" ? "index.html" : pathname.slice(1);
    if (!/^[\w.-]+\.(js|html|svg|css|webmanifest)$/.test(file)) return route.abort();
    let body = file === "config.js" ? "export const SUPABASE_URL='',SUPABASE_PUBLISHABLE_KEY='';" : await readFile(new URL("../"+file,import.meta.url),"utf8");
    if (file === "app.js") body += "\n"+hook;
    if (file === "knowledge.js") body += "\n"+extra;
    return route.fulfill({body, contentType: ({"js":"application/javascript","html":"text/html","css":"text/css","svg":"image/svg+xml"})[file.split(".").at(-1)] || "application/json"});
  });
  const demo = "synthetic-legacy-fixture";
  const seed = ["base","a","b","c"].map(id => ({id,kind:"knowledge",title:id,tags:[],content:"",
    createdAt:"2026-01-01T12:00:00.000Z",updatedAt:"2026-01-01T12:00:00.000Z",
    data:id==="base"?{entityType:"kb",name:"base"}:{entityType:"doc",parentId:"base",blocks:
      id==="c"?[{id:"acct",type:"card",cardStyle:"account",account:"demo",password:demo,title:"sample"}]:
        [{id:"toggle-"+id,type:"toggle",html:"旧标题",text:"旧详情",open:true}]}
  }));
  assert.ok(!JSON.stringify({entries:seed,preCloudEntries:seed},omitPasswords).includes(demo));
  await page.addInitScript(seed=>{
    if (!localStorage.getItem("shipage.entries.v1")) {
      localStorage.setItem("shipage.entries.v1",JSON.stringify(seed));
      localStorage.setItem("shipage.entries.v1.pre-cloud",JSON.stringify(seed));
      localStorage.setItem("tianzi.default-view.v1","knowledge");
    }
  },seed);
  await page.goto(origin);
  assert.deepEqual(errors,[]);
  await page.evaluate(()=>check.openKnowledgePage("a"));
  const title = page.locator('[data-kb-editable="toggle-a"]').first();
  const details = page.locator('[data-kb-toggle-detail="toggle-a"]').first();
  assert.equal(await details.inputValue(),"旧详情");
  await details.fill("第一行\n第二行 <正文>");
  await title.fill("新标题");
  assert.equal(await page.evaluate(()=>check.entries.find(x=>x.id==="a").content),"新标题\n第一行\n第二行 <正文>");
  const clipboard = await page.evaluate(()=>{
    const doc=check.entries.find(x=>x.id==="a");
    const payload=kbCheck.serializeBlocksClipboardPayload(doc.data.blocks);
    const block=kbCheck.parseClipboardHtmlToBlocks(payload.html).blocks[0];
    return [block.detail,block.text,payload.text];
  });
  assert.deepEqual(clipboard.slice(0,2),["第一行\n第二行 <正文>","新标题"]);
  assert.ok(clipboard[2].includes("第二行"));
  await page.reload();
  await page.evaluate(()=>check.openKnowledgePage("a"));
  assert.equal(await details.inputValue(),"第一行\n第二行 <正文>");
  await title.fill("再改一次标题");
  await page.evaluate(()=>kbCheck.applyUndoRedo(check.entries.find(e=>e.id==="a"),"undo"));
  assert.equal(await details.inputValue(),"第一行\n第二行 <正文>");
  assert.equal(await title.textContent(),"新标题");
  console.log("PASS legacy toggle, title, detail, index, copy, reload and undo");

  await page.evaluate(()=>check.openKnowledgePage("c"));
  assert.equal(await page.locator('[data-kb-card-editable][data-field="password"]').first().textContent(), demo);
  assert.ok(!await page.evaluate(secret=>kbCheck.blocksToPlainText(check.entries.find(x=>x.id==="c").data.blocks).includes(secret), demo));
  assert.ok(await page.evaluate(secret=>kbCheck.serializeBlocksClipboardPayload(check.entries.find(x=>x.id==="c").data.blocks).html.includes(secret), demo));
  async function beginBackup() {
    await page.evaluate(()=>{ void check.exportBackupFile(); });
    await page.locator("#app-confirm-checkbox").waitFor({state:"visible"});
    assert.equal(await page.isChecked("#app-confirm-checkbox"),false);
  }
  async function finishBackup(include=false) {
    if(include) await page.check("#app-confirm-checkbox");
    const downloaded=page.waitForEvent("download");
    await page.click("#app-confirm-ok");
    const item=await downloaded;
    assert.equal(item.suggestedFilename().includes("含明文密码"),include);
    return readFile(await item.path(),"utf8");
  }
  await beginBackup();
  const backup=await finishBackup();
  assert.ok(!backup.includes(demo));
  assert.equal(JSON.parse(backup).entries.length,4);
  await beginBackup();
  const withOld=JSON.parse(await finishBackup(true));
  assert.equal(withOld.entries.find(e=>e.id==="c").data.blocks[0].password,demo);
  assert.ok(!JSON.stringify(withOld.preCloudEntries).includes(demo));
  await beginBackup();
  await page.check("#app-confirm-checkbox");
  await page.keyboard.press("Escape");
  await page.locator("#app-confirm-modal").waitFor({state:"hidden"});
  await beginBackup();
  await page.click("#app-confirm-cancel");
  await page.evaluate(()=>localStorage.setItem("tianzi.link-preview.v1","ask"));
  const privacy=await page.evaluate(async()=>{
    let prompted=0;
    for (const url of ["https://example.org/?t=a","http://localhost/","https://127.0.0.1/","https://example.org/#hidden","https://example.org/private"]) {
      await check.fetchLinkMetadata(url,async()=>{prompted++;return false;});
    }
    return prompted;
  });
  assert.equal(privacy,1);
  assert.ok(!network.some(s=>s.includes("iframe.ly")));
  await page.evaluate(()=>localStorage.removeItem("tianzi.link-preview.v1"));
  const previewCalls=[];
  await page.route("https://open.iframe.ly/**",async route=>{
    previewCalls.push(new URL(route.request().url()).searchParams.get("url"));
    await route.fulfill({json:{meta:{title:"公开文章标题",description:"示例介绍"}}});
  });
  const smart=await page.evaluate(async()=>{
    const link=await import("./link-rich.js?v=preview-smart-1");
    let prompts=0;
    const run=url=>check.fetchLinkMetadata(url,()=>{prompts++;return false;});
    for(const url of ["https://example.org/share/demo","https://example.org/private","http://example.org/",
      "https://example.org/blog/post?token=test","https://example.org/blog/%73hare/secret","https://192.168.1.1/",
      "https://example.org/reset/demo","https://docs.google.com/document/d/abc","https://example.org/blog/demo#private"]) await run(url);
    const url="https://example.org/article/synthetic";
    const results=await Promise.all([run(url),run(url)]);
    await run(url);
    link.setPreviewMode("off");
    await run("https://example.org/article/another");
    link.setPreviewMode("smart");
    return [prompts,results.map(r=>r?.siteTitle)];
  });
  assert.deepEqual(smart,[0,["公开文章标题","公开文章标题"]]);
  assert.deepEqual(previewCalls,["https://example.org/article/synthetic"]);
  console.log("PASS preview privacy rules, smart requests, shared cache and opt-out");

  // 验证单卡与多列 cardRow 明文账号卡：直接展示、行内编辑、复制、编辑弹窗修改、云端同步、刷新直显与可选明文导出
  const secret2 = "plain-row-secret-2", secret3 = "plain-row-secret-3";
  await page.evaluate(({ secret2, secret3 }) => {
    const docB = check.entries.find((e) => e.id === "b");
    docB.data.blocks.push({
      id: "row-plain",
      type: "cardRow",
      ratios: [0.5, 0.5],
      columns: [
        { id: "acct-row-1", type: "card", cardStyle: "account", account: "row1", title: "并排卡1", password: secret2 },
        { id: "acct-row-2", type: "card", cardStyle: "account", account: "row2", title: "并排卡2", password: secret3 }
      ]
    });
    check.persistLocal();
  }, { secret2, secret3 });

  await page.reload();
  await page.evaluate(() => check.openKnowledgePage("c"));
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-field="password"]').textContent(), demo);
  const changed = "direct-edited-密码<&>";
  const pwdEl = page.locator('[data-kb-card-id="acct"] [data-field="password"]');
  await pwdEl.click();
  await pwdEl.fill(changed);
  assert.equal(await page.evaluate(() => check.entries.find((e) => e.id === "c").data.blocks[0].password), changed);
  await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (v) => { window.testCopy = v; } } }));
  await page.click('[data-kb-card-id="acct"] [data-kb-account-copy="password"]');
  assert.equal(await page.evaluate(() => window.testCopy), changed);

  // 编辑内容弹窗也可直接编辑密码，且云端同步完整上传明文密码
  await page.locator('[data-kb-card-id="acct"] [data-kb-card-edit-btn="acct"]').click({ force: true });
  assert.equal(await page.inputValue("[data-kb-ce-password]"), changed);
  const popoverChanged = "popover-edited-密码-99";
  await page.fill("[data-kb-ce-password]", popoverChanged);
  await page.click('#kb-picker-popover button[type="submit"]');
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-field="password"]').textContent(), popoverChanged);
  const syncedPlain = await page.evaluate(async () => {
    const item = check.entries.find((e) => e.id === "c");
    let uploaded;
    check.attach({ from: () => ({ upsert: async (row) => { uploaded = row; return {}; } }) });
    await check.saveRemote(item);
    check.attach(null);
    return uploaded?.data?.blocks?.[0]?.password;
  });
  assert.equal(syncedPlain, popoverChanged);

  // 导出备份：默认不含密码；勾选后直接导出全部活跃账号卡明文（含多列 cardRow），仍排除登录前快照
  await beginBackup();
  const noSecrets = await finishBackup(false);
  assert.ok(!noSecrets.includes(popoverChanged) && !noSecrets.includes(secret2) && !noSecrets.includes(secret3));
  await beginBackup();
  const unmasked = JSON.parse(await finishBackup(true));
  assert.equal(unmasked.entries.find((e) => e.id === "c").data.blocks[0].password, popoverChanged);
  assert.equal(unmasked.entries.find((e) => e.id === "b").data.blocks[1].columns[0].password, secret2);
  assert.equal(unmasked.entries.find((e) => e.id === "b").data.blocks[1].columns[1].password, secret3);
  assert.ok(!JSON.stringify(unmasked.preCloudEntries).includes(demo));
  console.log("PASS direct plaintext account card edit, popover, copy, sync and opt-in export");

  await page.click("[data-kb-back-home]");
  async function singleBackup(include) {
    await page.locator('[data-kb-base-id="base"]').first().hover();
    await page.locator('[data-kb-base-menu="base"]').first().click();
    await page.click('[data-kb-bm="export"]');
    await page.locator("#app-confirm-checkbox").waitFor();
    assert.equal(await page.isChecked("#app-confirm-checkbox"),false);
    return finishBackup(include);
  }
  const single=JSON.parse(await singleBackup(true));
  assert.equal(single.pages.find(x=>x.id==="c").data.blocks[0].password,popoverChanged);
  assert.ok(!single.preCloudEntries);
  assert.ok(!(await singleBackup(false)).includes(popoverChanged));
  await page.evaluate(()=>check.setView("notes"));
  await page.click("#settings-button");
  await page.click("#settings-preview");
  await page.locator("#app-select-sheet-options [data-app-select-idx='2']").click();
  await page.waitForFunction(()=>document.getElementById("settings-preview-label").textContent==="关闭");
  await page.click("#settings-preview");
  await page.locator("#app-select-sheet-options [data-app-select-idx='0']").click();
  await page.waitForFunction(()=>document.getElementById("settings-preview-label").textContent==="智能获取");
  await page.keyboard.press("Escape");
  async function pasteTest(selector,url){
    const el=page.locator(selector).first();
    await el.focus();
    await el.evaluate((target,href)=>{
      const data=new DataTransfer(); data.setData("text/plain",href);
      target.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
    },url);
    await page.waitForFunction(selector=>document.querySelector(selector)?.querySelector("a")?.dataset.siteTitle==="公开文章标题",selector);
    assert.ok(!await page.isVisible("#app-confirm-modal"));
  }
  await pasteTest("#inline-note-content","https://www.bilibili.com/video/BV12345678/");
  await page.evaluate(()=>{check.setView("knowledge");check.openKnowledgePage("b")});
  await pasteTest('[data-kb-editable="toggle-b"]',"https://zhuanlan.zhihu.com/p/123456");
  assert.equal(previewCalls.length,3);
  console.log("PASS single KB export, settings, pasted links in notes and knowledge");

  // 验证新增空白账号卡在移动端直接输入密码、跨页移动与保留密码
  await page.evaluate(()=>{
    const page=check.entries.find(e=>e.id==="c");
    page.data.blocks.push({id:"new-card",type:"card",cardStyle:"account",title:"新卡测试",account:"demo2",password:""});
    check.persistLocal();
  });
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>check.openKnowledgePage("c",{enterEditMode:true}));
  const longSecret="test-only-".repeat(6)+"新密码";
  const newPwdEl = page.locator('[data-kb-card-id="new-card"] [data-field="password"]').first();
  await newPwdEl.click();
  await newPwdEl.fill(longSecret);
  assert.equal(await page.evaluate(() => check.entries.find(e=>e.id==="c").data.blocks.find(b=>b.id==="new-card").password), longSecret);
  await page.setViewportSize({width:1360,height:850});
  console.log("PASS new account card direct input & mobile layout");
  await page.evaluate(()=>check.openKnowledgePage("c",{enterEditMode:true}));
  await page.locator('[data-kb-block="new-card"]').first().hover();
  await page.locator('[data-kb-block-menu="new-card"]').first().click();
  await page.click('[data-kb-bact="move-page"]');
  await page.click('[data-kb-bmove="a"]');
  await page.evaluate(()=>check.openKnowledgePage("a",{enterEditMode:true}));
  assert.equal(await page.locator('[data-kb-card-id] [data-field="password"]').first().textContent(), longSecret);
  console.log("PASS cross-page move preserves plaintext password");
  await page.evaluate(seed=>{
    localStorage.setItem("shipage.entries.v1",JSON.stringify(seed));
    localStorage.setItem("shipage.mode.v1","local");
  },seed);
  await page.reload();
  await page.evaluate(()=>check.openKnowledgePage("c"));
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-field="password"]').textContent(), demo);
  console.log("PASS link consent, plaintext card reload and redaction");

  const result = await page.evaluate(async () => {
    const sample = check.entries;
    const a = sample.find(x=>x.id==="a"), b = sample.find(x=>x.id==="b");
    const calls=[], wait=ms=>new Promise(r=>setTimeout(r,ms));
    let server = [], broken = false, offline = false;
    const client = { from:()=>({
      select(){return this;}, eq(){return this;}, order(){return this;},
      range(start,end){
        if (start && broken) return {error:new Error("interrupted")};
        return {count:server.length,data:server.slice(start,Math.min(start+2,end+1))};
      },
      async upsert(row){
        await wait(8);
        if(offline) return {error:new Error("offline")};
        calls.push(row.id);
        server=server.filter(x=>x.id!==row.id).concat(row).sort((x,y)=>x.id.localeCompare(y.id));
        return {};
      },
      delete(){return {eq:async(_,id)=>{if(offline)return {error:new Error("offline")};server=server.filter(x=>x.id!==id);return {};}};}
    }) };
    const status=()=>document.getElementById("sync-label").textContent;
    check.attach(client);
    check.flushKnowledgeSaves();
    await wait(30);
    calls.length=0;
    for (const item of [a,b,a]) kbCheck.savePage(item);
    await wait(640);
    const queued=calls.slice().sort();
    const outstanding=check.pending.slice();
    const backup=localStorage.getItem("shipage.entries.v1");
    broken=true;
    const ok=await check.syncCloudEntries({silent:true});
    const failed=[ok,status(),localStorage.getItem("shipage.entries.v1")===backup, check.entries.length];
    broken=false;
    const plainCard = sample.find(x => x.id === "c");
    plainCard.data.blocks[0].password = "fixture-plain-sync";
    const uploadedPlain = await check.saveRemote(plainCard);
    const plainSyncResult = [uploadedPlain, check.pending.includes(plainCard.id), server.some(row => row.data.blocks?.some(b => b.password === "fixture-plain-sync"))];
    a.updatedAt=new Date(Date.now()+100).toISOString();
    a.title="older";
    const stale=check.saveRemote(a);
    await wait(2);
    a.updatedAt=new Date(Date.now()+200).toISOString();
    a.title="latest";
    const fresh=check.saveRemote(a);
    await stale;
    const oldAckKept=check.pending.includes(a.id);
    await fresh;
    const latest=[server.find(row=>row.id==="a").title,check.pending.length];
    offline=true;
    a.title="resend";a.updatedAt=new Date(Date.now()+300).toISOString();
    await check.saveRemote(a);
    const offlineKept=check.pending.includes(a.id);
    offline=false;
    const retried=await check.syncCloudEntries({silent:true});
    await wait(50);
    const resend=[retried,server.find(row=>row.id==="a").title,check.pending.length];
    const doomed=check.entries.find(x=>x.id==="b");
    kbCheck.savePage(doomed);
    check.entries.splice(check.entries.indexOf(doomed),1);
    offline=true;
    await check.deleteRemote(doomed.id);
    offline=false;
    await check.syncCloudEntries({silent:true});
    await wait(600);
    const removed=[check.entries.some(e=>e.id==="b"),server.some(e=>e.id==="b"),check.deletes.length];
    const original=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==="shipage.entries.v1")throw new DOMException("test","QuotaExceededError");
      return original.call(this,key,value);
    };
    const quota=[check.persistLocal(),status()];
    Storage.prototype.setItem=original;
    check.persistLocal();
    check.attach(null);
    return {queued,outstanding,failed,plainSyncResult,oldAckKept,latest,offlineKept,resend,removed,quota};
  });
  assert.deepEqual(result,{
    queued:["a","b","base"],outstanding:[],failed:[false,"云端读取不完整",true,4],
    plainSyncResult:[true,false,true],oldAckKept:true,latest:["latest",0],offlineKept:true,
    resend:[true,"resend",0],removed:[false,false,0],quota:[false,"本机保存失败，请导出"]
  });
  console.log("PASS browser save queue, delayed ack, count, offline resend/delete, storage failure");

  const converted=await page.evaluate(async()=>{
    const sizes=[184,4100];
    const out=[];
    for(const size of sizes) {
      const id="note-"+size;
      check.entries.push({id,kind:"notes",content:"长".repeat(size),tags:[],data:{},createdAt:new Date().toISOString()});
      await check.convertNoteToTodo(id,{deleteOriginal:size>4000});
      const row=check.entries.find(item=>item.data.fromNoteId===id);
      out.push([row.title.length,row.content.length,Boolean(check.entries.find(item=>item.id===id).data.trashedAt)]);
    }
    check.attach({from:()=>({upsert:async()=>({error:new Error("offline")})})});
    await check.convertNoteToKnowledge("note-184",{deleteOriginal:true});
    out.push(Boolean(check.entries.find(item=>item.id==="note-184").data.trashedAt));
    check.attach(null);
    return out;
  });
  assert.deepEqual(converted,[[120,184,false],[120,4000,false],false]);
  console.log("PASS long conversions and failed upload preserve original");

  const stage1 = await page.evaluate(async () => {
    const refNow = new Date(2026, 5, 10, 10, 0, 0, 0);
    const d1 = check.detectNoteDateSuggestion("明天下午3点发设计方案", refNow);
    const d2 = check.detectNoteDateSuggestion("下周三上午10点半评审", refNow);
    const d1Date = d1 ? new Date(d1.iso) : null;
    const d2Date = d2 ? new Date(d2.iso) : null;

    const noteId = "note-stage1-multi";
    check.entries.unshift({
      id: noteId,
      kind: "notes",
      title: "客户觉得首页像说明书",
      content: "客户觉得首页像说明书\n明天下午3点发两版设计方案",
      tags: ["随笔", "客户"],
      data: { richText: false },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    await check.convertNoteToTodo(noteId, { dueStart: d1?.iso || "" });
    const todo = check.entries.find((e) => e.kind === "todos" && e.data?.fromNoteId === noteId);

    const checkNoteId = "note-stage1-checklist";
    check.entries.unshift({
      id: checkNoteId,
      kind: "notes",
      title: "上线前核对",
      content: `<div>上线前核对</div><div class="note-todo-item" data-todo="1" data-done="1"><span class="note-todo-check" data-todo-check="1"></span><span class="note-todo-text" data-todo-text="1">备份数据</span></div><div class="note-todo-item" data-todo="1" data-done="0"><span class="note-todo-check" data-todo-check="1"></span><span class="note-todo-text" data-todo-text="1">发布版本</span></div>`,
      tags: ["发布"],
      data: { richText: true },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });
    await check.convertNoteToTodo(checkNoteId);
    const checkTodo = check.entries.find((e) => e.kind === "todos" && e.data?.fromNoteId === checkNoteId);

    await check.convertNoteToKnowledge(noteId, { targetKbId: "" });
    const unfiledDoc = check.entries.find((e) => e.kind === "knowledge" && e.data?.fromNoteId === noteId);
    const unfiledRoot = unfiledDoc ? check.getKnowledgeRootId(unfiledDoc.id) : "missing";

    check.setView("notes");
    const noteCardLinks = document.querySelectorAll(".note-card .note-derived-pill").length;
    check.setView("todos");
    const todoCardSources = document.querySelectorAll(".todo-task .todo-source-bar").length;

    return {
      d1Hour: d1Date ? [d1Date.getDate(), d1Date.getHours(), d1Date.getMinutes()] : null,
      d2Hour: d2Date ? [d2Date.getDate(), d2Date.getHours(), d2Date.getMinutes()] : null,
      plainSubs: todo?.data?.subtasks?.length,
      plainHasBody: Boolean(todo?.content?.includes("希望") || todo?.content?.includes("明天下午3点")),
      inheritedTags: todo?.tags || [],
      hasDue: Boolean(todo?.data?.dueStart),
      checklistSubs: checkTodo?.data?.subtasks?.map((s) => [s.title, s.completed]),
      unfiledRoot,
      unfiledDocId: unfiledDoc?.id || "",
      todoId: todo?.id || "",
      noteId,
      noteCardLinks,
      todoCardSources
    };
  });
  assert.deepEqual(stage1.d1Hour, [11, 15, 0]);
  assert.deepEqual(stage1.d2Hour, [17, 10, 30]);
  assert.equal(stage1.plainSubs, 0);
  assert.equal(stage1.plainHasBody, true);
  assert.deepEqual(stage1.inheritedTags, ["客户"]);
  assert.equal(stage1.hasDue, true);
  assert.deepEqual(stage1.checklistSubs, [["备份数据", true], ["发布版本", false]]);
  assert.equal(stage1.unfiledRoot, null);
  assert.equal(stage1.noteCardLinks, 0);
  assert.equal(stage1.todoCardSources, 0);

  await page.evaluate(() => check.setView("knowledge"));
  await page.locator(".kb-unfiled-card").waitFor();
  await page.evaluate((docId) => check.openKnowledgePage(docId), stage1.unfiledDocId);
  await page.locator(".kb-source-pill").waitFor();
  await page.locator(".kb-archive-btn").waitFor();

  await page.evaluate((todoId) => { check.setView("todos"); check.openTodoDialog("task", todoId); }, stage1.todoId);
  await page.locator("#todo-modal .todo-source-open-btn").click();
  await page.locator("#note-source-preview-modal").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#note-source-preview-modal").waitFor({ state: "hidden" });
  assert.equal(await page.locator("#todo-modal").isVisible(), true);
  await page.keyboard.press("Escape");
  await page.locator("#todo-modal").waitFor({ state: "hidden" });
  console.log("PASS Stage 1 date regex, tag inherit, non-mis-split, unfiled inbox, minimal list cards & L3 preview stack");

  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>check.setView("notes"));
  await page.locator("[data-bnav-center-add]").first().click();
  await page.locator("#modal-note-content").waitFor();
  await page.evaluate(()=>check.showConfirmDialog({title:"确认",desc:"确认测试"}).then(()=>true).catch(()=>false) && true);
  await page.locator("#app-confirm-cancel").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#app-confirm-cancel").waitFor({state:"hidden"});
  assert.equal(await page.locator("#modal-note-content").isVisible(),true);
  console.log("PASS mobile capture, confirmation dismisses above note sheet");

  // 验证顶栏全局搜索防浏览器密码自动填充回归：
  // 1) 全站不得在 #auth-form / #password-form 之外出现任何 type="password"
  // 2) #global-search 必须隔离在独立 <form role="search"> 中、初始只读防自动填充，静默注入会被立即清空
  // 3) 桌面端点击/按键、移动端点击搜索图标均可立即解锁输入，Enter 不触发刷新，清空失焦后重新上锁
  await page.setViewportSize({width:1360,height:850});
  await page.reload();
  const autofillGuard = await page.evaluate(() => {
    const strayPasswords = [...document.querySelectorAll('input[type="password"]')]
      .filter((el) => !el.closest("#auth-form, #password-form"))
      .map((el) => el.id || el.name || el.outerHTML.slice(0, 60));
    const search = document.querySelector("#global-search");
    const form = search?.closest("form");
    const initial = {
      strayPasswords,
      formId: form?.id || "",
      formRole: form?.getAttribute("role") || "",
      readOnlyOnLoad: Boolean(search?.readOnly),
      valueOnLoad: search?.value ?? null
    };
    // 模拟浏览器在未聚焦/未交互时静默写入邮箱并触发 input
    search.value = "owner@example.com";
    search.dispatchEvent(new Event("input", { bubbles: true }));
    const afterSilentInput = {
      value: search.value,
      readOnly: search.readOnly
    };
    return { initial, afterSilentInput };
  });
  assert.deepEqual(autofillGuard.initial, {
    strayPasswords: [],
    formId: "global-search-form",
    formRole: "search",
    readOnlyOnLoad: true,
    valueOnLoad: ""
  });
  assert.deepEqual(autofillGuard.afterSilentInput, { value: "", readOnly: true });
  await page.click("#global-search");
  assert.equal(await page.evaluate(() => document.querySelector("#global-search").readOnly), false);
  await page.keyboard.type("base");
  await page.keyboard.press("Enter");
  assert.equal(await page.inputValue("#global-search"), "base");
  await page.keyboard.press("Escape");
  assert.equal(await page.inputValue("#global-search"), "");
  await page.evaluate(() => document.querySelector("#global-search").blur());
  assert.equal(await page.evaluate(() => document.querySelector("#global-search").readOnly), true);
  await page.setViewportSize({width:390,height:844});
  await page.click("#mobile-search-toggle");
  assert.equal(await page.evaluate(() => {
    const el = document.querySelector("#global-search");
    return document.activeElement === el && !el.readOnly;
  }), true);
  console.log("PASS global search form isolation, stray-password ban & autofill guard");

  // 移动端知识库页面右上角菜单与阅读模式开关验证（含 390px 标准机、360px 窄屏机、桌面宽屏与浮层互斥）
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(() => { check.setView("knowledge"); check.openKnowledgePage("a"); });
  const kb390Init = await page.evaluate(() => ({
    readMode: document.querySelector(".kb-editor-shell")?.classList.contains("is-read-mode"),
    readBtnVisible: getComputedStyle(document.querySelector(".kb-tabbar-actions [data-kb-toggle-read-mode]")).display !== "none",
    readBtnPressed: document.querySelector(".kb-tabbar-actions [data-kb-toggle-read-mode]")?.getAttribute("aria-pressed"),
    editableAttr: document.querySelector('[data-kb-editable="toggle-a"]')?.getAttribute("contenteditable")
  }));
  assert.deepEqual(kb390Init, { readMode: true, readBtnVisible: true, readBtnPressed: "true", editableAttr: "false" });
  await page.click("[data-kb-page-menu-toggle]");
  const kb390MenuOpen = await page.evaluate(() => {
    const menu = document.querySelector("#overlay-popover-root .kb-page-menu");
    const sw = menu?.querySelector(".kb-menu-item-read-mode");
    const track = sw?.querySelector(".kb-menu-switch-track");
    const divider = menu?.querySelector(".kb-menu-divider-read-mode");
    const fav = menu?.querySelector("[data-kb-toggle-fav]");
    return {
      inPortal: Boolean(menu && !menu.hidden),
      isMobilePane: Boolean(menu?.classList.contains("is-mobile-pane")),
      isCompactPane: Boolean(menu?.classList.contains("is-compact-pane")),
      switchVisible: Boolean(sw && getComputedStyle(sw).display !== "none"),
      switchRole: sw?.getAttribute("role"),
      switchChecked: sw?.getAttribute("aria-checked"),
      trackOn: Boolean(track?.classList.contains("is-on")),
      dividerVisible: Boolean(divider && getComputedStyle(divider).display !== "none"),
      favVisible: Boolean(fav && getComputedStyle(fav).display !== "none"),
      zIndex: menu ? getComputedStyle(menu).zIndex : ""
    };
  });
  assert.deepEqual(kb390MenuOpen, {
    inPortal: true,
    isMobilePane: true,
    isCompactPane: false,
    switchVisible: true,
    switchRole: "switch",
    switchChecked: "true",
    trackOn: true,
    dividerVisible: true,
    favVisible: false,
    zIndex: "200"
  });
  // 再次点击右上角 ⋯ 按钮应干净关闭，不发生闪回重开
  await page.click("[data-kb-page-menu-toggle]");
  assert.equal(await page.evaluate(() => check.OverlayStore.getOverlayState().activePopoverId), null);
  // 重新打开并点击阅读模式开关，应关闭菜单、切换为编辑模式
  await page.click("[data-kb-page-menu-toggle]");
  await page.click("#overlay-popover-root .kb-page-menu .kb-menu-item-read-mode");
  const kb390AfterOff = await page.evaluate(() => ({
    activePopoverId: check.OverlayStore.getOverlayState().activePopoverId,
    readMode: document.querySelector(".kb-editor-shell")?.classList.contains("is-read-mode"),
    readBtnPressed: document.querySelector(".kb-tabbar-actions [data-kb-toggle-read-mode]")?.getAttribute("aria-pressed"),
    editableAttr: document.querySelector('[data-kb-editable="toggle-a"]')?.getAttribute("contenteditable")
  }));
  assert.deepEqual(kb390AfterOff, { activePopoverId: null, readMode: false, readBtnPressed: "false", editableAttr: "true" });
  // 再次打开 ⋯，开关应显示关，点击后重新开启阅读模式
  await page.click("[data-kb-page-menu-toggle]");
  assert.equal(await page.getAttribute("#overlay-popover-root .kb-page-menu .kb-menu-item-read-mode", "aria-checked"), "false");
  await page.click("#overlay-popover-root .kb-page-menu .kb-menu-item-read-mode");
  assert.equal(await page.evaluate(() => document.querySelector(".kb-editor-shell")?.classList.contains("is-read-mode")), true);
  // 打开 L3 命令面板弹窗时，已打开的 ⋯ 菜单应自动重置为 null
  await page.click("[data-kb-page-menu-toggle]");
  assert.ok(await page.evaluate(() => Boolean(check.OverlayStore.getOverlayState().activePopoverId)));
  await page.click("[data-kb-tabbar-search]");
  assert.equal(await page.evaluate(() => check.OverlayStore.getOverlayState().activePopoverId), null);
  await page.keyboard.press("Escape");

  // 360px 窄屏移动端：顶栏仍保留阅读模式按钮，且 ⋯ 菜单同时显示阅读模式开关与收藏页面
  await page.setViewportSize({width:360,height:800});
  await page.evaluate(() => check.openKnowledgePage("a"));
  assert.equal(await page.evaluate(() => getComputedStyle(document.querySelector(".kb-tabbar-actions [data-kb-toggle-read-mode]")).display !== "none"), true);
  await page.click("[data-kb-page-menu-toggle]");
  const kb360Menu = await page.evaluate(() => {
    const menu = document.querySelector("#overlay-popover-root .kb-page-menu");
    const sw = menu?.querySelector(".kb-menu-item-read-mode");
    const fav = menu?.querySelector("[data-kb-toggle-fav]");
    return {
      isMobilePane: Boolean(menu?.classList.contains("is-mobile-pane")),
      isCompactPane: Boolean(menu?.classList.contains("is-compact-pane")),
      switchVisible: Boolean(sw && getComputedStyle(sw).display !== "none"),
      switchChecked: sw?.getAttribute("aria-checked"),
      favVisible: Boolean(fav && getComputedStyle(fav).display !== "none")
    };
  });
  assert.deepEqual(kb360Menu, { isMobilePane: true, isCompactPane: true, switchVisible: true, switchChecked: "true", favVisible: true });
  await page.keyboard.press("Escape");
  assert.equal(await page.evaluate(() => check.OverlayStore.getOverlayState().activePopoverId), null);

  // 桌面宽屏（1360px）：保持原行为，⋯ 菜单内隐藏紧凑项，顶栏直接展示阅读模式图标
  await page.setViewportSize({width:1360,height:850});
  await page.evaluate(() => check.openKnowledgePage("a"));
  await page.click("[data-kb-page-menu-toggle]");
  const kbDesktopMenu = await page.evaluate(() => {
    const menu = document.querySelector("#overlay-popover-root .kb-page-menu");
    const sw = menu?.querySelector(".kb-menu-item-read-mode");
    return {
      isMobilePane: Boolean(menu?.classList.contains("is-mobile-pane")),
      isCompactPane: Boolean(menu?.classList.contains("is-compact-pane")),
      switchVisible: Boolean(sw && getComputedStyle(sw).display !== "none")
    };
  });
  assert.deepEqual(kbDesktopMenu, { isMobilePane: false, isCompactPane: false, switchVisible: false });
  await page.keyboard.press("Escape");
  console.log("PASS mobile KB top-right reading mode switch (390px/360px/desktop & overlay exclusion)");

  // 账号卡：简介手动复制不被块级剪贴板劫持、简介点击复制与删除按钮在左侧、新增 2FA 与自动验证码识别器及导出过滤
  await page.evaluate(() => {
    check.setView("knowledge");
    check.openKnowledgePage("c", { enterEditMode: true });
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (v) => { window.testCopy = v; } } });
  });
  const sumEl = page.locator('[data-kb-card-id="acct"] [data-kb-card-editable][data-field="summary"]').first();
  await sumEl.click();
  await sumEl.fill("第一行简介内容\n第二行简介内容");
  assert.equal(await page.evaluate(() => check.entries.find((e) => e.id === "c").data.blocks[0].summary), "第一行简介内容\n第二行简介内容");
  // 验证简介行「删除」按钮在「点击复制」左侧
  const summaryBtnLayout = await page.evaluate(() => {
    const row = document.querySelector('[data-kb-card-id="acct"] [data-field="summary"]')?.closest(".kb-account-row");
    const btns = [...(row?.querySelectorAll(".kb-account-actions button") || [])];
    const delRect = btns[0]?.getBoundingClientRect();
    const copyRect = btns[1]?.getBoundingClientRect();
    return {
      count: btns.length,
      firstIsDel: btns[0]?.hasAttribute("data-kb-account-del-summary"),
      secondIsCopy: btns[1]?.getAttribute("data-kb-account-copy") === "summary",
      delLeftOfCopy: Boolean(delRect && copyRect && delRect.right <= copyRect.left + 1)
    };
  });
  assert.deepEqual(summaryBtnLayout, { count: 2, firstIsDel: true, secondIsCopy: true, delLeftOfCopy: true });
  // 验证简介点击复制按钮
  await page.click('[data-kb-card-id="acct"] [data-kb-account-copy="summary"]');
  assert.equal(await page.evaluate(() => window.testCopy), "第一行简介内容\n第二行简介内容");
  // 验证手动选中简介文字并触发 copy 事件时，不调用 preventDefault（不再混出整卡标题+账号+异常 HTML）
  const manualCopyEdit = await page.evaluate(() => {
    const ed = document.querySelector('[data-kb-card-id="acct"] [data-field="summary"]');
    ed.focus();
    const range = document.createRange();
    range.selectNodeContents(ed);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const dt = new DataTransfer();
    const ev = new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: dt });
    ed.dispatchEvent(ev);
    return { defaultPrevented: ev.defaultPrevented, plainSet: dt.getData("text/plain"), htmlSet: dt.getData("text/html") };
  });
  assert.deepEqual(manualCopyEdit, { defaultPrevented: false, plainSet: "", htmlSet: "" });

  // 新增 2FA：点击「＋ 2FA」后自动出现 2FA 密钥行与验证码识别器行
  await page.click('[data-kb-card-id="acct"] .kb-account-add-2fa-btn');
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-field="totpSecret"]').isVisible(), true);
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-kb-totp-display="acct"]').isVisible(), true);
  const totpBtnLayout = await page.evaluate(() => {
    const row = document.querySelector('[data-kb-card-id="acct"] [data-field="totpSecret"]')?.closest(".kb-account-row");
    const btns = [...(row?.querySelectorAll(".kb-account-actions button") || [])];
    const delRect = btns[0]?.getBoundingClientRect();
    const copyRect = btns[1]?.getBoundingClientRect();
    return {
      firstIsDel: btns[0]?.hasAttribute("data-kb-account-del-totp"),
      secondIsCopy: btns[1]?.getAttribute("data-kb-account-copy") === "totpSecret",
      delLeftOfCopy: Boolean(delRect && copyRect && delRect.right <= copyRect.left + 1)
    };
  });
  assert.deepEqual(totpBtnLayout, { firstIsDel: true, secondIsCopy: true, delLeftOfCopy: true });
  const totpEl = page.locator('[data-kb-card-id="acct"] [data-field="totpSecret"]');
  await totpEl.fill("bad-key-0189");
  assert.equal(await page.locator('[data-kb-card-id="acct"] .kb-account-totp-invalid').isVisible(), true);
  const sampleTotp = "JBSW Y3DP EHPK 3PXP";
  await totpEl.fill(sampleTotp);
  const totpDisplay = await page.evaluate(() => ({
    codeText: document.querySelector('[data-kb-card-id="acct"] .kb-account-totp-code')?.textContent || "",
    codeRaw: document.querySelector('[data-kb-card-id="acct"] [data-kb-totp-code]')?.getAttribute("data-kb-totp-code") || "",
    timerText: document.querySelector('[data-kb-card-id="acct"] .kb-account-totp-timer span')?.textContent || ""
  }));
  assert.match(totpDisplay.codeText, /^\d{3} \d{3}$/);
  assert.equal(totpDisplay.codeText.replace(/\s+/g, ""), totpDisplay.codeRaw);
  assert.match(totpDisplay.timerText, /^\d+s$/);
  // 验证 2FA 密钥与动态验证码双点击复制
  await page.click('[data-kb-card-id="acct"] [data-kb-account-copy="totpSecret"]');
  assert.equal(await page.evaluate(() => window.testCopy), sampleTotp);
  await page.click('[data-kb-card-id="acct"] [data-kb-account-copy="totpCode"]');
  assert.match(await page.evaluate(() => window.testCopy), /^\d{6}$/);
  // 验证 otpauth:// 8 位识别
  const otpUri = "otpauth://totp/Tianzi:test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=8&period=30";
  await totpEl.fill(otpUri);
  assert.match(await page.locator('[data-kb-card-id="acct"] .kb-account-totp-code').textContent(), /^\d{4} \d{4}$/);
  await page.click('[data-kb-card-id="acct"] [data-kb-account-copy="totpCode"]');
  assert.match(await page.evaluate(() => window.testCopy), /^\d{8}$/);
  // 全文索引排除 2FA 密钥；导出备份默认过滤 2FA 密钥，勾选明文后包含
  assert.ok(!await page.evaluate((uri) => kbCheck.blocksToPlainText(check.entries.find((e) => e.id === "c").data.blocks).includes(uri), otpUri));
  await beginBackup();
  assert.ok(!(await finishBackup(false)).includes("GEZDGNBVGY3TQOJQ"));
  await beginBackup();
  const backupWithTotp = JSON.parse(await finishBackup(true));
  assert.equal(backupWithTotp.entries.find((e) => e.id === "c").data.blocks[0].totpSecret, otpUri);
  // 移动端 390px 阅读模式与无横向溢出验证
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(() => check.openKnowledgePage("c"));
  const mobileCardCheck = await page.evaluate(() => {
    const card = document.querySelector('[data-kb-card-id="acct"]');
    const sum = card?.querySelector('[data-field="summary"]');
    const range = document.createRange();
    range.selectNodeContents(sum);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const ev = new ClipboardEvent("copy", { bubbles: true, cancelable: true, clipboardData: new DataTransfer() });
    sum.dispatchEvent(ev);
    return {
      noOverflow: Boolean(card && card.scrollWidth <= card.clientWidth + 1),
      readModeCopyNotHijacked: !ev.defaultPrevented,
      add2faHidden: !card?.querySelector(".kb-account-add-2fa-btn") || getComputedStyle(card.querySelector(".kb-account-add-2fa-btn")).display === "none",
      delHidden: [...(card?.querySelectorAll(".kb-account-del-btn") || [])].every((b) => getComputedStyle(b).display === "none"),
      copyButtonsCount: card?.querySelectorAll(".kb-account-copy-btn").length || 0
    };
  });
  assert.deepEqual(mobileCardCheck, { noOverflow: true, readModeCopyNotHijacked: true, add2faHidden: true, delHidden: true, copyButtonsCount: 5 });
  // 切回编辑模式删除 2FA 行应清空并恢复「＋ 2FA」按钮
  await page.setViewportSize({width:1360,height:850});
  await page.evaluate(() => check.openKnowledgePage("c", { enterEditMode: true }));
  await page.click('[data-kb-card-id="acct"] [data-kb-account-del-totp="acct"]');
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-field="totpSecret"]').count(), 0);
  assert.equal(await page.locator('[data-kb-card-id="acct"] [data-kb-totp-display="acct"]').count(), 0);
  assert.equal(await page.locator('[data-kb-card-id="acct"] .kb-account-add-2fa-btn').isVisible(), true);
  console.log("PASS account card summary copy fix, button order, 2FA recognizer, copy & export");

  // 移动端豆包流式 2.0 语音识别韧性回归：
  // 1) 流式实时 AGC 增益（轻声抬升、静音不炸麦、大声不爆音、去直流偏置）与非对称底噪自适应
  // 2) AudioContext suspended 唤醒 + 首帧静音超过旧 850ms 阈值（1.2s）不误杀流式 WebSocket
  // 3) 服务端提前返回 20000003 静音 done / 意外断连时自动重连，不掉入“音频黑洞”
  // 4) 401 会话过期自动刷新 Token 并续连流式，收尾完整产出转写文本
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => check.setView("notes"));
  const voiceResilience = await page.evaluate(async () => {
    const vc = await import("./voice-capture.js?v=voice-a1a-1");
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));

    // (1) Pure DSP: streaming AGC + DC bias removal + adaptive noise floor
    const makeSine = (len, amp, dc = 0) => {
      const out = new Float32Array(len);
      for (let i = 0; i < len; i += 1) out[i] = dc + Math.sin(i * 0.25) * amp;
      return out;
    };
    const int16Peak = (bytes) => {
      const arr = new Int16Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 2);
      let p = 0;
      for (let i = 0; i < arr.length; i += 1) {
        const a = Math.abs(arr[i]);
        if (a > p) p = a;
      }
      return p;
    };
    const rawQuietPeak = int16Peak(vc.encodePcmChunksToStreamBytes([makeSine(2560, 0.015)], 16000));
    const gainState = vc.createStreamGainState();
    const agcQuietPeak1 = int16Peak(vc.encodePcmChunksToStreamBytes([makeSine(2560, 0.015)], 16000, gainState));
    const agcQuietPeak2 = int16Peak(vc.encodePcmChunksToStreamBytes([makeSine(2560, 0.015)], 16000, gainState));
    const silenceState = vc.createStreamGainState();
    vc.encodePcmChunksToStreamBytes([makeSine(2560, 0.0004)], 16000, silenceState);
    const loudPeak = int16Peak(vc.encodePcmChunksToStreamBytes([makeSine(2560, 0.85)], 16000, gainState));
    const loudGainAfter = gainState.gain;
    const dcZeroPeak = int16Peak(vc.encodePcmChunksToStreamBytes([makeSine(2560, 0, 0.025)], 16000, vc.createStreamGainState()));

    let nf = 0.002;
    for (let i = 0; i < 12; i += 1) nf = vc.updateAdaptiveNoiseFloor(nf, 0.0006);
    const nfAfterQuiet = nf;
    for (let i = 0; i < 30; i += 1) nf = vc.updateAdaptiveNoiseFloor(nf, 0.012);
    const nfAfterSoftSpeech = nf;

    // (2) Full controller streaming lifecycle with mocked AudioContext, getUserMedia & WebSocket
    const origGUM = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
    const origAudioCtx = window.AudioContext;
    const origWebSocket = window.WebSocket;
    const origMediaRecorder = window.MediaRecorder;
    const prevCfgRaw = localStorage.getItem(vc.VOICE_ASR_SETTINGS_KEY);

    const sockets = [];
    const processors = [];
    const toasts = [];
    const transcripts = [];
    let backupRecorderCreated = 0;
    let currentToken = "tok-initial";
    let refreshCalls = 0;

    class MockWebSocket {
      static CONNECTING = 0;
      static OPEN = 1;
      static CLOSING = 2;
      static CLOSED = 3;
      constructor(url) {
        this.url = url;
        this.readyState = MockWebSocket.CONNECTING;
        this.binaryType = "arraybuffer";
        this.sentJson = [];
        this.binaryCount = 0;
        this.id = sockets.length + 1;
        sockets.push(this);
        setTimeout(() => {
          if (this.readyState !== MockWebSocket.CONNECTING) return;
          this.readyState = MockWebSocket.OPEN;
          this.onopen?.({});
        }, 10);
      }
      send(data) {
        if (typeof data === "string") {
          const parsed = JSON.parse(data);
          this.sentJson.push(parsed);
          if (parsed.type === "finish") {
            setTimeout(() => {
              if (this.readyState !== MockWebSocket.OPEN) return;
              this.onmessage?.({ data: JSON.stringify({ type: "done", text: "第三句收尾" }) });
            }, 15);
          }
        } else {
          this.binaryCount += 1;
        }
      }
      close() {
        if (this.readyState === MockWebSocket.CLOSED) return;
        this.readyState = MockWebSocket.CLOSED;
        this.onclose?.({});
      }
      emitServer(obj) {
        if (this.readyState !== MockWebSocket.OPEN) return;
        this.onmessage?.({ data: JSON.stringify(obj) });
      }
    }

    class MockAudioContext {
      constructor() {
        this.sampleRate = 16000;
        this.state = "suspended";
        this.destination = {};
      }
      async resume() {
        await wait(20);
        this.state = "running";
      }
      async suspend() {
        this.state = "suspended";
      }
      async close() {
        this.state = "closed";
      }
      createMediaStreamSource() {
        return { connect() {}, disconnect() {} };
      }
      createAnalyser() {
        return { fftSize: 256, frequencyBinCount: 128, getByteTimeDomainData(arr) { arr.fill(128); } };
      }
      createGain() {
        return { gain: { value: 0 }, connect() {}, disconnect() {} };
      }
      createScriptProcessor() {
        const proc = { onaudioprocess: null, connect() {}, disconnect() {} };
        processors.push(proc);
        return proc;
      }
    }

    class MockMediaRecorder {
      static isTypeSupported() { return true; }
      constructor() {
        backupRecorderCreated += 1;
        this.state = "inactive";
      }
      start() { this.state = "recording"; }
      stop() { this.state = "inactive"; this.onstop?.(); }
    }

    const pushFrames = (frame, count = 3) => {
      const proc = processors.at(-1);
      for (let i = 0; i < count; i += 1) {
        proc?.onaudioprocess?.({ inputBuffer: { getChannelData: () => frame } });
      }
    };

    try {
      vc.saveVoiceAsrConfig({ mode: "cloud", cloudProvider: "doubao_stream" });
      Object.defineProperty(navigator, "mediaDevices", {
        configurable: true,
        value: {
          getUserMedia: async () => ({
            getTracks: () => [{ stop() {} }],
            getAudioTracks: () => [{ enabled: true, stop() {} }]
          })
        }
      });
      window.AudioContext = MockAudioContext;
      window.WebSocket = MockWebSocket;
      window.MediaRecorder = MockMediaRecorder;

      const btn = document.createElement("button");
      btn.type = "button";
      document.body.appendChild(btn);

      const ctrl = vc.createVoiceCaptureController({
        getView: () => "notes",
        getSupabaseUrl: () => "https://demo.supabase.co",
        getSupabaseKey: () => "anon-key",
        getAccessToken: () => currentToken,
        refreshAccessToken: async () => {
          refreshCalls += 1;
          currentToken = "fresh-tok-2";
          return currentToken;
        },
        onTranscript: (view, text, meta) => transcripts.push({ view, text, meta }),
        onOpenSettings: () => {},
        showToast: (msg) => toasts.push(msg)
      });
      ctrl.attachLongPress(btn);

      btn.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, pointerType: "mouse", button: 0, clientX: 100, clientY: 600, bubbles: true }));
      await wait(440); // past LONG_PRESS_MS (340) + getUserMedia + AudioContext resume

      // Push pure zero frames for 1150ms (well past old 850ms killer!)
      const zeroFrame = new Float32Array(2048);
      for (let i = 0; i < 6; i += 1) {
        pushFrames(zeroFrame, 1);
        await wait(190);
      }
      const ws1AliveAfter1150ms = Boolean(sockets[0] && sockets[0].readyState === MockWebSocket.OPEN);
      const backupCountAfter1150ms = backupRecorderCreated;

      // Now speak sentence 1
      const speechFrame = makeSine(2048, 0.02);
      pushFrames(speechFrame, 3);
      const ws1BinaryCount = sockets[0]?.binaryCount || 0;
      sockets[0].emitServer({ type: "transcript", text: "第一句终于听到了" });

      // Server prematurely ends turn with 20000003 silence done while user is STILL holding!
      sockets[0].emitServer({ type: "done", text: "", reason: "silence" });
      await wait(260);
      const ws2Opened = Boolean(sockets[1] && sockets[1].readyState === MockWebSocket.OPEN);

      // Keep speaking on WS #2 -> must NOT enter audio black hole
      pushFrames(speechFrame, 3);
      const ws2BinaryCount = sockets[1]?.binaryCount || 0;
      sockets[1].emitServer({ type: "transcript", text: "第二句也识别出来了" });

      // Simulate 401 expired session on WS #2 -> must refresh token and reconnect WS #3
      sockets[1].emitServer({ type: "error", code: 401, error: "登录会话已失效，请重新登录后再试" });
      await wait(60);
      const ws3Opened = Boolean(sockets[2] && sockets[2].readyState === MockWebSocket.OPEN);
      const ws3Token = sockets[2]?.sentJson?.find((m) => m.type === "start")?.token || "";

      // Push final speech & release pointer to finish
      pushFrames(speechFrame, 3);
      window.dispatchEvent(new PointerEvent("pointerup", { pointerId: 1, pointerType: "mouse", clientX: 100, clientY: 600 }));
      await wait(120);

      btn.remove();
      return {
        rawQuietPeak,
        agcQuietPeak1,
        agcQuietPeak2,
        silenceGain: silenceState.gain,
        loudPeak,
        loudGainAfter,
        dcZeroPeak,
        nfAfterQuiet,
        nfAfterSoftSpeech,
        ws1AliveAfter1150ms,
        backupCountAfter1150ms,
        ws1BinaryCount,
        ws2Opened,
        ws2BinaryCount,
        refreshCalls,
        ws3Opened,
        ws3Token,
        transcripts,
        toasts
      };
    } finally {
      window.AudioContext = origAudioCtx;
      window.WebSocket = origWebSocket;
      window.MediaRecorder = origMediaRecorder;
      if (origGUM) {
        Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: origGUM } });
      }
      if (prevCfgRaw === null) localStorage.removeItem(vc.VOICE_ASR_SETTINGS_KEY);
      else localStorage.setItem(vc.VOICE_ASR_SETTINGS_KEY, prevCfgRaw);
    }
  });
  assert.ok(voiceResilience.rawQuietPeak < 600);
  assert.ok(voiceResilience.agcQuietPeak1 > voiceResilience.rawQuietPeak * 2.5);
  assert.ok(voiceResilience.agcQuietPeak2 > 3000 && voiceResilience.agcQuietPeak2 <= 32767);
  assert.ok(voiceResilience.silenceGain <= 2.1);
  assert.ok(voiceResilience.loudPeak <= 32767 && voiceResilience.loudGainAfter <= 1.2);
  assert.ok(voiceResilience.dcZeroPeak < 5);
  assert.ok(voiceResilience.nfAfterQuiet < 0.0012);
  assert.ok(voiceResilience.nfAfterSoftSpeech < 0.003);
  assert.equal(voiceResilience.ws1AliveAfter1150ms, true);
  assert.equal(voiceResilience.backupCountAfter1150ms, 0);
  assert.ok(voiceResilience.ws1BinaryCount > 0);
  assert.equal(voiceResilience.ws2Opened, true);
  assert.ok(voiceResilience.ws2BinaryCount > 0);
  assert.equal(voiceResilience.refreshCalls, 1);
  assert.equal(voiceResilience.ws3Opened, true);
  assert.equal(voiceResilience.ws3Token, "fresh-tok-2");
  assert.equal(voiceResilience.transcripts.length, 1);
  assert.equal(voiceResilience.transcripts[0].text, "第一句终于听到了第二句也识别出来了第三句收尾");
  console.log("PASS Doubao 2.0 streaming resilience: AGC, adaptive noise floor, 1.15s warmup, silence reconnect & 401 refresh");
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
