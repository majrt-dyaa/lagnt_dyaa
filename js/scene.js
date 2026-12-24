/* المشهد المتحرك: عمق الجبال مع التمرير، ونجوم تلمع، وشرر من النار */
(function () {
  "use strict";
  var hero = document.querySelector(".hero"), bar = document.querySelector(".bar");
  var layers = [].slice.call(document.querySelectorAll(".layer"));
  var stars = document.querySelector(".stars"), sparks = document.querySelector(".sparks");
  var fire = document.querySelector(".flames");
  var calm = matchMedia("(prefers-reduced-motion: reduce)");
  var sc = stars.getContext("2d"), pc = sparks.getContext("2d");
  var dpr = 1, sky = [], bits = [], visible = true, raf = 0, last = 0, lastStars = 0, ticking = false;
  var SW = 220, SH = 300;

  function size() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = stars.clientWidth, h = stars.clientHeight;
    stars.width = w * dpr; stars.height = h * dpr;
    sky = [];
    var n = Math.round(Math.min(170, w * h / 4200));
    for (var i = 0; i < n; i++) {
      var y = Math.pow(Math.random(), 1.5);
      sky.push({ x: Math.random() * w, y: y * h, r: Math.random() < .12 ? 1.7 : .5 + Math.random() * .7, a: (1 - y) * .7 + .15, p: Math.random() * 6.3, s: .5 + Math.random() * 1.6 });
    }
    // الشرر يطلع من مكان النار الفعلي في أي مقاس (بدون تأثير حركة الدخول)
    var svg = fire.ownerSVGElement, k = svg.clientWidth / 1440 || 1;
    var x = hero.clientWidth / 2 + (770 - 720) * k, yb = hero.clientHeight - 60 * k;
    sparks.width = SW * dpr; sparks.height = SH * dpr;
    sparks.style.width = SW + "px"; sparks.style.height = SH + "px";
    sparks.style.transform = "translate(" + (x - SW / 2) + "px," + (yb - SH) + "px)";
    drawStars(0);
  }
  function drawStars(t) {
    sc.setTransform(dpr, 0, 0, dpr, 0, 0);
    sc.clearRect(0, 0, stars.width, stars.height);
    sc.fillStyle = "#ffe9c8";
    for (var i = 0; i < sky.length; i++) {
      var s = sky[i];
      sc.globalAlpha = s.a * (calm.matches ? .85 : .6 + .4 * Math.sin(t / 1000 * s.s + s.p));
      sc.beginPath(); sc.arc(s.x, s.y, s.r, 0, 6.283); sc.fill();
    }
  }
  function drawSparks(dt) {
    if (bits.length < 26 && Math.random() < dt * 11) bits.push({ x: SW / 2 + (Math.random() - .5) * 34, y: SH - 24, v: 45 + Math.random() * 70, w: Math.random() * 6.3, l: 0, m: 1.4 + Math.random() * 1.6, r: .9 + Math.random() * 1.3 });
    pc.setTransform(dpr, 0, 0, dpr, 0, 0);
    pc.clearRect(0, 0, SW, SH);
    bits = bits.filter(function (b) { return (b.l += dt) < b.m; });
    bits.forEach(function (b) {
      b.y -= b.v * dt; b.x += Math.sin(b.l * 3 + b.w) * 16 * dt;
      pc.globalAlpha = 1 - b.l / b.m; pc.fillStyle = b.l < b.m * .4 ? "#ffd595" : "#ffac27";
      pc.beginPath(); pc.arc(b.x, b.y, b.r, 0, 6.283); pc.fill();
    });
  }
  function frame(t) {
    raf = 0;
    if (!visible || document.hidden || calm.matches) return;
    var dt = Math.min((t - last) / 1000, .05); last = t;
    if (t - lastStars > 66) { drawStars(t); lastStars = t; }
    drawSparks(dt);
    raf = requestAnimationFrame(frame);
  }
  function play() { if (!raf && visible && !document.hidden && !calm.matches) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  function scroll() {
    ticking = false;
    var y = window.scrollY;
    bar.classList.toggle("stuck", y > 40);
    if (y <= hero.offsetHeight) layers.forEach(function (l) {
      l.style.transform = calm.matches ? "" : "translate3d(0," + (y * l.dataset.depth).toFixed(1) + "px,0)";
    });
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(scroll); } }

  addEventListener("scroll", onScroll, { passive: true });
  // يعيد القياس كل ما تغير مقاس الواجهة، حتى لو اكتمل تنسيق الصفحة بعد تشغيل هذا الملف
  new ResizeObserver(size).observe(stars);
  document.addEventListener("visibilitychange", play);
  calm.addEventListener("change", function () { pc.clearRect(0, 0, sparks.width, sparks.height); drawStars(0); scroll(); play(); });
  new IntersectionObserver(function (e) { visible = e[0].isIntersecting; play(); }).observe(hero);
  size(); scroll(); play();
})();
