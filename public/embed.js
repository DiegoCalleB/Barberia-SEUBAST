/*
 * Componente integrable del Estilista IA (Fase 8).
 *
 * La barbería pega UNA línea en su web:
 *
 *   <script src="https://SU-DOMINIO/embed.js" data-shop="salamanca"></script>
 *
 * Opcional: data-name="Nombre de la barbería" (texto del botón) y
 * data-label="Texto del botón" (sustituye al texto por defecto).
 *
 * El script inyecta un botón lanzador fijo («Pruébate un look con IA»)
 * que abre /embed/<slug> en un modal con iframe casi a pantalla completa.
 * El dominio base sale del propio src del script: el mismo archivo sirve
 * en cualquier despliegue sin tocarlo.
 *
 * Defensivo por diseño: todo va en un IIFE, con namespace y prefijo
 * propios (seubast-embed-), sin tocar el DOM de la anfitriona salvo para
 * añadir sus dos nodos, y si algo falla no lanza errores a la página.
 */
(function () {
  'use strict';

  try {
    var script = document.currentScript;
    if (!script) {
      var scripts = document.getElementsByTagName('script');
      for (var i = scripts.length - 1; i >= 0; i--) {
        if (/\/embed\.js(\?.*)?$/.test(scripts[i].src || '')) {
          script = scripts[i];
          break;
        }
      }
    }
    if (!script || !script.src) return;
    if (document.getElementById('seubast-embed-launcher')) return; // ya inyectado

    var slugRaw = (script.getAttribute('data-shop') || '').trim().toLowerCase();
    var slug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slugRaw) ? slugRaw : null;
    if (!slug) return; // sin slug válido no hay barbería: no se pinta nada

    var base = new URL(script.src, window.location.href).origin;
    var shopName = (script.getAttribute('data-name') || '').trim().slice(0, 60);
    var label =
      (script.getAttribute('data-label') || '').trim().slice(0, 60) ||
      'Pruébate un look con IA';
    var embedUrl = base + '/embed/' + encodeURIComponent(slug) + '?origen=web';

    var style = document.createElement('style');
    style.id = 'seubast-embed-style';
    style.textContent =
      '.seubast-embed-launcher{position:fixed;right:18px;bottom:18px;z-index:2147483000;' +
      'background:#111;color:#f5d67b;border:1px solid #f5d67b;border-radius:999px;' +
      'padding:12px 20px;font:600 14px/1.2 system-ui,-apple-system,"Segoe UI",sans-serif;' +
      'cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35)}' +
      '.seubast-embed-launcher:hover{background:#000}' +
      '.seubast-embed-overlay{position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.72);' +
      'display:flex;align-items:center;justify-content:center;padding:12px}' +
      '.seubast-embed-frame-wrap{position:relative;width:100%;max-width:1100px;height:100%;max-height:860px;' +
      'background:#fff;border-radius:14px;overflow:hidden}' +
      '.seubast-embed-frame{width:100%;height:100%;border:0;display:block}' +
      '.seubast-embed-close{position:absolute;top:8px;right:8px;z-index:2;width:38px;height:38px;' +
      'border-radius:999px;border:1px solid rgba(0,0,0,.15);background:rgba(255,255,255,.94);color:#111;' +
      'font:600 18px/1 system-ui,sans-serif;cursor:pointer}';
    document.head.appendChild(style);

    var button = document.createElement('button');
    button.id = 'seubast-embed-launcher';
    button.className = 'seubast-embed-launcher';
    button.type = 'button';
    button.textContent = shopName ? label + ' · ' + shopName : label;
    button.setAttribute('aria-label', label);

    var overlay = null;
    function closeModal() {
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      overlay = null;
      document.removeEventListener('keydown', onKeydown, true);
    }
    function onKeydown(event) {
      if (event.key === 'Escape') closeModal();
    }
    function openModal() {
      if (overlay) return;
      overlay = document.createElement('div');
      overlay.className = 'seubast-embed-overlay';
      overlay.id = 'seubast-embed-overlay';

      var wrap = document.createElement('div');
      wrap.className = 'seubast-embed-frame-wrap';

      var close = document.createElement('button');
      close.className = 'seubast-embed-close';
      close.type = 'button';
      close.textContent = '×';
      close.setAttribute('aria-label', 'Cerrar');
      close.addEventListener('click', closeModal);

      var frame = document.createElement('iframe');
      frame.className = 'seubast-embed-frame';
      frame.src = embedUrl;
      frame.title = label;
      frame.setAttribute('allow', 'camera; microphone');

      wrap.appendChild(close);
      wrap.appendChild(frame);
      overlay.appendChild(wrap);
      overlay.addEventListener('click', function (event) {
        if (event.target === overlay) closeModal();
      });
      document.addEventListener('keydown', onKeydown, true);
      document.body.appendChild(overlay);
    }

    button.addEventListener('click', openModal);
    document.body.appendChild(button);
  } catch (err) {
    /* El integrable nunca debe romper la web anfitriona. */
    if (window.console && console.warn) console.warn('seubast-embed:', err);
  }
})();
