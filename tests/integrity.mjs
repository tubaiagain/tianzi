// node tests/integrity.mjs (needs Playwright and Chromium or installed Edge)
// All browser traffic is intercepted. No live configuration, account or real storage is used.
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { readCompleteEntries, createSaveScheduler, omitPasswords } from "../record-integrity.js";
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
  assert.equal(await page.locator('[data-field="password"],[data-kb-secret-val]').count(),0);
  assert.ok(!await page.evaluate(secret=>document.body.innerHTML.includes(secret),demo));
  assert.ok(!await page.evaluate(secret=>kbCheck.serializeBlocksClipboardPayload(check.entries.find(x=>x.id==="c").data.blocks).html.includes(secret),demo));
  const download=page.waitForEvent("download");
  await page.evaluate(()=>check.exportBackupFile());
  const backup=await readFile(await (await download).path(),"utf8");
  assert.ok(!backup.includes(demo));
  assert.equal(JSON.parse(backup).entries.length,4);
  const privacy=await page.evaluate(async()=>{
    let prompted=0;
    for (const url of ["https://example.org/?t=a","http://localhost/","https://127.0.0.1/","https://example.org/#hidden","https://example.org/private"]) {
      await check.fetchLinkMetadata(url,async()=>{prompted++;return false;});
    }
    return prompted;
  });
  assert.equal(privacy,1);
  assert.ok(!network.some(s=>s.includes("iframe.ly")));
  await page.locator("[data-kb-clear-legacy]").first().click();
  await page.locator("#app-confirm-cancel").click();
  assert.equal(await page.locator("[data-kb-clear-legacy]").count(),1);
  await page.locator("[data-kb-clear-legacy]").first().click();
  await page.locator("#app-confirm-ok").click();
  await page.locator("[data-kb-clear-legacy]").waitFor({state:"detached"});
  console.log("PASS link consent, legacy card, redaction, cancellation and removal");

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
    const legacy=sample.find(x=>x.id==="c");
    legacy.data.blocks[0].password="fixture";
    const held=await check.saveRemote(legacy);
    const heldResult=[held,check.pending.includes(legacy.id),server.some(row=>row.data.blocks?.some(b=>b.password))];
    delete legacy.data.blocks[0].password;
    await check.saveRemote(legacy);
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
    return {queued,outstanding,failed,heldResult,oldAckKept,latest,offlineKept,resend,removed,quota};
  });
  assert.deepEqual(result,{
    queued:["a","b","base"],outstanding:[],failed:[false,"云端读取不完整",true,4],
    heldResult:[false,true,false],oldAckKept:true,latest:["latest",0],offlineKept:true,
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
  assert.deepEqual(errors, []);
} finally { await browser.close(); }
