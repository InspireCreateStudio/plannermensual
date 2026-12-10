'use strict';
// =====================================================================
//  Mudanza del planner personal de Marta
//  · Dirección antigua: inspirecreatestudio.github.io/plannermensual/
//  · Dirección nueva:   appstoinspireandcreate.pages.dev/personal/ (junto a las demás apps)
//  Cada web solo puede leer sus propios datos, así que la antigua se los pasa a la
//  nueva con postMessage, entre dos ventanas abiertas a la vez:
//   1. La nueva abre la antigua (o al revés) y le pide los datos («ics-mudanza-pide»).
//   2. La antigua contesta con una copia completa («ics-mudanza», igual que una copia de seguridad).
//   3. La nueva la guarda y avisa («ics-mudanza-ok»); la antigua recuerda que ya se mudó.
//  Solo se habla con la otra dirección exacta: nunca con otra web.
//  Este mismo archivo está en los dos sitios (repo planner/personal y repo plannermensual).
// =====================================================================
(function () {
  const local = /^(localhost|127\.)/.test(location.hostname);
  const VIEJA = local ? 'http://localhost:8766' : 'https://inspirecreatestudio.github.io';
  const NUEVA = local ? 'http://localhost:8765' : 'https://appstoinspireandcreate.pages.dev';
  const URL_VIEJA = VIEJA + '/plannermensual/';
  const URL_NUEVA = NUEVA + '/personal/';
  const soyNueva = location.origin === NUEVA && /\/personal\//.test(location.pathname);
  const soyVieja = location.origin === VIEJA && /\/plannermensual\//.test(location.pathname);
  const listo = () => typeof D !== 'undefined' && D && D.ajustes;
  const esperarDatos = () => new Promise(res => { const t = setInterval(() => { if (listo()) { clearInterval(t); res(); } }, 150); });
  const cuenta = (d) => ({ tareas: (d.tareas || []).length, eventos: (d.eventos || []).length, objetivos: (d.objetivos || []).length, gastos: (d.gastosCasa || []).length });
  const resumen = (d) => { const c = cuenta(d); return `${c.tareas} tareas, ${c.eventos} eventos, ${c.objetivos} objetivos y ${c.gastos} gastos de casa`; };

  // ---------------------------------------------------------------- NUEVA
  if (soyNueva) {
    let recibido = false, pidiendo = null;
    // Pide los datos a la ventana del planner antiguo hasta que conteste (máx. 40 s)
    function pedirA(win) {
      if (!win) return;
      recibido = false; clearInterval(pidiendo);
      let n = 0;
      pidiendo = setInterval(() => {
        if (recibido) { clearInterval(pidiendo); return; }
        if (n++ > 80 || win.closed) {
          clearInterval(pidiendo);
          if (!recibido) aviso('No he podido hablar con tu planner antiguo. Prueba otra vez o usa «Cargar una copia».');
          return;
        }
        try { win.postMessage({ tipo: 'ics-mudanza-pide' }, VIEJA); } catch (e) { /* aún cargando */ }
      }, 500);
    }
    window.traerDelAntiguo = () => {
      const w = window.open(URL_VIEJA + '?mudanza=1', 'ics-mudanza-vieja');
      if (!w) { aviso('El navegador ha bloqueado la ventana: permite las ventanas emergentes y vuelve a pulsar'); return; }
      aviso('Abriendo tu planner antiguo para traer tus datos…');
      pedirA(w);
    };
    window.addEventListener('message', async (e) => {
      if (e.origin !== VIEJA || !e.data || e.data.tipo !== 'ics-mudanza' || recibido) return;
      const j = e.data.copia;
      if (!j || j.app !== 'planner' || !j.datos) return;
      recibido = true; clearInterval(pidiendo);
      await esperarDatos();
      const c = cuenta(D);
      if (c.tareas || c.eventos || c.objetivos || c.gastos) {
        if (!(await preguntar('¿Sustituir lo que hay aquí?', `Aquí ya hay ${resumen(D)}. Si sigues, se cambia todo por lo de tu planner antiguo (${resumen(j.datos)}). Antes te descargo una copia de lo de aquí.`, 'Sustituir'))) { recibido = false; return; }
        if (typeof hacerCopia === 'function') await hacerCopia('antes de la mudanza');
      }
      document.querySelectorAll('.velo [data-cerrar]').forEach(b => b.click());
      D = completar(j.datos);
      if (typeof aplicarCategorias === 'function') aplicarCategorias();
      await guardarYa(); cambio();
      try { e.source.postMessage({ tipo: 'ics-mudanza-ok', fecha: new Date().toISOString() }, VIEJA); } catch (x) { /* la otra ventana ya se cerró */ }
      try { localStorage.setItem('planner:mudanza', new Date().toISOString()); } catch (x) { /* sin almacenamiento */ }
      irA('inicio');
      modal(`<h3>🎉 Tu planner ya está aquí</h3>
        <p>He traído ${resumen(D)}, con tus categorías, calendarios y ajustes.</p>
        <p class="suave">Desde ahora apunta las cosas aquí. Si usabas Google Drive o Google Calendar, conéctalos otra vez en Ajustes (es otra dirección y Google lo pide una vez). En el móvil, haz la mudanza también desde el móvil o conecta Google Drive.</p>
        <div class="pie"><button class="btn prim" data-cerrar>¡Genial!</button></div>`);
    });
    // Si la ventana la abrió el planner antiguo («Mudarme»), se le piden los datos a él
    if (/[?&]desde=vieja\b/.test(location.search) && window.opener) esperarDatos().then(() => pedirA(window.opener));
    // Ajustes: tarjeta para repetir la mudanza (por ejemplo, en otro aparato)
    const conAjustes = () => {
      if (typeof VISTAS === 'undefined' || !VISTAS.ajustes || VISTAS.ajustes._mudanza) return;
      const orig = VISTAS.ajustes;
      VISTAS.ajustes = function (cont) {
        const r = orig.apply(this, arguments);
        const t = cont.querySelector('.tarjeta');
        if (t && !cont.querySelector('#aj-mudanza')) {
          t.insertAdjacentHTML('beforebegin', `<section class="tarjeta" id="aj-mudanza"><h3>🚚 Traer tus datos del planner antiguo</h3>
            <p class="suave">Copia aquí todo lo de tu planner de la dirección antigua (github.io) en este navegador. Hazlo una vez en cada aparato que uses, o conecta Google Drive.</p>
            <div class="fila-btns"><button class="btn" id="aj-mud-b">Traer mis datos</button></div></section>`);
          cont.querySelector('#aj-mud-b').onclick = () => window.traerDelAntiguo();
        }
        return r;
      };
      VISTAS.ajustes._mudanza = true;
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conAjustes); else conAjustes();
  }

  // ---------------------------------------------------------------- VIEJA
  if (soyVieja) {
    window.addEventListener('message', (e) => {
      if (e.origin !== NUEVA || !e.data) return;
      if (e.data.tipo === 'ics-mudanza-pide') {
        if (!listo()) return; // aún cargando: la nueva vuelve a pedir
        e.source.postMessage({ tipo: 'ics-mudanza', copia: { app: 'planner', tipo: 'copia', version: 1, fecha: new Date().toISOString(), datos: JSON.parse(JSON.stringify(D)) } }, NUEVA);
      } else if (e.data.tipo === 'ics-mudanza-ok') {
        try { localStorage.setItem('planner:mudado', e.data.fecha || new Date().toISOString()); } catch (x) { /* sin almacenamiento */ }
        modal(`<h3>✅ Mudanza hecha</h3><p>Tus datos ya están en tu planner nuevo, junto a tus otras apps.</p>
          <p class="suave">Esta ventana ya no hace falta: puedes cerrarla. A partir de ahora usa la dirección nueva.</p>
          <div class="pie"><a class="btn prim" href="${URL_NUEVA}">Ir a mi planner nuevo</a></div>`);
      }
    });
    // Aviso arriba del Inicio
    const mudado = () => { try { return localStorage.getItem('planner:mudado'); } catch (e) { return null; } };
    const conInicio = () => {
      if (typeof VISTAS === 'undefined' || !VISTAS.inicio || VISTAS.inicio._mudanza) return;
      const orig = VISTAS.inicio;
      VISTAS.inicio = function (cont) {
        const r = orig.apply(this, arguments);
        const m = mudado();
        const html = m
          ? `<section class="tarjeta mudanza-aviso" style="border-color:#c2456a"><b>📦 Este es tu planner antiguo.</b> Te mudaste el ${new Date(m).toLocaleDateString('es-ES')}: lo que apuntes aquí ya no pasa al nuevo.
              <div class="fila-btns" style="margin-top:8px"><a class="btn prim" href="${URL_NUEVA}">Abrir mi planner nuevo</a></div></section>`
          : `<section class="tarjeta mudanza-aviso" style="border-color:#c2456a"><b>🚚 Tu planner se muda</b> junto a tus otras apps (Kit, Novelia, Centro, Mis Lecturas): así verá sus fechas y tendrá las novedades.
              <div class="fila-btns" style="margin-top:8px"><button class="btn prim" id="mud-ir">Mudarme ahora</button></div>
              <p class="suave" style="margin:6px 0 0;font-size:13px">Se abre la dirección nueva y se lleva una copia de todo. Esta se queda como estaba.</p></section>`;
        const pag = cont.querySelector('.pagina') || cont;
        const cab = pag.querySelector('header');
        if (cab) cab.insertAdjacentHTML('afterend', html); else pag.insertAdjacentHTML('afterbegin', html);
        const b = cont.querySelector('#mud-ir');
        if (b) b.onclick = () => { const w = window.open(URL_NUEVA + '?desde=vieja', 'ics-mudanza-nueva'); if (!w) aviso('El navegador ha bloqueado la ventana: permite las ventanas emergentes y vuelve a pulsar'); };
        return r;
      };
      VISTAS.inicio._mudanza = true;
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', conInicio); else conInicio();
  }
})();
