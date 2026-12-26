/* تنبيه الإيميل: يرسل رقم الطلب فقط إلى نموذج Google خاص بالإعلامي، وGoogle ترسل له إيميل. بدون أسماء ولا أرقام جوال.
   إذا فشل التنبيه ما يتأثر الطلب، لأنه انحفظ قبله */
window.notifyOwner = function (text) {
  "use strict";
  var n = window.SITE.notify;
  if (!n || !n.form || !n.entry) return;
  var b = new URLSearchParams(); b.set(n.entry, text);
  try { fetch("https://docs.google.com/forms/d/e/" + n.form + "/formResponse", { method: "POST", mode: "no-cors", keepalive: true, credentials: "omit", body: b }).catch(function () {}); } catch (e) { /* المتصفح قديم */ }
};
