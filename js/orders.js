/* صفحة الطلبات. الصلاحية الحقيقية في قواعد Firestore: أي حساب غير المعتمد ترفضه قاعدة البيانات نفسها.
   كل نص جاي من الطلبات ينعرض بـ textContent فقط. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, query, orderBy, onSnapshot, doc, updateDoc, setDoc, addDoc, getDoc, deleteDoc, writeBatch, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const C = window.SITE, A = C.admin, F = C.fields, $ = id => document.getElementById(id);
const auth = getAuth(initializeApp(C.firebase)), db = getFirestore();
let orders = [], filter = "all", stop = [], first = true, firstEdits = true;
let track = null, notes = {}, edits = {}, works = [];
const drafts = {}, opened = {}; // ملاحظة تكتبها الحين، وصور فتحتها: تبقى لو تحدثت القائمة
const SORT = "mabeet-hail-orders.sort.v1";
let sort = "fresh"; try { if (localStorage.getItem(SORT) === "near") sort = "near"; } catch { /* التخزين مقفل */ }
const trackUrl = id => new URL("../track/#" + id, location.href.split("#")[0]).href;
const wants = o => o.status === "done" && (edits[o.id] || []).length > 0;

const fill = (s, o) => s.replace(/\{(\w+)\}/g, (m, k) => k in o ? o[k] : m);
function el(tag, props = {}, kids = []) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "text") n.textContent = v; else if (k === "cls") n.className = v; else if (k === "click") n.addEventListener("click", v); else n.setAttribute(k, v === true ? "" : v);
  }
  n.append(...kids.filter(Boolean));
  return n;
}
let toastTimer = 0;
function toast(m) {
  $("toast").firstElementChild.textContent = m; $("toast").classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $("toast").classList.remove("show"), 4000);
}
const day = (d, o) => new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", o).format(d);
const service = o => (C.services.find(s => s.id === o.service) || { name: String(o.service) });
const local = p => "0" + String(p).slice(3);
function value(o, k) {
  const v = o[k];
  if (typeof v !== "string" || !v) return "";
  if (k === "service") return service(o).name;
  if (F[k].type === "phone") return local(v);
  if (F[k].type === "date") { const d = new Date(v + "T12:00:00Z"); return isNaN(d) ? v : day(d, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) + " (" + v + ")"; }
  return v;
}
const keys = Object.keys(F);
const today = () => new Date(Date.now() + 108e5).toISOString().slice(0, 10);
const plural = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n <= 10 ? n + " " + few : n + " " + many;
// كم باقي على اليوم المطلوب، بتوقيت الرياض
function due(o) {
  const n = Math.round((Date.parse(o.needBy + "T00:00:00Z") - Date.parse(today() + "T00:00:00Z")) / 864e5);
  if (isNaN(n) || o.status === "done") return null;
  const t = n < 0 ? A.due.late : n === 0 ? A.due.today : n === 1 ? A.due.tomorrow : fill(A.due.days, { n: plural(n, "", "يومين", "أيام", "يوم") });
  return el("span", { cls: "due" + (n <= 2 ? " soon" : ""), text: t });
}
const asText = o => keys.filter(k => value(o, k)).map(k => F[k].short + ": " + value(o, k)).concat(C.texts.orderNo + ": " + o.id.slice(0, 5)).join("\n");

