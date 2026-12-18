/* =====================================================================
   IDEAS CONTROL · Dictado por voz para comentarios y bitácoras
   shared/js/dictado.js — agrega «🎙 Dictar» junto a los cuadros de comentario.
   - Usa el reconocimiento de voz del navegador (Chrome, Edge, Android; Safari con límites). Sin costo.
     El navegador envía la voz a su servicio (Google o Apple) para reconocerla. Donde no existe (Firefox), el botón
     aparece igual y al pulsarlo explica que hay que usar Chrome o Edge.
   - Máximo 30 segundos por nota (se corta sola). El texto se agrega al cuadro: la persona lo revisa antes de guardar.
   - Uso: IC.dictado.auto(['#segTexto', 'textarea[name=comentario]']) — encuentra los cuadros aunque se creen después.
   ===================================================================== */
(function () {
  'use strict';
  window.IC = window.IC || {};
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const MAX = 30;
  let activo = null;   // un solo dictado a la vez

  function estilos() {
    if (document.getElementById('icDictadoCss')) return;
    const st = document.createElement('style'); st.id = 'icDictadoCss';
    st.textContent = '.ic-dicta{display:flex;align-items:center;gap:8px;margin-top:6px;flex-wrap:wrap}' +
      '.ic-dicta button{font:inherit;font-size:13px;font-weight:600;border:1px solid #DCE4EA;background:#fff;color:#0E76BC;border-radius:99px;padding:5px 12px;cursor:pointer;display:inline-flex;align-items:center;gap:6px}' +
      '.ic-dicta button:hover{border-color:#0E76BC}' +
      '.ic-dicta button.on{background:#C0392B;border-color:#C0392B;color:#fff;animation:icDictaPulso 1.2s infinite}' +
      '.ic-dicta .est{font-size:12px;color:#5B6770}' +
      '@keyframes icDictaPulso{0%,100%{box-shadow:0 0 0 0 rgba(192,57,43,.45)}50%{box-shadow:0 0 0 6px rgba(192,57,43,0)}}';
    document.head.appendChild(st);
  }

  function agregar(ta) {
    if (!ta || ta.dataset.dictado) return;
    ta.dataset.dictado = '1'; estilos();
    const caja = document.createElement('div'); caja.className = 'ic-dicta';
    caja.innerHTML = '<button type="button" title="Dictar el comentario (máximo ' + MAX + ' segundos)">🎙 Dictar</button><span class="est"></span>';
    ta.insertAdjacentElement('afterend', caja);
    const b = caja.querySelector('button'), est = caja.querySelector('.est');
    let rec = null, t0 = 0, reloj = 0, base = '', finalTxt = '';

    function parar(msg) {
      if (rec) { try { rec.stop(); } catch (e) { /* ya detenido */ } }
      clearInterval(reloj); b.classList.remove('on'); b.textContent = '🎙 Dictar';
      est.textContent = msg || ''; if (activo === parar) activo = null;
    }
    b.addEventListener('click', () => {
      if (!SR) { est.textContent = 'Este navegador no permite dictar. Usa Chrome o Edge (en iPhone, Safari).'; return; }
      if (rec && b.classList.contains('on')) { parar('Listo: revisa el texto antes de agregarlo.'); return; }
      if (activo) activo();
      rec = new SR(); rec.lang = 'es-CO'; rec.continuous = true; rec.interimResults = true;
      base = ta.value ? ta.value.replace(/\s+$/, '') + ' ' : ''; finalTxt = '';
      rec.onresult = (e) => {
        let prov = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i]; if (r.isFinal) finalTxt += r[0].transcript.trim() + ' '; else prov += r[0].transcript;
        }
        let txt = (finalTxt + prov).trim();
        if (txt && (!base || /[.!?¿¡:]\s*$/.test(base))) txt = txt.charAt(0).toUpperCase() + txt.slice(1);
        ta.value = base + txt;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      };
      rec.onerror = (e) => {
        const m = { 'not-allowed': 'Permite el micrófono en el navegador para dictar.', 'service-not-allowed': 'Permite el micrófono en el navegador para dictar.',
          'no-speech': 'No se escuchó nada. Intenta de nuevo.', 'audio-capture': 'No se encontró un micrófono.', network: 'Sin conexión para reconocer la voz.' }[e.error];
        parar(m || 'No se pudo dictar (' + e.error + ').');
      };
      rec.onend = () => { if (b.classList.contains('on')) parar('Listo: revisa el texto antes de agregarlo.'); };
      try { rec.start(); } catch (e) { parar('No se pudo iniciar el dictado.'); return; }
      activo = parar; t0 = Date.now(); b.classList.add('on'); b.textContent = '■ Detener';
      est.textContent = 'Escuchando… ' + MAX + ' s';
      reloj = setInterval(() => {
        const q = MAX - Math.floor((Date.now() - t0) / 1000);
        if (q <= 0) parar('Se alcanzaron los ' + MAX + ' segundos. Revisa el texto.'); else est.textContent = 'Escuchando… ' + q + ' s';
      }, 250);
    });
  }

  IC.dictado = {
    disponible: !!SR,
    agregar,
    auto(selectores) {
      const sel = [].concat(selectores).join(',');
      const revisar = (raiz) => { if (raiz.querySelectorAll) raiz.querySelectorAll(sel).forEach(agregar); if (raiz.matches && raiz.matches(sel)) agregar(raiz); };
      const iniciar = () => {
        revisar(document);
        new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) revisar(n); }))).observe(document.body, { childList: true, subtree: true });
      };
      if (document.body) iniciar(); else document.addEventListener('DOMContentLoaded', iniciar);
    }
  };
})();
