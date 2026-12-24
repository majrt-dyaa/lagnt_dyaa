/* منطق الموقع: تعبئة النصوص، العداد، نموذج الطلب، وإرسال الواتساب.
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
  document.querySelectorAll("[data-t]").forEach(function (n) { n.textContent = fill(T[n.dataset.t], { date: C.deadlineLabel }); });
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

  /* الخط يتحمل بدون ما يأخر ظهور الصفحة */
  function font(f, then) { document.head.append(el("link", { rel: "stylesheet", href: "assets/fonts/" + f + ".css", on: then ? { load: then, error: then } : {} })); }
  font("display", function () { font("sans-bold"); }); // خط العنوان أول
  font("sans");

  /* ---------- الحالة والمسودة ---------- */
  var data = {}, step = 0, fromReview = false, sent = false, closed = false, saveTimer = 0;

  function service() { return C.services.find(function (s) { return s.id === data.service; }); }
  function stepFields(i) {
    var s = C.steps[i];
    if (s.fields) return s.fields;
    return s.review || !service() ? [] : s[service().details];
  }
  function hasDraft() { return Object.keys(data).some(function (k) { return clean(data[k]) !== ""; }); }
  function save() {
    clearTimeout(saveTimer);
    try { if (hasDraft()) localStorage.setItem(KEY, JSON.stringify({ data: data, step: step })); else localStorage.removeItem(KEY); } catch (e) { /* التخزين مقفل: النموذج يشتغل بدون حفظ */ }
    $("draft").hidden = !hasDraft();
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 250); $("draft").hidden = !hasDraft(); }
  function load() {
    try {
      var d = JSON.parse(localStorage.getItem(KEY));
      if (!d || typeof d.data !== "object" || !d.data) return false;
      Object.keys(F).forEach(function (k) { if (typeof d.data[k] === "string") data[k] = d.data[k].slice(0, 20000); });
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
  function check(k) {
    var f = F[k], v = clean(data[k]);
    if (!v) return f.required ? f.error : "";
    if (f.max && Array.from(v).length > f.max) return fill(T.tooLong, { max: f.max });
    if (f.type === "url" && link(v) === null) return f.error;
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
    data[k] = v; sent = false;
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
          return el("label", { cls: "opt" }, [r, el("span", {}, [el("div", { text: o[1] }, [o[2] && el("small", { text: o[2] })])])]);
        })), err]);
    }
    var area = f.type === "area", extra = null;
    var c = el(area ? "textarea" : "input", {
      id: "i-" + k, name: k, cls: "control", placeholder: f.placeholder, "aria-describedby": desc, "aria-required": f.required ? "true" : null,
      type: area ? null : f.type, rows: area ? f.rows || 3 : null, enterkeyhint: area ? null : "next", autocapitalize: f.type === "url" ? "none" : null, spellcheck: f.type === "url" ? "false" : null,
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
        return el("section", {}, [el("h4", { text: x.title }), el("button", { type: "button", cls: "link", text: T.edit, "aria-label": T.edit + ": " + x.title, on: { click: function () { fromReview = true; go(i); } } }), pairs(stepFields(i), true)]);
      })), el("p", { cls: "tip", text: T.images }));
    } else stepFields(step).forEach(function (k) { kids.push(field(k)); });
    box.className = "";
    box.replaceChildren.apply(box, kids);

    $("prog-text").textContent = fill(T.progress, { a: step + 1, b: C.steps.length });
    var bar = $("prog-bar");
    bar.setAttribute("aria-valuemax", C.steps.length); bar.setAttribute("aria-valuenow", step + 1);
    while (bar.children.length < C.steps.length) bar.append(el("i"));
    [].forEach.call(bar.children, function (b, i) { b.classList.toggle("done", i <= step); });
    $("nav").hidden = false;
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
    if (closed) return;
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
    data.service = id; sent = false; fromReview = false;
    step = 1;
    if (!F.committee.required || (!check("committee") && !check("leader"))) step = 2;
    render(1, true); save();
  }

  /* ---------- الإرسال ---------- */
  var lastOpen = 0;
  function send() {
    tick();
    if (closed || Date.now() - lastOpen < 1500) return; // الضغط المتكرر يفتح واتساب مرة وحدة
    var bad = firstInvalid();
    if (bad >= 0) { fromReview = true; go(bad); stepFields(bad).forEach(function (k) { setError(k, check(k)); }); return; }
    lastOpen = Date.now();
    save();
    el("a", { href: waUrl(), target: "_blank", rel: "noopener noreferrer" }).click();
    sent = true; renderSent();
  }
  function renderSent() {
    var text = message(), box = $("step");
    var title = el("h3", { cls: "step-title", tabindex: "-1", text: T.sentTitle });
    var area = el("textarea", { cls: "control", id: "msg", readonly: true, rows: 9 });
    area.value = text;
    box.className = "sent";
    box.replaceChildren(title, el("p", { text: T.sentImages }),
      el("div", { cls: "nav" }, [
        el("a", { cls: "btn btn-sun btn-lg", href: waUrl(), target: "_blank", rel: "noopener noreferrer", text: T.openAgain }),
        el("button", { type: "button", cls: "btn btn-line btn-lg", text: T.copy, on: { click: function () { copy(text, area); } } })]),
      el("p", { cls: "tip" }, [T.noWhatsapp + " ", el("span", { cls: "num", text: "+" + C.whatsapp })]),
      el("div", { cls: "field" }, [el("label", { cls: "label", "for": "msg", text: T.messageLabel }), area]),
      el("div", { cls: "sent-more" }, [
        el("button", { type: "button", cls: "link", text: T.editOrder, on: { click: function () { sent = false; go(C.steps.length - 1); } } }),
        el("button", { type: "button", cls: "link", text: T.newOrder, on: { click: wipe } })]));
    $("nav").hidden = true; $("draft").hidden = true;
    slide(box, 1); reveal(); title.focus({ preventScroll: true });
  }
  function copy(text, area) {
    function manual() {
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
    var old = { data: data, step: step };
    data = {}; step = 0; sent = false; fromReview = false; lastOpen = 0;
    save(); render(-1, true);
    toast(T.draftCleared, function () { if (closed) return; data = old.data; step = old.step; render(1, true); save(); });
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
  $("back").addEventListener("click", function () { if (step > 0) { fromReview = false; go(step - 1); } });
  $("clear").addEventListener("click", wipe);
  addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", function () { if (document.hidden) save(); else tick(); });

  var restored = load();
  render(0, false);
  var timer = setInterval(tick, 1000);
  tick();
  if (restored && !closed) toast(T.draftRestored);
})();
