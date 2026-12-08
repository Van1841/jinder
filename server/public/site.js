(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Fill this in once the app is on Google Play, e.g. 'https://play.google.com/store/apps/details?id=com.jinderjobs.app'. Empty = no button.
  var PLAY_URL = '';
  var $ = function (id) { return document.getElementById(id); };
  if ($('yr')) $('yr').textContent = String(new Date().getFullYear());

  /* ---- background: drifting red lights ---- */
  var cv = $('bg');
  if (cv && !reduce) {
    var ctx = cv.getContext('2d'), W = 0, H = 0, dots = [];
    var size = function () { W = cv.width = innerWidth; H = cv.height = innerHeight; };
    size(); addEventListener('resize', size);
    for (var i = 0; i < 46; i++) dots.push({ x: Math.random(), y: Math.random(), r: 1 + Math.random() * 2.4, s: .0001 + Math.random() * .00025, a: Math.random() * 6.28 });
    var mx = .5, my = .5;
    addEventListener('pointermove', function (e) { mx = e.clientX / innerWidth; my = e.clientY / innerHeight; });
    (function frame(t) {
      ctx.clearRect(0, 0, W, H);
      var g = ctx.createRadialGradient(mx * W, my * H, 0, mx * W, my * H, Math.max(W, H) * .5);
      g.addColorStop(0, 'rgba(229,56,59,.10)'); g.addColorStop(1, 'rgba(229,56,59,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      dots.forEach(function (d) {
        d.a += d.s * 16; var x = (d.x + Math.cos(d.a) * .03) * W, y = (d.y + Math.sin(d.a * 1.3) * .04) * H;
        ctx.beginPath(); ctx.arc(x, y, d.r, 0, 6.28); ctx.fillStyle = 'rgba(255,107,110,.55)'; ctx.fill();
      });
      for (var a = 0; a < dots.length; a++) for (var b = a + 1; b < dots.length; b++) {
        var ax = (dots[a].x + Math.cos(dots[a].a) * .03) * W, ay = (dots[a].y + Math.sin(dots[a].a * 1.3) * .04) * H;
        var bx = (dots[b].x + Math.cos(dots[b].a) * .03) * W, by = (dots[b].y + Math.sin(dots[b].a * 1.3) * .04) * H;
        var dd = Math.hypot(ax - bx, ay - by);
        if (dd < 130) { ctx.strokeStyle = 'rgba(229,56,59,' + (0.16 * (1 - dd / 130)) + ')'; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); }
      }
      requestAnimationFrame(frame);
    })(0);
  }

  /* ---- scroll reveal ---- */
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }); }, { threshold: .12 }) : null;
  document.querySelectorAll('.reveal').forEach(function (n, i) { n.style.transitionDelay = (i % 4) * 80 + 'ms'; if (io) io.observe(n); else n.classList.add('in'); });

  /* ---- the swiping demo card stack ---- */
  var JOBS = [
    ['Head Chef', 'Saffron Kitchen · Pune', '₹45,000 / month', ['Menu planning', 'Food safety'], '🍳'],
    ['Delivery Driver', 'FastLane · Delhi', '₹28,000 / month', ['Two-wheeler', 'Night shift'], '🚚'],
    ['Electrician', 'BrightWorks · Mumbai', '₹600 / hour', ['Wiring', 'Safety'], '⚡'],
    ['Care Assistant', 'Kind Hands · Leeds', '£13 / hour', ['Elderly care', 'Weekends'], '🩺'],
    ['Frontend Developer', 'Northwind · Remote', '$70k / year', ['React', 'TypeScript'], '💻'],
  ];
  var deck = $('deck'), toast = $('toast'), idx = 0;
  function card(j) {
    var c = document.createElement('div'); c.className = 'jc';
    var hue = (idx * 37) % 360;
    var h = document.createElement('div'); h.className = 'hero-b'; h.style.background = 'linear-gradient(135deg,#5c1013,#120708)'; h.textContent = j[4];
    var info = document.createElement('div'); info.className = 'info';
    [['div', 'tagr', 'Job'], ['h4', '', j[0]], ['p', '', j[1]], ['div', 'pay', j[2]]].forEach(function (r) { var e = document.createElement(r[0]); if (r[1]) e.className = r[1]; e.textContent = r[2]; info.appendChild(e); });
    var chips = document.createElement('div'); chips.className = 'chips'; j[3].forEach(function (s) { var sp = document.createElement('span'); sp.textContent = s; chips.appendChild(sp); }); info.appendChild(chips);
    [['l', 'APPLY'], ['r', 'SKIP'], ['u', 'SUPER']].forEach(function (s) { var st = document.createElement('div'); st.className = 'stamp ' + s[0]; st.textContent = s[1]; c.appendChild(st); });
    c.appendChild(h); c.appendChild(info); void hue; return c;
  }
  var cards = [];
  function fill() { while (cards.length < 3) { var c = card(JOBS[idx++ % JOBS.length]); deck.insertBefore(c, deck.firstChild); cards.push(c); } layout(); }
  function layout() { cards.forEach(function (c, i) { c.classList.remove('under1', 'under2'); c.style.zIndex = String(10 - i); if (i === 1) c.classList.add('under1'); if (i === 2) c.classList.add('under2'); }); }
  var MOVES = [['go-right', 'Applied ✓', ''], ['go-left', '', ''], ['go-up', '★ Super applied!', 'sup'], ['go-right', 'Applied ✓', '']];
  var step = 0;
  function swipe() {
    var top = cards[0]; if (!top) return; var m = MOVES[step++ % MOVES.length];
    top.classList.add(m[0]);
    if (m[1]) { toast.textContent = m[1]; toast.className = 'toast on ' + m[2]; setTimeout(function () { toast.className = 'toast'; }, 1100); }
    setTimeout(function () { top.remove(); cards.shift(); fill(); }, 800);
  }
  if (deck) { fill(); if (!reduce) setInterval(swipe, 2200); }

  /* ---- live numbers and sources from our own server ---- */
  function count(el, to) {
    if (reduce) { el.textContent = to.toLocaleString(); return; }
    var t0 = performance.now(); (function tick(t) { var p = Math.min(1, (t - t0) / 1400); el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3))).toLocaleString(); if (p < 1) requestAnimationFrame(tick); })(t0);
  }
  fetch('/api/jobs?limit=1').then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !d.sources) return;
    var total = d.sources.reduce(function (n, s) { return n + (s.count || 0); }, 0);
    if (!total) return;
    $('stats').hidden = false; count($('n-jobs'), total); count($('n-src'), d.sources.filter(function (s) { return s.count > 0; }).length);
    var names = d.sources.filter(function (s) { return s.count > 0; }).map(function (s) { return s.name; });
    var track = $('track'); if (track && names.length) { for (var k = 0; k < 2; k++) names.forEach(function (n) { var sp = document.createElement('span'); sp.textContent = n; track.appendChild(sp); }); }
    else if ($('track')) $('track').parentNode.hidden = true;
  }).catch(function () { if ($('track')) $('track').parentNode.hidden = true; });

  /* ---- buttons: only show what really exists ---- */
  fetch('/app/', { method: 'HEAD' }).then(function (r) { if (r.ok) { $('open-app').hidden = false; $('cta-app').hidden = false; } }).catch(function () {});
  if (PLAY_URL) { $('cta-play').href = PLAY_URL; $('cta-play').hidden = false; }
})();
