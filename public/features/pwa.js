'use strict';
/* ============================================================
   Darkgram — PWA: регистрация service worker + установка
   Отдельный файл, подключается после app.js.
   ============================================================ */
(function () {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });

  // Кнопка «Установить приложение»
  let deferred = null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    showInstallBtn();
  });

  function showInstallBtn() {
    if (document.getElementById('dgInstall')) return;
    const b = document.createElement('button');
    b.id = 'dgInstall';
    b.textContent = '📲 Установить приложение';
    b.style.cssText = 'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:9500;' +
      'padding:11px 20px;border-radius:14px;font-size:13.5px;font-weight:600;cursor:pointer;' +
      'background:linear-gradient(135deg,#8b5cf6,#ec4899);color:#fff;border:none;' +
      'box-shadow:0 12px 30px rgba(139,92,246,.45);animation:dgPop .25s ease';
    b.onclick = async () => {
      if (!deferred) { b.remove(); return; }
      deferred.prompt();
      try { await deferred.userChoice; } catch (e) {}
      deferred = null;
      b.remove();
    };
    document.body.appendChild(b);
    setTimeout(() => { try { b.remove(); } catch (e) {} }, 12000);
  }
})();
