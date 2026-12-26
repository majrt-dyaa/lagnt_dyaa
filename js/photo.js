/* يصغّر الصورة داخل جهاز المستخدم قبل الرفع، ويحولها JPEG. الموقع وبيانات الكاميرا المخفية داخل الصورة تنشال مع التحويل */
window.shrinkPhoto = function (file, side, max) {
  "use strict";
  return new Promise(function (done, fail) {
    var url = URL.createObjectURL(file), img = new Image();
    img.onerror = function () { URL.revokeObjectURL(url); fail(new Error("image")); };
    img.onload = function () {
      var out = "", q = .82, s = side, c = document.createElement("canvas"), x = c.getContext("2d");
      for (var i = 0; i < 12; i++) {
        var k = Math.min(1, s / Math.max(img.naturalWidth, img.naturalHeight));
        c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
        x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        out = c.toDataURL("image/jpeg", q);
        if (out.length <= max) break;
        if (q > .6) q -= .1; else s = Math.round(s * .8);
      }
      URL.revokeObjectURL(url);
      if (out.length <= max && out.indexOf("data:image/jpeg;base64,") === 0) done(out); else fail(new Error("image"));
    };
    img.src = url;
  });
};
