/* صفحة الطلبات. الصلاحية الحقيقية في قواعد Firestore: أي حساب غير المعتمد ترفضه قاعدة البيانات نفسها.
   كل نص جاي من الطلبات ينعرض بـ textContent فقط. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, query, orderBy, onSnapshot, doc, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const C = window.SITE, A = C.admin, F = C.fields, $ = id => document.getElementById(id);
const auth = getAuth(initializeApp(C.firebase)), db = getFirestore();
let orders = [], filter = "all", stop = null, first = true;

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
    if (del.dataset.sure) { del.disabled = true; deleteDoc(doc(db, "orders", o.id)).then(() => toast(A.removed), () => { del.disabled = false; toast(A.saveFail); }); return; }
    del.dataset.sure = "1"; del.textContent = A.removeConfirm;
    setTimeout(() => { delete del.dataset.sure; del.textContent = A.remove; }, 4000);
  } });
  const text = fill(A.whatsappText, { leader: o.leader, service: service(o).name, committee: o.committee, code });
  return el("li", { cls: "order-card is-" + (A.statuses[o.status] ? o.status : "new"), "data-id": o.id }, [
    el("header", {}, [el("h2", { text: o.committee }), el("span", { cls: "kind", text: service(o).name }), el("span", { cls: "no", text: code }), due(o),
      el("span", { cls: "when", text: fill(A.arrived, { date: o.at ? day(o.at, { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit", timeZone: "Asia/Riyadh" }) : "" }) })]),
    dl,
    el("fieldset", {}, [el("legend", { text: A.statusLabel }), el("div", { cls: "opts" }, Object.entries(A.statuses).map(([id, name]) => {
      const r = el("input", { type: "radio", name: "s-" + o.id, value: id });
      r.checked = o.status === id;
      r.addEventListener("change", () => updateDoc(doc(db, "orders", o.id), { status: id }).catch(() => { toast(A.saveFail); draw(); }));
      return el("label", { cls: "opt" }, [r, el("span", { text: name })]);
    }))]),
    el("div", { cls: "acts" }, [
      phone && el("a", { cls: "btn btn-sun", href: "https://wa.me/" + phone + "?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener noreferrer", text: A.whatsapp }),
      el("button", { type: "button", cls: "link", text: A.copy, click: () => navigator.clipboard.writeText(asText(o)).then(() => toast(A.copied), () => toast(A.saveFail)) }), del])
  ]);
}
function draw() {
  const on = document.activeElement, keep = on && on.name && on.value ? [on.name, on.value] : null;
  const tabs = [["all", A.all], ...Object.entries(A.statuses)], count = s => s === "all" ? orders.length : orders.filter(o => o.status === s).length;
  const fresh = count("new");
  $("sum").textContent = fresh ? plural(fresh, "عندك طلب جديد واحد", "عندك طلبين جديدين", "طلبات جديدة", "طلب جديد") : orders.length ? "ما فيه طلبات جديدة، الباقي تحت المتابعة" : "";
  $("tabs").hidden = !orders.length;
  $("tabs").replaceChildren(...tabs.map(([id, name]) => el("button", { type: "button", "aria-pressed": String(filter === id), text: name + " (" + count(id) + ")", click: () => { filter = id; draw(); $("tabs").querySelector("[aria-pressed=true]").focus(); } })));
  const seen = orders.filter(o => filter === "all" || o.status === filter);
  $("list").replaceChildren(...seen.map(card));
  say(orders.length ? seen.length ? "" : A.emptyFilter : A.empty);
  document.title = (count("new") ? "(" + count("new") + ") " : "") + A.title + " | " + C.texts.trip;
  if (keep) { const n = [...document.getElementsByName(keep[0])].find(x => x.value === keep[1]); if (n) n.focus({ preventScroll: true }); }
}
function say(text, login) { $("gate").hidden = !text; $("gate-text").textContent = text; $("in").hidden = !login; }

$("title").textContent = A.title; $("in").textContent = A.signin; $("out").textContent = A.signout;
$("in").addEventListener("click", () => {
  const p = new GoogleAuthProvider(); p.setCustomParameters({ prompt: "select_account" });
  signInWithPopup(auth, p).catch(() => say(A.signinFail, true));
});
$("out").addEventListener("click", () => signOut(auth));
say(A.loading);
onAuthStateChanged(auth, user => {
  if (stop) { stop(); stop = null; }
  orders = []; first = true; filter = "all";
  $("sum").textContent = ""; $("list").replaceChildren(); $("tabs").hidden = true; $("out").hidden = !user; document.title = A.title + " | " + C.texts.trip;
  if (!user) return say(A.signinText, true);
  say(A.loading);
  stop = onSnapshot(query(collection(db, "orders"), orderBy("createdAt", "desc")), snap => {
    const added = first ? [] : snap.docChanges().filter(c => c.type === "added");
    orders = snap.docs.map(d => { const v = d.data(); return { ...v, id: d.id, at: v.createdAt ? v.createdAt.toDate() : null }; });
    first = false; draw();
    if (added.length) toast(fill(A.fresh, { committee: added[0].doc.data().committee }));
  }, e => { $("list").replaceChildren(); $("tabs").hidden = true; say(e.code === "permission-denied" ? A.denied : A.loadFail); });
});
