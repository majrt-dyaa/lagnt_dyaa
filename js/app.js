/* منطق الموقع: تعبئة النصوص، العداد، نموذج الطلب، وحفظ الطلب في قاعدة البيانات.
   كل نص يكتبه المستخدم يدخل الصفحة عن طريق textContent أو value فقط، ولا يستخدم innerHTML أبدًا. */
(function () {
  "use strict";
  var C = window.SITE, T = C.texts, F = C.fields;
  var KEY = "mabeet-hail-orders.draft.v1"; // مفتاح خاص بهذا الموقع، لأن التخزين مشترك بين مواقع نفس الحساب
  var DAY = 864e5, END = Date.parse(C.deadline), SUN_DAYS = 7;
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var $ = function (id) { return document.getElementById(id); };

  function fill(s, o) { return s.replace(/\{(\w+)\}/g, function (m, k) { return k in o ? o[k] : m; }); }
  function el(tag, props, kids) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === undefined || v === null || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "cls") n.className = v;
      else if (k === "on") Object.keys(v).forEach(function (e) { n.addEventListener(e, v[e]); });
      else n.setAttribute(k, v === true ? "" : v);
    });
    (kids || []).forEach(function (c) { if (c) n.append(c); });
    return n;
  }
  function daysText(n) { return n === 1 ? "يوم واحد" : n === 2 ? "يومين" : n <= 10 ? n + " أيام" : n + " يوم"; }
  // يشيل رموز التحكم الخفية والحروف المكسورة اللي توقف ترميز الرابط
  function clean(s) {
    s = String(s == null ? "" : s).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, "");
    return s.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "$1").trim();
  }

  /* ---------- النصوص ---------- */
  document.querySelectorAll("[data-t]").forEach(function (n) { var t = fill(T[n.dataset.t], { date: C.deadlineLabel }); if (n.textContent !== t) n.textContent = t; });
  $("foot-wa").href = "https://wa.me/" + C.whatsapp;

  C.services.forEach(function (s) {
    var art = el("div", { cls: "art" }), tpl = $("art-" + s.id);
    if (tpl) art.append(tpl.content.cloneNode(true));
    $("cards").append(el("li", { cls: "card card-" + s.id }, [art, el("div", { cls: "card-body" }, [
      el("h3", { text: s.name }), el("p", { cls: "desc", text: s.desc }), el("p", { cls: "needs", text: s.needs }),
      el("button", { type: "button", cls: "btn btn-sun", text: T.cardCta, "data-card": s.id, "aria-label": T.cardCta + " " + s.name, on: { click: function () { pickFromCard(s.id); } } })
    ])]));
  });
  T.how.forEach(function (h, i) {
    $("how-list").append(el("li", {}, [el("b", { text: i + 1, "aria-hidden": "true" }), el("h3", { text: h.title }), el("p", { text: h.text })]));
  });
  // رسوم البطاقات تتحرك وهي ظاهرة فقط
  var watch = new IntersectionObserver(function (es) { es.forEach(function (e) { e.target.classList.toggle("on", e.isIntersecting); }); }, { threshold: .35 });
  document.querySelectorAll(".art").forEach(function (a) { watch.observe(a); });

  // داخل النموذج ما نحتاج زر "اطلب تصميم"، ونعرض الوقت الباقي بداله
  new IntersectionObserver(function (es) { document.querySelector(".bar").classList.toggle("in-order", es[es.length - 1].isIntersecting); }, { rootMargin: "-40% 0px -55% 0px" }).observe($("order"));

  /* الخط يتحمل بدون ما يأخر ظهور الصفحة */
  function font(f, then) { document.head.append(el("link", { rel: "stylesheet", href: "assets/fonts/" + f + ".css", on: then ? { load: then, error: then } : {} })); }
  font("display", function () { font("sans-bold"); }); // خط العنوان أول
  font("sans");

  /* ---------- الحالة والمسودة ---------- */
  var pics = [], MINE = "mabeet-hail-orders.mine.v1";
  var data = {}, orderId = "", busy = false, step = 0, fromReview = false, sent = false, closed = false, saveTimer = 0;

  function service() { return C.services.find(function (s) { return s.id === data.service; }); }
  function stepFields(i) {
    var s = C.steps[i];
    if (s.fields) return s.fields;
    return s.review || !service() ? [] : s[service().details];
  }
  function hasDraft() { return Object.keys(data).some(function (k) { return clean(data[k]) !== ""; }); }
  function save() {
    clearTimeout(saveTimer);
    try { if (hasDraft()) localStorage.setItem(KEY, JSON.stringify({ data: data, step: step, id: orderId })); else localStorage.removeItem(KEY); } catch (e) { /* التخزين مقفل: النموذج يشتغل بدون حفظ */ }
    $("draft").hidden = !hasDraft();
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 250); $("draft").hidden = !hasDraft(); }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (!d || typeof d.data !== "object" || !d.data) return false;
      Object.keys(F).forEach(function (k) { if (typeof d.data[k] === "string") data[k] = d.data[k].slice(0, 20000); });
      if (/^[A-Z0-9]{20}$/.test(d.id)) orderId = d.id;
      if (!service()) delete data.service;
      ["style", "place"].forEach(function (k) { if (F[k].options.indexOf(data[k]) < 0) delete data[k]; });
      var bad = firstInvalid();
      step = Math.max(0, Math.min(parseInt(d.step, 10) || 0, bad < 0 ? C.steps.length - 1 : bad));
      return hasDraft();
    } catch (e) { data = {}; step = 0; return false; }
  }

  /* ---------- التحقق ---------- */
  function today() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
  function parseDay(v) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
    var d = new Date(v + "T12:00:00Z");
    return isNaN(d) || d.toISOString().slice(0, 10) !== v ? null : d;
  }
  function hijri(d) {
    var o = {};
    new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).formatToParts(d).forEach(function (p) { o[p.type] = p.value; });
    return o.weekday + " " + o.day + " " + o.month + " " + o.year;
  }
  function gregorian(d) { return new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(d).replace(/[\u200E\u200F]/g, ""); }
  function link(v) {
    v = clean(v);
    if (!v) return "";
    if (/\s/.test(v)) return null;
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v;
    try {
      var u = new URL(v);
      return /^https?:$/.test(u.protocol) && /^https?:\/\//i.test(v) && !u.username && !u.password && /^[^.]+(\.[^.]+)+$/.test(u.hostname) ? v : null;
    } catch (e) { return null; }
  }
  // يقبل الأرقام العربية و+966 و00966 والمسافات، ويرجعه بصيغة 9665xxxxxxxx
  function phone(v) {
    v = clean(v).replace(/[٠-٩]/g, function (d) { return d.charCodeAt(0) - 0x660; }).replace(/[۰-۹]/g, function (d) { return d.charCodeAt(0) - 0x6F0; }).replace(/[\s()\-.\u200E\u200F]/g, "");
    var m = /^(?:\+?966|00966|0)?(5\d{8})$/.exec(v);
    return m ? "966" + m[1] : null;
  }
  function check(k) {
    var f = F[k], v = clean(data[k]);
    if (!v) return f.required ? f.error : "";
    if (f.max && Array.from(v).length > f.max) return fill(T.tooLong, { max: f.max });
    if (f.type === "url" && link(v) === null) return f.error;
    if (f.type === "phone" && !phone(v)) return f.error;
    if (f.type === "date") {
      var d = parseDay(v);
      if (!d) return f.error;
      if (v < today()) return T.pastDate;
      if (d - Date.now() > 366 * DAY) return T.farDate;
    }
    return "";
  }
  function firstInvalid() {
    for (var i = 0; i < C.steps.length; i++) if (stepFields(i).some(check)) return i;
    return -1;
  }

  /* ---------- الرسالة ---------- */
  function shown(k) {
    var v = clean(data[k]);
    if (!v) return "";
    if (k === "service") return service().name;
    if (F[k].type === "date") { var d = parseDay(v); return d ? hijri(d) + " (" + gregorian(d) + ")" : ""; }
    if (F[k].type === "url") return link(v) || v;
    if (F[k].type === "phone") return phone(v) ? "0" + phone(v).slice(3) : v;
    return F[k].type === "area" ? v.replace(/\n{3,}/g, "\n\n") : v.replace(/\s+/g, " ");
  }
  function message() {
    var out = [T.messageTitle];
    C.steps.forEach(function (s, i) {
      stepFields(i).forEach(function (k) {
        var v = shown(k);
        if (v) out.push(F[k].short + ":" + (v.indexOf("\n") >= 0 ? "\n" : " ") + v);
        if (k === "leader" && C.messageExtraLine) out.push(C.messageExtraLine);
      });
    });
    return out.join("\n");
  }
  function waUrl() { return "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(message()); }

  /* ---------- رسم الخانات ---------- */
  function setError(k, msg) {
    var box = $("e-" + k), wrap = $("f-" + k);
    if (!box) return;
    box.textContent = msg; box.hidden = !msg;
    wrap.querySelectorAll("input,textarea").forEach(function (c) { if (msg) c.setAttribute("aria-invalid", "true"); else c.removeAttribute("aria-invalid"); });
  }
  function star(f) { return f.required ? el("i", { text: " *", "aria-hidden": "true" }) : null; }
  function changed(k, v) {
    data[k] = v; sent = false; orderId = "";
    if (!$("e-" + k).hidden) setError(k, check(k));
    saveSoon(); ticket();
  }
  function field(k) {
    var f = F[k], err = el("p", { cls: "err", id: "e-" + k, hidden: true });
    var hint = f.hint && el("p", { cls: "hint", id: "h-" + k, text: f.hint });
    var desc = (hint ? "h-" + k + " " : "") + "e-" + k;
    if (f.type === "service" || f.type === "choice") {
      var svc = f.type === "service";
      var list = svc ? C.services.map(function (s) { return [s.id, s.name, s.desc]; }) : f.options.map(function (o) { return [o, o]; });
      return el("fieldset", { cls: "field", id: "f-" + k, "aria-describedby": desc }, [
        el("legend", {}, [f.label, star(f)]), hint,
        el("div", { cls: "opts" + (svc ? " svc" : "") }, list.map(function (o) {
          var r = el("input", { type: "radio", name: k, value: o[0], required: f.required, on: { change: function () { changed(k, o[0]); } } });
          r.checked = data[k] === o[0];
          return el("label", { cls: "opt" }, [r, el("span", {}, [svc && thumb(o[0]), el("div", { text: o[1] }, [o[2] && el("small", { text: o[2] })])])]);
        })), err]);
    }
    var area = f.type === "area", extra = null;
    var c = el(area ? "textarea" : "input", {
      id: "i-" + k, name: k, cls: "control", placeholder: f.placeholder, "aria-describedby": desc, "aria-required": f.required ? "true" : null,
      type: area ? null : f.type === "phone" ? "tel" : f.type, inputmode: f.type === "phone" ? "tel" : null, rows: area ? f.rows || 3 : null, enterkeyhint: area ? null : "next", autocapitalize: f.type === "url" ? "none" : null, spellcheck: f.type === "url" ? "false" : null,
      min: f.type === "date" ? today() : null
    });
    c.value = data[k] || "";
    if (f.type === "date") {
      extra = el("p", { cls: "echo", "aria-live": "polite" });
      c.addEventListener("click", function () { try { c.showPicker(); } catch (e) { /* المتصفح يفتحه بنفسه */ } });
    } else if (f.max) extra = el("p", { cls: "count", hidden: true });
    function update() {
      if (f.type === "date") { var d = parseDay(c.value); extra.textContent = d ? fill(T.hijri, { date: hijri(d) }) : ""; }
      else if (f.max) { var n = Array.from(clean(c.value)).length; extra.hidden = n < f.max * .8; extra.textContent = n + " من " + f.max; }
    }
    c.addEventListener("input", function () { changed(k, c.value); update(); });
    update();
    return el("div", { cls: "field", id: "f-" + k }, [el("label", { cls: "label", "for": "i-" + k }, [f.label, star(f)]), hint, c, extra, err]);
  }
  // الصور: تنجهز في الجهاز، وترتفع بعد ما ينحفظ الطلب
  function photosField() {
    var row = el("ul", { cls: "pics" }), err = el("p", { cls: "err", id: "e-photos", role: "alert", hidden: true });
    var file = el("input", { type: "file", id: "i-photos", accept: "image/jpeg,image/png,image/webp", multiple: true, "aria-describedby": "h-photos e-photos" });
    var word = el("span", { text: T.photosAdd }), add = el("label", { cls: "pic-add" }, [file, word]);
    function draw() {
      row.replaceChildren.apply(row, pics.map(function (p, i) {
        return el("li", {}, [el("img", { src: p, alt: fill(T.photoAlt, { n: i + 1 }) }), el("button", { type: "button", "aria-label": fill(T.photoRemove, { n: i + 1 }), on: { click: function () { pics.splice(i, 1); orderId = ""; draw(); file.focus(); } } })]);
      }));
      add.hidden = pics.length >= 3;
    }
    file.addEventListener("change", function () {
      var list = [].slice.call(file.files, 0, 3 - pics.length); file.value = ""; err.hidden = true; word.textContent = T.photosBusy; file.disabled = true;
      list.reduce(function (p, f) {
        return p.then(function () { return window.shrinkPhoto(f, 1600, 390000); }).then(function (d) { if (pics.length < 3) pics.push(d); orderId = ""; }, function () { err.textContent = T.photosBad; err.hidden = false; });
      }, Promise.resolve()).then(function () { file.disabled = false; word.textContent = T.photosAdd; draw(); });
    });
    draw();
    return el("div", { cls: "field", id: "f-photos", role: "group", "aria-labelledby": "l-photos" }, [el("p", { cls: "label", id: "l-photos", text: T.photosLabel }), el("p", { cls: "hint", id: "h-photos", text: T.photosHint }), row, add, err]);
  }
  function hasPhotos(i) { return (C.steps[i].fields || []).indexOf("needBy") >= 0; }
  function art(id) { var t = $("art-" + id); return t ? t.content.cloneNode(true) : ""; }
  function thumb(id) { return el("div", { cls: "thumb thumb-" + id }, [art(id)]); }
  function pairs(keys, all) {
    return el("dl", {}, keys.reduce(function (a, k) {
      var v = shown(k);
      return v || all ? a.concat(el("dt", { text: F[k].short }), el("dd", { text: v || T.empty, cls: v ? null : "none" })) : a;
    }, []));
  }
  function ticket() {
    var keys = C.steps.reduce(function (a, s, i) { return a.concat(stepFields(i)); }, []).filter(shown);
    $("ticket-body").replaceChildren(keys.length ? pairs(keys) : el("p", { text: T.summaryEmpty }));
  }

  /* ---------- الخطوات ---------- */
  function render(dir, focus) {
    var s = C.steps[step], box = $("step"), last = C.steps.length - 1;
    var title = el("h3", { cls: "step-title", tabindex: "-1", text: s.title });
    var kids = [title];
    if (step > 0 && !s.review) kids.push(el("p", { cls: "picked" }, [el("span", {}, [F.service.short + ": ", el("strong", { text: service().name })]), el("button", { type: "button", cls: "link", text: T.edit, "aria-label": T.edit + " " + F.service.label, on: { click: function () { go(0); } } })]));
    if (stepFields(step).some(function (k) { return F[k].required; }) && step === 1) kids.push(el("p", { cls: "star-note", text: T.orderSub }));
    if (s.review) {
      kids.push(el("div", { cls: "review" }, C.steps.slice(0, last).map(function (x, i) {
        return el("section", {}, [el("h4", { text: x.title }), el("button", { type: "button", cls: "link", text: T.edit, "aria-label": T.edit + ": " + x.title, on: { click: function () { fromReview = true; go(i); } } }), pairs(stepFields(i), true), hasPhotos(i) && pics.length ? el("ul", { cls: "pics" }, pics.map(function (p, n) { return el("li", {}, [el("img", { src: p, alt: fill(T.photoAlt, { n: n + 1 }) })]); })) : null]);
      })), el("p", { cls: "hint privacy", text: T.privacy }), el("div", { id: "fail", role: "alert" }));
    } else { stepFields(step).forEach(function (k) { kids.push(field(k)); }); if (hasPhotos(step)) kids.push(photosField()); }
    box.className = "";
    box.replaceChildren.apply(box, kids);

    $("prog-text").textContent = fill(T.progress, { a: step + 1, b: C.steps.length });
    var bar = $("prog-bar");
    bar.setAttribute("aria-valuemax", C.steps.length); bar.setAttribute("aria-valuenow", step + 1);
    while (bar.children.length < C.steps.length) bar.append(el("i"));
    [].forEach.call(bar.children, function (b, i) { b.classList.toggle("done", i <= step); });
    $("nav").hidden = false; $("prog").hidden = false;
    $("next").textContent = s.review ? T.send : fromReview ? T.backToReview : T.next;
    $("back").textContent = T.back; $("back").hidden = step === 0;
    $("draft").hidden = !hasDraft();
    ticket();
    slide(box, dir);
    if (focus) { reveal(); title.focus({ preventScroll: true }); }
  }
  // في العربي التقدم يمشي لليسار، فالخطوة الجديدة تدخل من اليسار
  function slide(box, dir) {
    if (!dir || !box.animate) return;
    box.getAnimations().forEach(function (a) { a.cancel(); });
    box.animate(calm.matches ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "translateX(" + -28 * dir + "px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: "cubic-bezier(.22,1,.36,1)" });
  }
  function reveal() {
    var y = $("form").getBoundingClientRect().top;
    if (y < 80 || y > innerHeight * .55) scrollTo({ top: scrollY + y - 92, behavior: calm.matches ? "auto" : "smooth" });
  }
  function go(i) { var dir = i >= step ? 1 : -1; step = i; render(dir, true); save(); }

  function next() {
    if (closed || busy) return;
    if (C.steps[step].review) return send();
    var bad = stepFields(step).filter(function (k) { var m = check(k); setError(k, m); return m; });
    if (bad.length) {
      var c = $("f-" + bad[0]).querySelector("input,textarea");
      c.focus({ preventScroll: true });
      $("f-" + bad[0]).scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
      return;
    }
    if (fromReview) {
      var i = firstInvalid();
      if (i < 0) { fromReview = false; return go(C.steps.length - 1); }
      return go(i);
    }
    go(step + 1);
  }
  function pickFromCard(id) {
    if (closed) return;
    if (busy) return;
    data.service = id; sent = false; fromReview = false; orderId = "";
    step = 1;
    if (!stepFields(1).some(check)) step = 2;
    render(1, true); save();
  }

  /* ---------- الإرسال ---------- */
  var BASE = "projects/" + C.firebase.projectId + "/databases/(default)/documents";
  function newId() {
    var abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789", b = crypto.getRandomValues(new Uint8Array(20)), s = "";
    b.forEach(function (x) { s += abc[x % abc.length]; });
    return s;
  }
  function payload() {
    var f = { status: { stringValue: "new" } };
    C.steps.forEach(function (s, i) {
      stepFields(i).forEach(function (k) {
        var v = k === "service" || F[k].type === "date" ? data[k] : F[k].type === "phone" ? phone(data[k]) : shown(k);
        if (v) f[k] = { stringValue: v };
      });
    });
    if (pics.length) f.photos = { integerValue: String(pics.length) };
    return f;
  }
  function commit(writes, wait) {
    var stop = new AbortController(), t = setTimeout(function () { stop.abort(); }, wait);
    return fetch("https://firestore.googleapis.com/v1/" + BASE + ":commit?key=" + C.firebase.apiKey, {
      method: "POST", signal: stop.signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ writes: writes })
    }).then(function (r) {
      if (!r.ok && r.status !== 409) throw new Error("server");
    }).finally(function () { clearTimeout(t); });
  }
  // الحفظ بطلب واحد مباشر بدون مكتبات. رقم الطلب ثابت مع إعادة المحاولة، فما يتكرر الطلب لو انقطع الاتصال بعد وصوله
  function store() {
    return commit([
      { update: { name: BASE + "/orders/" + orderId, fields: payload() }, currentDocument: { exists: false }, updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }] },
      { update: { name: BASE + "/track/" + orderId, fields: { status: { stringValue: "new" } } }, currentDocument: { exists: false } }
    ], 15000);
  }
  // كل صورة لحالها، فلو انقطع الاتصال نكمل من اللي ما ارتفع
  function upload(id, list) {
    return list.reduce(function (p, x) {
      return p.then(function () { return x.ok ? null : commit([{ update: { name: BASE + "/photos/" + id + "_" + x.n, fields: { data: { stringValue: x.data } } }, currentDocument: { exists: false } }], 60000).then(function () { x.ok = true; }); });
    }, Promise.resolve());
  }
  function remember() {
    try {
      var a = JSON.parse(localStorage.getItem(MINE)); a = Array.isArray(a) ? a.filter(function (o) { return o && o.id !== orderId; }) : [];
      a.unshift({ id: orderId, service: data.service, committee: shown("committee") }); localStorage.setItem(MINE, JSON.stringify(a.slice(0, 20)));
    } catch (e) { /* التخزين مقفل */ }
  }
  function send() {
    tick();
    if (closed || busy || sent) return;
    var bad = firstInvalid();
    if (bad >= 0) { fromReview = true; go(bad); stepFields(bad).forEach(function (k) { setError(k, check(k)); }); return; }
    if (!orderId) orderId = newId();
    save(); setBusy(true);
    $("fail").replaceChildren();
    store().then(function () {
      setBusy(false); sent = true;
      try { localStorage.removeItem(KEY); } catch (e) { /* التخزين مقفل */ }
      remember(); renderSent();
      window.notifyOwner(T.notify + " " + orderId.slice(0, 5));
    }, function (e) {
      setBusy(false);
      $("fail").replaceChildren(el("p", { cls: "err", text: e.message === "server" ? T.failServer : T.failOffline }),
        el("a", { cls: "btn btn-line", href: waUrl(), target: "_blank", rel: "noopener noreferrer", text: T.failWhatsapp }));
      $("fail").scrollIntoView({ block: "center", behavior: calm.matches ? "auto" : "smooth" });
    });
  }
  function setBusy(on) {
    busy = on;
    $("next").setAttribute("aria-disabled", on); $("next").textContent = on ? T.sending : T.send;
    $("back").disabled = on; $("clear").disabled = on;
    $("step").querySelectorAll("button").forEach(function (b) { b.disabled = on; });
  }
  function renderSent() {
    var code = orderId.slice(0, 5), page = new URL("track/#" + orderId, location.href.split("#")[0]).href, text = message() + "\n" + T.orderNo + ": " + code + "\n" + T.trackLine + ": " + page, box = $("step");
    var title = el("h3", { cls: "step-title", tabindex: "-1", text: T.sentTitle });
    var area = el("textarea", { cls: "control", id: "msg", readonly: true, rows: 9 });
    area.value = text;
    var spare = el("div", { cls: "field", hidden: true }, [el("label", { cls: "label", "for": "msg", text: T.messageLabel }), area]);
    var ups = el("div", { cls: "ups", role: "status", hidden: !pics.length }), id = orderId, list = pics.map(function (d, i) { return { n: i + 1, data: d }; });
    function up() {
      ups.replaceChildren(el("p", { text: T.photosUp }));
      upload(id, list).then(function () { ups.replaceChildren(el("p", { text: T.photosDone })); }, function () {
        ups.replaceChildren(el("p", { cls: "err", text: T.photosFail }), el("button", { type: "button", cls: "btn btn-line", text: T.photosRetry, on: { click: up } }));
      });
    }
    if (list.length) up();
    box.className = "sent";
    box.replaceChildren(el("div", { cls: "dawn" }, [art("sent")]), title, el("p", {}, [fill(T.sentText, { phone: "\u2066" + shown("phone") + "\u2069" })]), el("p", { cls: "code", text: code }), ups,
      el("div", { cls: "nav" }, [el("a", { cls: "btn btn-sun btn-lg", href: page, text: T.trackCta })]),
      el("div", { cls: "tip extra" }, [el("p", { text: T.sentImages }), el("div", { cls: "nav" }, [
        el("a", { cls: "btn btn-line", href: "https://wa.me/" + C.whatsapp + "?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener noreferrer", text: T.openAgain }),
        el("button", { type: "button", cls: "link", text: T.copy, on: { click: function () { copy(text, area, spare); } } })])]), spare,
      el("div", { cls: "sent-more" }, [el("button", { type: "button", cls: "link", text: T.newOrder, on: { click: wipe } })]));
    $("nav").hidden = true; $("draft").hidden = true; $("prog").hidden = true;
    slide(box, 1); reveal(); title.focus({ preventScroll: true });
  }
  function copy(text, area, spare) {
    function manual() {
      spare.hidden = false;
      area.focus(); area.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      toast(ok ? T.copied : T.copyFail);
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(function () { toast(T.copied); }, manual);
    else manual();
  }

  /* ---------- المسح والتنبيه ---------- */
  function wipe() {
    if (busy) return;
    var old = { data: data, step: step, pics: pics }, wasSent = sent;
    data = {}; pics = []; orderId = ""; step = 0; sent = false; fromReview = false; save(); render(-1, true);
    if (!wasSent) toast(T.draftCleared, function () { if (closed) return; data = old.data; pics = old.pics; step = old.step; render(1, true); save(); });
  }
  var toastTimer = 0;
  function toast(msg, undo) {
    var t = $("toast"), b = t.querySelector("button");
    t.firstElementChild.textContent = msg;
    b.hidden = !undo; b.textContent = T.undo;
    b.onclick = function () { t.classList.remove("show"); undo(); };
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, undo ? 8000 : 3500);
  }

  /* ---------- العداد وقفل النموذج ---------- */
  var clock = {}, shownLeft = "";
  document.querySelectorAll("[data-u]").forEach(function (n) { clock[n.dataset.u] = n; });
  function put(n, v) { v = String(v); if (n.textContent !== v) n.textContent = v; }
  function tick() {
    var left = END - Date.now();
    if (!(left > 0)) return close();
    var s = Math.floor(left / 1000), d = Math.floor(s / 86400);
    put(clock.d, d); put(clock.h, Math.floor(s / 3600) % 24); put(clock.m, Math.floor(s / 60) % 60); put(clock.s, s % 60);
    var t = d ? fill(T.left, { n: daysText(d) }) : T.lastHours;
    if (t !== shownLeft) {
      shownLeft = t;
      document.querySelectorAll("[data-left]").forEach(function (n) { n.textContent = t; });
    }
    document.querySelector(".sun").style.transform = "translateY(" + (62 - 80 * Math.min(1, left / (SUN_DAYS * DAY))).toFixed(1) + "%)";
  }
  function close() {
    if (closed) return;
    closed = true; clearInterval(timer);
    var when = { date: C.deadlineLabel };
    $("timer-title").textContent = T.closedTitle; $("timer-sub").textContent = fill(T.closedSub, when);
    $("clock").hidden = true;
    document.querySelector(".sun").style.transform = "translateY(100%)";
    document.querySelectorAll("[data-left]").forEach(function (n) { n.textContent = T.closedTitle; });
    document.querySelectorAll("[data-card]").forEach(function (b) { b.disabled = true; b.textContent = T.closedCta; b.removeAttribute("aria-label"); });
    document.querySelectorAll("[data-order-link]").forEach(function (a) { a.hidden = true; });
    $("order-grid").hidden = true;
    $("closed").replaceChildren(el("strong", { text: T.closedTitle }), fill(T.closedSub, when));
    $("closed").hidden = false;
  }

  $("timer-title").textContent = T.timerTitle;
  $("timer-sub").textContent = fill(T.timerSub, { date: C.deadlineLabel });
  $("form").addEventListener("submit", function (e) { e.preventDefault(); next(); });
  $("back").addEventListener("click", function () { if (step > 0 && !busy) { fromReview = false; go(step - 1); } });
  $("clear").addEventListener("click", wipe);
  addEventListener("pagehide", function () { if (!sent) save(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(); else if (!sent) save(); });

  /* معرض الأعمال: يظهر فقط إذا الإعلامي أضاف عمل. كل عمل له اسم وصورة */
  fetch("https://firestore.googleapis.com/v1/" + BASE + "/works?pageSize=9&orderBy=createdAt%20desc&key=" + C.firebase.apiKey).then(function (r) { return r.ok ? r.json() : {}; }).then(function (r) {
    var a = (r.documents || []).map(function (d) { return { t: d.fields.title.stringValue, d: d.fields.data.stringValue }; }).filter(function (w) { return /^data:image\/jpeg;base64,/.test(w.d); });
    if (!a.length) return;
    $("works-list").replaceChildren.apply($("works-list"), a.map(function (w) { return el("li", {}, [el("img", { src: w.d, alt: w.t }), el("p", { text: w.t })]); }));
    $("works").hidden = false;
  }).catch(function () { /* المعرض إضافة، والصفحة تكمل بدونه */ });

  var restored = load();
  render(0, false);
  var timer = setInterval(tick, 1000);
  tick();
  if (restored && !closed) toast(T.draftRestored);
})();
