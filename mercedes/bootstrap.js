/* ============================================================
   Boot: pick WebGL 3D mode when available, else the 2D studio
   fallback. Loads local scripts in order (no CDN, no modules).
   ============================================================ */
(function () {
  'use strict';
  var html = document.documentElement;
  var mode = null;

  function param(k) {
    try { return new URLSearchParams(location.search).get(k); } catch (e) { return null; }
  }

  function hasWebGL() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return false;
      if (typeof window.WebGLRenderingContext === 'undefined') return false;
      var lose = gl.getExtension && gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      return true;
    } catch (e) { return false; }
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false;
      s.onload = function () { resolve(); };
      s.onerror = function () { reject(new Error('failed to load ' + src)); };
      document.head.appendChild(s);
    });
  }

  function start2D(reason) {
    if (mode === '2d') return;
    mode = '2d';
    html.classList.remove('mode3d');
    html.classList.add('mode2d');
    window.__showroomMode = '2d';
    try { window.__showroomFallbackReason = reason || 'no-webgl'; } catch (e) {}
    // contextual note + title for the fallback viewer
    try {
      var note = document.getElementById('webglNote');
      var span = note ? note.querySelector('span') : null;
      if (reason === 'model-load-failed' || reason === 'lib-error') {
        if (span) span.textContent = 'مدل‌های سه‌بعدی GLB در این بسته در دسترس نیستند؛ نمای استودیویی فعال شد. برای تجربهٔ سه‌بعدی، نسخهٔ کامل پورتفولیو را در مرورگر باز کنید.';
      } else if (reason === 'forced') {
        if (span) span.textContent = 'نمای استودیویی دوبعدی فعال است (حالت ?2d=1). برای نمایش سه‌بعدی این پارامتر را حذف کنید.';
      }
      document.title = 'نمایشگاه مرسدس‑AMG GT 63';
    } catch (e) {}
    if (window.__app2dLoading) return;
    window.__app2dLoading = true;
    // 2D studio viewer (existing app.js, classic script, no dependencies)
    loadScript('app.js').catch(function () {
      var st = document.getElementById('lstatus');
      if (st) st.textContent = 'خطا در بارگذاری نمایشگاه';
    });
  }

  function start3D() {
    mode = '3d';
    html.classList.add('mode3d');
    html.classList.remove('mode2d');
    window.__showroomMode = '3d';
    var vendor = [
      'vendor/three.min.js',
      'vendor/BufferGeometryUtils.js',
      'vendor/GLTFLoader.js',
      'vendor/RGBELoader.js',
      'vendor/OrbitControls.js',
      'vendor/RoomEnvironment.js',
      'vendor/DRACOLoader.js',
      'vendor/MeshoptDecoder.js'
    ];
    var chain = Promise.resolve();
    vendor.forEach(function (src) {
      chain = chain.then(function () { return loadScript(src); });
    });
    chain.then(function () { return loadScript('showroom3d.js'); })
      .catch(function (err) {
        console.warn('[showroom] 3D mode unavailable → 2D fallback:', err && err.message);
        start2D('lib-error');
      });
  }

  window.__fallbackTo2D = function (reason) { start2D(reason || 'webgl-init-failed'); };

  var force2d = param('2d') === '1' || param('mode') === '2d';
  if (force2d) {
    start2D('forced');
  } else if (!hasWebGL()) {
    start2D('no-webgl');
  } else {
    start3D();
  }
})();
