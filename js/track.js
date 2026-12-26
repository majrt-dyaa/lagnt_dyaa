/* متابعة الطلب. رقم الطلب الكامل موجود بعد علامة # في الرابط، وهو مفتاح المتابعة. الصفحة تقرأ الحالة وطلبات التعديل فقط */
(function () {
  "use strict";
  var C = window.SITE, T = C.track, $ = function (id) { return document.getElementById(id); };
  var base = "https://firestore.googleapis.com/v1/projects/" + C.firebase.projectId + "/databases/(default)/documents", key = "key=" + C.firebase.apiKey;
  var id = "", status = "", edits = [], run = 0;
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function mine() { try { var a = JSON.parse(localStorage.getItem("mabeet-hail-orders.mine.v1")); return Array.isArray(a) ? a.filter(function (o) { return o && /^[A-Z0-9]{20}$/.test(o.id); }) : []; } catch (e) { return []; } }
  function get(path) {
    return fetch(base + path + "?" + key, { cache: "no-store" }).then(function (r) { if (r.status === 404) return null; if (!r.ok) throw new Error("server"); return r.json(); });
  }
  function say(t, again) { $("say").textContent = t; $("say").hidden = !t; $("again").hidden = !again; }

  function list() {
    var a = mine();
    $("mine").hidden = !a.length;
    $("mine-list").replaceChildren.apply($("mine-list"), a.map(function (o) {
      var s = C.services.find(function (x) { return x.id === o.service; }), li = el("li"), k = el("a", "", (s ? s.name + "، " : "") + String(o.committee || ""));
      k.href = "#" + o.id; if (o.id === id) k.setAttribute("aria-current", "true");
      k.append(el("b", "", o.id.slice(0, 5))); li.append(k); return li;
    }));
    return a.length;
  }
  function draw() {
    var order = ["new", "doing", "done"], at = order.indexOf(status);
    $("code").textContent = id.slice(0, 5);
    $("now").textContent = T.now[status];
    $("path").replaceChildren.apply($("path"), order.map(function (s, i) {
      var li = el("li", i <= at ? "on" : ""); if (i === at) li.setAttribute("aria-current", "step");
      li.append(el("strong", "", T.steps[s])); return li;
    }));
    $("edits").hidden = !edits.length;
    $("edits-list").replaceChildren.apply($("edits-list"), edits.map(function (t) { return el("li", "", t); }));
    $("ask").hidden = status !== "done" || edits.length >= 5;
    $("order").hidden = false; say("");
  }
  function load(quiet) {
    var n = ++run;
    if (!id) { $("order").hidden = true; return say(list() ? T.pick : T.none); }
    list();
    if (!quiet) { $("order").hidden = true; say(T.loading); }
    // طلبات التعديل مرقمة من 1 إلى 5
    return Promise.all([get("/track/" + id)].concat(quiet ? [] : [1, 2, 3, 4, 5].map(function (i) { return get("/edits/" + id + "_" + i); }))).then(function (r) {
      if (n !== run) return;
      if (!r[0] || !T.steps[r[0].fields.status.stringValue]) { $("order").hidden = true; return say(T.missing); }
      status = r[0].fields.status.stringValue;
      if (!quiet) edits = r.slice(1).filter(Boolean).map(function (d) { return d.fields.text.stringValue; });
      draw();
    }).catch(function () { if (n === run && !quiet) say(T.fail, true); });
  }
  function open() { id = (/^#([A-Z0-9]{20})$/.exec(location.hash) || [])[1] || ""; $("edit").value = ""; $("edit-err").hidden = true; load(); }

  function err(t) { $("edit-err").textContent = t; $("edit-err").hidden = !t; if (t) $("edit").setAttribute("aria-invalid", "true"); else $("edit").removeAttribute("aria-invalid"); }
  $("ask").addEventListener("submit", function (e) {
    e.preventDefault();
    var b = $("send"), v = $("edit").value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "").trim();
    if (b.disabled) return;
    if (!v || Array.from(v).length > 600) { err(v ? T.long : T.blank); $("edit").focus(); return; }
    err(""); b.disabled = true; b.textContent = T.sending;
    var path = base.slice(base.indexOf("projects/")), slot = edits.length + 1, me = id;
    fetch(base + ":commit?" + key, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ writes: [{ update: { name: path + "/edits/" + me + "_" + slot, fields: { text: { stringValue: v } } }, currentDocument: { exists: false }, updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }] }] }) })
      .then(function (r) { if (!r.ok) throw new Error("server"); })
      .then(function () { if (window.notifyOwner) window.notifyOwner(T.notify + " " + me.slice(0, 5)); if (me === id) { edits.push(v); $("edit").value = ""; draw(); $("edit-ok").textContent = T.sent; } })
      .catch(function () { err(T.sendFail); })
      .finally(function () { b.disabled = false; b.textContent = T.send; });
  });
  $("edit").addEventListener("input", function () { err(""); $("edit-ok").textContent = ""; });
  $("again").addEventListener("click", function () { load(); });
  document.querySelectorAll("[data-t]").forEach(function (n) { n.textContent = T[n.dataset.t]; });
  $("wa").href = "https://wa.me/" + C.whatsapp;
  addEventListener("hashchange", open);
  document.addEventListener("visibilitychange", function () { if (!document.hidden && id) load(true); });
  setInterval(function () { if (!document.hidden && id) load(true); }, 60000);
  open();
})();