function card(o) {
  const code = o.id.slice(0, 5), phone = /^9665\d{8}$/.test(o.phone) ? o.phone : "";
  const dl = el("dl", {}, keys.filter(k => !["service", "committee"].includes(k) && value(o, k)).flatMap(k => {
    const v = value(o, k), safe = F[k].type === "url" && /^https?:\/\//i.test(v);
    return [el("dt", { text: F[k].short }), safe ? el("dd", {}, [el("a", { href: v, target: "_blank", rel: "noopener noreferrer", text: v })]) : el("dd", { text: v })];
  }));
  const del = el("button", { type: "button", cls: "link del", text: A.remove, click: () => {
    if (del.dataset.sure) { del.disabled = true; wipe(o).then(() => toast(A.removed), () => { del.disabled = false; toast(A.saveFail); }); return; }
    del.dataset.sure = "1"; del.textContent = A.removeConfirm;
    setTimeout(() => { delete del.dataset.sure; del.textContent = A.remove; }, 4000);
  } });
  const text = fill(A.whatsappText, { leader: o.leader, service: service(o).name, committee: o.committee, code, track: trackUrl(o.id) });
  const asked = edits[o.id] || [];
  return el("li", { cls: "order-card is-" + (A.statuses[o.status] ? o.status : "new"), "data-id": o.id }, [
    el("header", {}, [el("h2", { text: o.committee }), el("span", { cls: "kind", text: service(o).name }), el("span", { cls: "no", text: code }), wants(o) ? el("span", { cls: "due soon", text: A.edits }) : due(o),
      el("span", { cls: "when", text: fill(A.arrived, { date: o.at ? day(o.at, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }) : "" }) })]),
    dl,
    asked.length && el("div", { cls: "asked" }, [el("h3", { text: A.editsAll }), el("ol", {}, asked.map(e => el("li", { text: e.text })))]),
    o.photos && photos(o),
    el("fieldset", {}, [el("legend", { text: A.statusLabel }), el("div", { cls: "opts" }, Object.entries(A.statuses).map(([id, name]) => {
      const r = el("input", { type: "radio", name: "s-" + o.id, value: id });
      r.checked = o.status === id;
      r.addEventListener("change", () => updateDoc(doc(db, "orders", o.id), { status: id }).catch(() => { toast(A.saveFail); draw(); }));
      return el("label", { cls: "opt" }, [r, el("span", { text: name })]);
    }))]),
    el("div", { cls: "acts" }, [
      phone && el("a", { cls: "btn btn-sun", href: "https://wa.me/" + phone + "?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener noreferrer", text: A.whatsapp }),
      el("button", { type: "button", cls: "link", text: A.copy, click: () => navigator.clipboard.writeText(asText(o)).then(() => toast(A.copied), () => toast(A.saveFail)) }),
      el("button", { type: "button", cls: "link", text: A.trackCopy, click: () => navigator.clipboard.writeText(trackUrl(o.id)).then(() => toast(A.trackCopied), () => toast(A.saveFail)) }), del]),
    note(o)
  ]);
}
function wipe(o) {
  const b = writeBatch(db), gone = (c, i) => b.delete(doc(db, c, i));
  gone("orders", o.id); gone("track", o.id); gone("notes", o.id);
  for (let i = 1; i <= (o.photos || 0); i++) gone("photos", o.id + "_" + i);
  (edits[o.id] || []).forEach(e => gone("edits", o.id + "_" + e.n));
  return b.commit();
}
function photos(o) {
  const box = el("div", { cls: "shots" });
  const show = list => box.replaceChildren(...(list.length ? list.map(([n, d]) => el("a", { href: d, download: o.id.slice(0, 5) + "-" + n + ".jpg", "aria-label": fill(A.photoSave, { n }) }, [el("img", { src: d, alt: fill(A.photoAlt, { n, committee: o.committee }) })])) : [el("p", { text: A.photosNone })]));
  if (opened[o.id]) show(opened[o.id]);
  else box.append(el("button", { type: "button", cls: "btn btn-line btn-sm", text: fill(A.photos, { n: o.photos }), click: ev => {
    ev.target.disabled = true;
    Promise.all([1, 2, 3].slice(0, o.photos).map(n => getDoc(doc(db, "photos", o.id + "_" + n)).then(d => d.exists() && /^data:image\/jpeg;base64,/.test(d.data().data) ? [n, d.data().data] : null)))
      .then(r => { const list = r.filter(Boolean); if (list.length) opened[o.id] = list; show(list); }, () => { ev.target.disabled = false; toast(A.loadFail); });
  } }));
  return box;
}
function note(o) {
  const a = el("textarea", { cls: "control", id: "n-" + o.id, name: "n-" + o.id, rows: 2, maxlength: 1000, "aria-describedby": "h-" + o.id });
  const b = el("button", { type: "button", cls: "btn btn-line btn-sm", text: A.noteSave });
  const saved = () => notes[o.id] || "";
  a.value = drafts[o.id] ?? saved(); b.hidden = a.value === saved();
  a.addEventListener("input", () => { drafts[o.id] = a.value; b.hidden = a.value === saved(); });
  b.addEventListener("click", () => {
    const t = a.value.trim(), ref = doc(db, "notes", o.id); b.disabled = true;
    (t ? setDoc(ref, { text: t }) : deleteDoc(ref)).then(() => { if (t) notes[o.id] = t; else delete notes[o.id]; delete drafts[o.id]; toast(A.noteSaved); draw(); }, () => { b.disabled = false; toast(A.saveFail); });
  });
  return el("div", { cls: "note" }, [el("label", { cls: "label", for: "n-" + o.id, text: A.note }), el("p", { cls: "hint", id: "h-" + o.id, text: A.noteHint }), a, b]);
}
// حالة المتابعة تلحق حالة الطلب، ولو انقطع الاتصال تتصلح أول ما تفتح الصفحة
function sync() {
  if (!track || first) return;
  for (const o of orders) if (A.statuses[o.status] && track[o.id] !== o.status) { track[o.id] = o.status; setDoc(doc(db, "track", o.id), { status: o.status }).catch(() => { delete track[o.id]; }); }
}
function drawWorks() {
  $("g-list").replaceChildren(...works.map(w => {
    const b = el("button", { type: "button", cls: "link del", text: A.remove, click: () => {
      if (b.dataset.sure) { b.disabled = true; deleteDoc(doc(db, "works", w.id)).then(() => toast(A.workGone), () => { b.disabled = false; toast(A.saveFail); }); return; }
      b.dataset.sure = "1"; b.textContent = A.removeConfirm; setTimeout(() => { delete b.dataset.sure; b.textContent = A.remove; }, 4000);
    } });
    return el("li", {}, [el("img", { src: /^data:image\/jpeg;base64,/.test(w.data) ? w.data : "", alt: w.title }), el("p", { text: w.title }), b]);
  }));
}
function draw() {
  const on = document.activeElement, keep = on && on.name && on.value ? [on.name, on.value] : null;
  const tabs = [["all", A.all], ...Object.entries(A.statuses)], count = s => s === "all" ? orders.length : orders.filter(o => o.status === s).length;
  const fresh = count("new");
  $("sum").textContent = fresh ? plural(fresh, "عندك طلب جديد واحد", "عندك طلبين جديدين", "طلبات جديدة", "طلب جديد") : orders.length ? "ما فيه طلبات جديدة، الباقي تحت المتابعة" : "";
  $("tabs").hidden = !orders.length;
  $("tabs").replaceChildren(...tabs.map(([id, name]) => el("button", { type: "button", "aria-pressed": String(filter === id), text: name + " (" + count(id) + ")", click: () => { filter = id; draw(); $("tabs").querySelector("[aria-pressed=true]").focus(); } })));
  $("sorts").hidden = orders.length < 2;
  $("sorts").replaceChildren(el("span", { text: A.sortLabel }), ...Object.entries(A.sorts).map(([id, name]) => el("button", { type: "button", "aria-pressed": String(sort === id), text: name, click: () => { sort = id; try { localStorage.setItem(SORT, id); } catch { /* التخزين مقفل */ } draw(); $("sorts").querySelector("[aria-pressed=true]").focus(); } })));
  const seen = orders.filter(o => filter === "all" || o.status === filter), idle = o => o.status === "done" && !wants(o) ? 1 : 0;
  if (sort === "near") seen.sort((a, b) => idle(a) - idle(b) || (String(a.needBy) < String(b.needBy) ? -1 : 1));
  $("list").replaceChildren(...seen.map(card));
  say(orders.length ? seen.length ? "" : A.emptyFilter : A.empty);
  document.title = (count("new") ? "(" + count("new") + ") " : "") + A.title + " | " + C.texts.trip;
  if (keep) { const n = [...document.getElementsByName(keep[0])].find(x => x.value === keep[1]); if (n) n.focus({ preventScroll: true }); }
}
function say(text, login) { $("gate").hidden = !text; $("gate-text").textContent = text; $("in").hidden = !login; }

for (const [id, k] of Object.entries({ "g-title": "works", "g-text": "worksText", "g-name-l": "workTitle", "g-file-l": "workFile", "g-ok-l": "workOk", "g-add": "workAdd" })) $(id).textContent = A[k];
$("g-form").addEventListener("submit", e => {
  e.preventDefault();
  const title = $("g-name").value.trim(), file = $("g-file").files[0];
  if (!title || !file || !$("g-ok").checked) return toast(A.workBad);
  $("g-add").disabled = true;
  window.shrinkPhoto(file, 1000, 290000).then(data => addDoc(collection(db, "works"), { title, data, createdAt: serverTimestamp() }).then(() => { $("g-form").reset(); toast(A.workAdded); }, () => toast(A.saveFail)), () => toast(A.workFail)).finally(() => { $("g-add").disabled = false; });
});
$("title").textContent = A.title; $("in").textContent = A.signin; $("out").textContent = A.signout;
$("in").addEventListener("click", () => {
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
  signInWithPopup(auth, p).catch(() => say(A.signinFail, true));
});
$("out").addEventListener("click", () => signOut(auth));
say(A.loading);
onAuthStateChanged(auth, user => {
  stop.forEach(f => f()); stop = [];
  orders = []; works = []; notes = {}; edits = {}; track = null; first = firstEdits = true;
  [drafts, opened].forEach(x => Object.keys(x).forEach(k => delete x[k]));
  $("gallery").hidden = true; $("sorts").hidden = true; drawWorks(); filter = "all";
  $("sum").textContent = ""; $("list").replaceChildren(); $("tabs").hidden = true; $("out").hidden = !user; document.title = A.title + " | " + C.texts.trip;
  if (!user) return say(A.signinText, true);
  say(A.loading);
  const by = snap => Object.fromEntries(snap.docs.map(d => [d.id, d.data()])), quiet = () => {};
  stop.push(onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc")), snap => {
    const added = first ? [] : snap.docChanges().filter(c => c.type === "added");
    orders = snap.docs.map(d => { const v = d.data(); return { ...v, id: d.id, at: v.createdAt ? v.createdAt.toDate() : null }; });
    first = false; draw(); sync(); $("gallery").hidden = false;
    if (added.length) toast(fill(A.fresh, { committee: added[0].doc.data().committee }));
  }, e => { $("list").replaceChildren(); $("tabs").hidden = true; say(e.code === "permission-denied" ? A.denied : A.loadFail); }));
  stop.push(onSnapshot(collection(db, "track"), s => { track = {}; for (const [k, v] of Object.entries(by(s))) track[k] = v.status; sync(); }, quiet));
  stop.push(onSnapshot(collection(db, "notes"), s => { notes = {}; for (const [k, v] of Object.entries(by(s))) notes[k] = v.text; if (!first) draw(); }, quiet));
  stop.push(onSnapshot(collection(db, "edits"), s => {
    edits = {};
    for (const [k, v] of Object.entries(by(s)).sort()) (edits[k.slice(0, 20)] ||= []).push({ n: +k.slice(21), text: String(v.text) });
    const c = firstEdits ? null : s.docChanges().find(x => x.type === "added"), o = c && orders.find(x => x.id === c.doc.id.slice(0, 20));
    firstEdits = false; if (!first) draw(); if (o) toast(fill(A.editFresh, { committee: o.committee }));
  }, quiet));
  stop.push(onSnapshot(query(collection(db, "works"), orderBy("createdAt", "desc")), s => { works = s.docs.map(d => ({ ...d.data(), id: d.id })); drawWorks(); }, quiet));
});
