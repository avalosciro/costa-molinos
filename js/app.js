/* =====================================================================
   COSTA MOLINOS — lógica de la página
   Los datos están en js/datos.js (no hace falta tocar este archivo
   para agregar o cambiar negocios).
   ===================================================================== */
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const reducir = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const comoScroll = reducir ? 'auto' : 'smooth';
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';

  const estado = {
    origen: null,   // { nombre, lat, lng, tipo: 'qr' | 'gps' }
    ruta: null,     // recorrido elegido
    mapaCat: 'todo',
  };
  let rutaConHistorial = false;
  let mapaAbierto = false;
  let mapaConHistorial = false;
  let ignorarPop = false;

  /* =================================================================
     UTILIDADES
     ================================================================= */
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
  const conCursiva = (t) => esc(t).replace(/\*(.+?)\*/g, '<em>$1</em>');
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

  /* Ícono de línea (los dibujos están en index.html, <symbol id="i-...">) */
  const ic = (nombre, clase = '') =>
    `<svg class="ico ${clase}" aria-hidden="true" focusable="false"><use href="#i-${esc(nombre)}"/></svg>`;

  const categoria = (id) => CATEGORIAS.find((c) => c.id === id);
  const negocio = (id) => NEGOCIOS.find((n) => n.id === id);

  function distancia(a, b) { // en metros
    const R = 6371000, rad = Math.PI / 180;
    const dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    const h = Math.sin(dLat / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function textoDistancia(m) {
    if (m < 2000) return `${Math.max(1, Math.round(m / 75))} min a pie`;
    return `a ${(m / 1000).toFixed(1).replace('.', ',')} km`;
  }

  const aMinutos = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

  /* true = abierto, false = cerrado, null = sin horario cargado */
  function estaAbierto(n, ahora = new Date()) {
    if (!n.horarios || !n.horarios.length) return null;
    const hoy = ahora.getDay();
    const ayer = (hoy + 6) % 7;
    const min = ahora.getHours() * 60 + ahora.getMinutes();
    return n.horarios.some((r) => {
      const d = aMinutos(r.desde), h = aMinutos(r.hasta);
      if (h > d) return r.dias.includes(hoy) && min >= d && min < h;
      return (r.dias.includes(hoy) && min >= d) || (r.dias.includes(ayer) && min < h);
    });
  }

  function estadoHorario(n) {
    const ab = estaAbierto(n);
    if (ab === null) return { clase: 'consultar', texto: 'Consultá el horario' };
    return ab ? { clase: 'abierto', texto: 'Abierto ahora' } : { clase: 'cerrado', texto: 'Cerrado ahora' };
  }

  const urlComoLlegar = (n) => n.mapsUrl ||
    `https://www.google.com/maps/dir/?api=1&destination=${n.lat},${n.lng}`;
  const urlWhatsapp = (numero, texto) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  const urlPagina = () => location.href.split(/[?#]/)[0];

  /* Botón para contactar: WhatsApp si el negocio lo tiene, si no "Llamar" */
  function botonContacto(n, largo) {
    if (n.whatsapp) {
      return `<a class="btn btn-wa" href="${urlWhatsapp(n.whatsapp, CONFIG.mensajeWhatsapp)}" target="_blank" rel="noopener">${ic('chat')}${largo ? 'Escribir por WhatsApp' : 'WhatsApp'}</a>`;
    }
    if (n.telefono) {
      return `<a class="btn btn-wa" href="tel:${esc(n.telefono)}">${ic('telefono')}Llamar</a>`;
    }
    return '';
  }

  let avisoTimer;
  function aviso(texto) {
    const el = $('#aviso');
    el.textContent = texto;
    el.classList.add('visible');
    clearTimeout(avisoTimer);
    avisoTimer = setTimeout(() => el.classList.remove('visible'), 3500);
  }

  /* =================================================================
     ANIMACIONES DE APARICIÓN
     ================================================================= */
  /* Envuelve cada palabra para que suba desde abajo, una por una */
  function partirPalabras(el) {
    let i = 0;
    const caminante = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodos = [];
    while (caminante.nextNode()) nodos.push(caminante.currentNode);
    nodos.forEach((nodo) => {
      const frag = document.createDocumentFragment();
      nodo.textContent.split(/(\s+)/).forEach((parte) => {
        if (!parte) return;
        if (/^\s+$/.test(parte)) { frag.appendChild(document.createTextNode(' ')); return; }
        const afuera = document.createElement('span');
        afuera.className = 'palabra';
        const adentro = document.createElement('span');
        adentro.textContent = parte;
        adentro.style.setProperty('--i', i++);
        afuera.appendChild(adentro);
        frag.appendChild(afuera);
      });
      nodo.replaceWith(frag);
    });
  }

  const observador = ('IntersectionObserver' in window && !reducir)
    ? new IntersectionObserver((entradas) => {
      entradas.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add('visible');
        observador.unobserve(e.target);
      });
    }, { rootMargin: '0px 0px -10% 0px', threshold: 0.12 })
    : null;

  function observar(elementos) {
    elementos.forEach((el) => {
      if (observador) observador.observe(el);
      else el.classList.add('visible');
    });
  }

  /* Carruseles: desvanece el borde de cada lado solo si hay más para ver */
  function sombrear(el) {
    const actualizar = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.style.setProperty('--fade-izq', el.scrollLeft > 4 ? '48px' : '0px');
      el.style.setProperty('--fade-der', el.scrollLeft < max - 4 ? '48px' : '0px');
    };
    el.addEventListener('scroll', actualizar, { passive: true });
    window.addEventListener('resize', actualizar);
    actualizar();
    return actualizar;
  }

  /* =================================================================
     OPCIONES · PLANES · EVENTOS · BARRA
     ================================================================= */
  const contar = (catId) => (catId === 'todo'
    ? NEGOCIOS.length
    : NEGOCIOS.filter((n) => n.categoria === catId).length);

  function opcionHTML({ atributo, icono, color, nombre, detalle, clase = '' }, i) {
    return `
      <div class="revelar" style="--i:${i}">
        <button class="opcion ${clase}" type="button" ${atributo} aria-pressed="false" style="--c:${color}">
          <span class="tile">${ic(icono)}</span>
          <span class="opcion-texto">
            <span class="opcion-nombre">${esc(nombre)}</span>
            <span class="opcion-detalle">${esc(detalle)}</span>
          </span>
          ${ic('flecha', 'opcion-flecha')}
        </button>
      </div>`;
  }

  function renderOpciones() {
    const cats = CATEGORIAS.filter((c) => c.id !== 'todo');
    const filas = cats.map((c, i) => opcionHTML({
      atributo: `data-ruta="cat:${c.id}"`, icono: c.icono, color: c.color, nombre: c.nombre,
      detalle: `${plural(contar(c.id), 'lugar', 'lugares')} · ${c.ejemplos}`,
    }, i));
    const todo = categoria('todo');
    filas.push(opcionHTML({
      atributo: 'data-ruta="cat:todo"', icono: todo.icono, color: todo.color,
      nombre: 'Quiero ver todo', detalle: `Los ${NEGOCIOS.length} lugares, uno detrás del otro`,
    }, cats.length));
    filas.push(opcionHTML({
      atributo: 'data-mapa="todo"', icono: 'mapa', color: '#B07A52', clase: 'opcion-mapa',
      nombre: 'Ver mapa', detalle: 'Todos los lugares en el mapa del pueblo',
    }, cats.length + 1));
    $('#listaOpciones').innerHTML = filas.join('');
    observar($$('#listaOpciones .revelar'));
  }

  function renderPlanes() {
    $('#planes').innerHTML = RECORRIDOS.map((r) => `
      <button class="plan" type="button" data-ruta="plan:${esc(r.id)}" aria-pressed="false" style="--c:#C08A5C">
        <span class="tile">${ic(r.icono)}</span>
        <span class="plan-nombre">${esc(r.nombre)}</span>
        <span class="plan-desc">${esc(r.descripcion)}</span>
        <span class="plan-dur">${esc(r.duracion)} · ${plural(r.paradas.length, 'parada', 'paradas')}</span>
      </button>`).join('');
  }

  function renderEventos() {
    if (!EVENTOS.length) { $('#seccionEventos').remove(); return; } // sin eventos cargados, no se muestra
    $('#eventos').innerHTML = EVENTOS.map((e, i) => `
      <li class="evento revelar" style="--i:${i}">
        <span class="evento-cuando">${esc(e.cuando)}<small>${esc(e.hora)}</small></span>
        <div>
          <h3>${esc(e.titulo)}</h3>
          <p>${ic('pin')}${esc(e.lugar)}</p>
        </div>
      </li>`).join('');
    observar($$('#eventos .revelar'));
  }

  function renderBarra() {
    $('#barra').innerHTML = CATEGORIAS.filter((c) => c.id !== 'todo').map((c) => `
      <button type="button" data-ruta="cat:${c.id}" aria-pressed="false">
        ${ic(c.icono)}<span>${esc(c.corto)}</span>
      </button>`).join('') + `
      <button type="button" data-mapa="todo">${ic('mapa')}<span>Mapa</span></button>`;
  }

  function marcarElegida() {
    const clave = estado.ruta ? estado.ruta.clave : null;
    $$('[data-ruta]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.ruta === clave)));
  }

  /* =================================================================
     RECORRIDO
     ================================================================= */
  function ordenar(lista) {
    if (estado.origen) return lista.sort((a, b) => distancia(estado.origen, a) - distancia(estado.origen, b));
    return lista.sort((a, b) => b.lat - a.lat); // de norte a sur, siguiendo la costa
  }

  function resolverRuta(clave) {
    const [tipo, id] = String(clave).split(':');
    const guia = CONFIG.marcador === 'punto' ? 'seguí el punto rosa' : 'seguí al barquito';
    if (tipo === 'cat') {
      const c = categoria(id);
      if (!c) return null;
      const lista = ordenar(id === 'todo' ? NEGOCIOS.slice() : NEGOCIOS.filter((n) => n.categoria === id));
      const bajada = estado.origen
        ? `${plural(lista.length, 'parada', 'paradas')}, de la más cercana a la más lejana.`
        : `${plural(lista.length, 'parada', 'paradas')} · bajá despacio y ${guia}.`;
      return { clave, tipo, id, lista, titulo: c.titulo, bajada, mapa: id };
    }
    if (tipo === 'plan') {
      const r = RECORRIDOS.find((p) => p.id === id);
      if (!r) return null;
      return {
        clave, tipo, id,
        lista: r.paradas.map(negocio).filter(Boolean),
        titulo: `*${r.nombre}*`,
        bajada: `${r.descripcion} · ${r.duracion}`,
        mapa: 'todo',
      };
    }
    return null;
  }

  /* Fotos de un lugar: lista de { src, txt }. Acepta `fotos` (texto o {src, txt}) o una sola `foto`. */
  function fotosDe(n) {
    const lista = (n.fotos || []).map(f => typeof f === 'string' ? { src: f, txt: '' } : f);
    return lista.length ? lista : (n.foto ? [{ src: n.foto, txt: '' }] : []);
  }

  function carruselHTML(n) {
    const fotos = fotosDe(n);
    if (!fotos.length) return '';
    return `
      <div class="parada-fotos${fotos.length === 1 ? ' una' : ''}" aria-label="Fotos de ${esc(n.nombre)}">
        ${fotos.map((f, k) => `
          <button class="parada-foto" type="button" data-ver="${esc(f.src)}" data-txt="${esc(f.txt || n.nombre)}" aria-label="Ver foto ${k + 1}${f.txt ? ': ' + esc(f.txt) : ''}">
            <img src="${esc(f.src)}" alt="${esc(f.txt ? f.txt + ' · ' + n.nombre : 'Foto de ' + n.nombre)}" loading="lazy" decoding="async">
            ${f.txt ? `<span>${esc(f.txt)}</span>` : ''}
          </button>`).join('')}
      </div>`;
  }

  /* Visor: al tocar una foto del carrusel se ve en grande; tocando de nuevo se cierra */
  function verFoto(src, txt) {
    let v = $('#visor');
    if (!v) {
      v = document.createElement('div');
      v.id = 'visor'; v.className = 'visor';
      v.setAttribute('role', 'dialog'); v.setAttribute('aria-modal', 'true');
      v.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure><button class="visor-cerrar" type="button" aria-label="Cerrar">×</button>';
      v.addEventListener('click', cerrarFoto);
      document.body.appendChild(v);
    }
    v.querySelector('img').src = src;
    v.querySelector('img').alt = txt;
    v.querySelector('figcaption').textContent = txt;
    v.classList.add('abierto');
    v.querySelector('.visor-cerrar').focus({ preventScroll: true });
  }
  function cerrarFoto() { const v = $('#visor'); if (v) v.classList.remove('abierto'); }

  function paradaHTML(n, i) {
    const c = categoria(n.categoria);
    const h = estadoHorario(n);
    const dist = estado.origen ? ` <span>· ${textoDistancia(distancia(estado.origen, n))}</span>` : '';
    return `
      <article class="parada" data-id="${esc(n.id)}" style="--c:${c.color}">
        <p class="parada-num">Parada ${i + 1}${dist}</p>
        <div class="parada-card">
          ${carruselHTML(n)}
          <div class="parada-top">
            <div class="tile tile-grande">${ic(c.icono)}</div>
            <div>
              <h3>${esc(n.nombre)}</h3>
              <span class="estado ${h.clase}">${h.texto}</span>
            </div>
          </div>
          <p class="parada-desc">${esc(n.descripcion)}</p>
          ${n.aviso ? `<p class="parada-aviso">${esc(n.aviso)}</p>` : ''}
          ${n.historia ? `<p class="parada-historia">${esc(n.historia)}</p>` : ''}
          <p class="parada-horario">${ic('reloj')}${esc(n.horarioTexto)}</p>
          ${n.valoracion ? `<p class="parada-horario parada-valoracion">${ic('estrella')}${esc(n.valoracion)}</p>` : ''}
          ${n.web ? `<p class="parada-horario"><a class="parada-web" href="${esc(n.web)}" target="_blank" rel="noopener">${ic('web')}${esc(n.web.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))}</a></p>` : ''}
          <div class="parada-botones">
            ${botonContacto(n, true)}
            <div class="fila">
              <a class="btn btn-borde" href="${esc(urlComoLlegar(n))}" target="_blank" rel="noopener">${ic('navegar')}Cómo llegar</a>
              <button class="btn btn-borde" type="button" data-compartir="${esc(n.id)}">${ic('compartir')}Compartir</button>
            </div>
          </div>
        </div>
      </article>`;
  }

  function renderRecorrido() {
    const r = estado.ruta;
    $('#recorrido').hidden = false;

    const titulo = $('#recorridoTitulo');
    titulo.classList.remove('visible');
    titulo.innerHTML = conCursiva(r.titulo);
    partirPalabras(titulo);
    $('#recorridoBajada').textContent = r.bajada;
    $('#finMapa').dataset.mapa = r.mapa;

    const inicio = estado.origen
      ? `${ic('pin')}${estado.origen.tipo === 'gps' ? 'Estás acá' : `Estás en ${esc(estado.origen.nombre)}`}`
      : `${ic('bandera')}Inicio del recorrido`;
    $('#costaParadas').innerHTML =
      `<div class="costa-extremo inicio" data-extremo><span>${inicio}</span></div>` +
      (r.lista.length
        ? r.lista.map(paradaHTML).join('')
        : '<p class="vacio">Todavía no hay lugares acá. ¿Conocés alguno? ¡Avisanos!</p>') +
      `<div class="costa-extremo fin" data-extremo><span>${ic('ancla')}Fin del recorrido</span></div>`;

    observar([titulo, ...$$('#costaParadas .parada')]);
    construirCosta();
  }

  function elegirRuta(clave, { historial = true, desplazar = true, enfocar = null } = {}) {
    const ruta = resolverRuta(clave);
    if (!ruta) return;
    estado.ruta = ruta;
    renderRecorrido();
    marcarElegida();

    if (historial) {
      // Así el botón "atrás" del celular vuelve a las opciones
      if (history.state && history.state.ruta) {
        history.replaceState({ ruta: clave }, '');
      } else {
        history.pushState({ ruta: clave }, '');
        rutaConHistorial = true;
      }
    }

    if (desplazar) {
      requestAnimationFrame(() => {
        const destino = enfocar
          ? document.querySelector(`.parada[data-id="${CSS.escape(enfocar)}"]`)
          : $('#recorrido');
        if (destino) destino.scrollIntoView({ behavior: comoScroll, block: enfocar ? 'center' : 'start' });
      });
    }
  }

  function volverAOpciones() {
    if (rutaConHistorial && history.state && history.state.ruta) {
      history.back(); // el evento popstate hace el desplazamiento
    } else {
      $('#opciones').scrollIntoView({ behavior: comoScroll });
    }
  }

  /* =================================================================
     LA COSTA: agua, orilla, muelles y el barquito (o el punto rosa)
     ================================================================= */
  const SVG = 'http://www.w3.org/2000/svg';
  let geo = null;

  function nodo(tag, attrs, padre) {
    const e = document.createElementNS(SVG, tag);
    Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    if (padre) padre.appendChild(e);
    return e;
  }

  /* Curva suave que pasa por todos los puntos (siempre hacia abajo) */
  function curva(pts) {
    const f = (n) => n.toFixed(1);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const m = (y1 - y0) / 2;
      d += ` C${f(x0)} ${f(y0 + m)} ${f(x1)} ${f(y1 - m)} ${f(x1)} ${f(y1)}`;
    }
    return d;
  }

  /* "Azar" fijo: la costa sale igual cada vez */
  const azar = (i) => { const x = Math.sin(i * 12.9898 + 4.1) * 43758.5453; return x - Math.floor(x); };

  function degradeVertical(defs, id, tono, alto) { // el color sale de la paleta (css: .tono-*)
    const g = nodo('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: alto, gradientUnits: 'userSpaceOnUse' }, defs);
    [[0, 0], [Math.min(.12, 120 / alto), 1], [Math.max(.88, 1 - 120 / alto), 1], [1, 0]].forEach(([o, op]) =>
      nodo('stop', { offset: o, class: tono, 'stop-opacity': op }, g));
  }

  /* Velero visto de costado. Dibujado mirando a la izquierda; se da vuelta según hacia dónde navega. */
  function crearBarco(padre) {
    const g = nodo('g', { class: 'barco' }, padre);
    nodo('ellipse', { class: 'barco-brillo', cx: 0, cy: 4, rx: 26, ry: 10 }, g);
    nodo('path', { class: 'barco-ondas', d: 'M-21 10 q3.5 -3 7 0 t7 0 t7 0 t7 0 t7 0 t7 0' }, g);
    const cuerpo = nodo('g', { class: 'barco-cuerpo' }, g);
    nodo('path', { class: 'barco-vela', d: 'M1.5 -25 L1.5 -3.5 L14 -3.5 Z' }, cuerpo);
    nodo('path', { class: 'barco-foque', d: 'M-1.5 -21 L-1.5 -3.5 L-11.5 -3.5 Z' }, cuerpo);
    nodo('path', { class: 'barco-mastil', d: 'M0 -27 V-1' }, cuerpo);
    nodo('path', { class: 'barco-bandera', d: 'M0 -27 L6.5 -25 L0 -23 Z' }, cuerpo);
    nodo('path', { class: 'barco-casco', d: 'M-16 -1.5 H16 L10.5 7 H-10.5 Z' }, cuerpo);
    return g;
  }

  function crearPunto(padre) {
    const g = nodo('g', { class: 'punto' }, padre);
    nodo('circle', { class: 'punto-halo', r: 16 }, g);
    nodo('circle', { class: 'punto-nucleo', r: 7 }, g);
    nodo('circle', { class: 'punto-centro', r: 2.5 }, g);
    return g;
  }

  function construirCosta() {
    const costa = $('#costa');
    const svg = $('#costaSvg');
    if ($('#recorrido').hidden) return;
    const W = costa.clientWidth, H = costa.clientHeight;
    if (!W || !H) return;

    const modo = CONFIG.marcador === 'punto' ? 'punto' : 'barco';
    const izq = parseFloat(getComputedStyle(costa).paddingLeft);
    const xOrilla = izq - 30;                  // la orilla, con aire antes de las tarjetas
    const xLago = Math.max(23, xOrilla * 0.3); // mar adentro
    const atraque = 30;                        // distancia del barco a la orilla en cada muelle

    const extremos = $$('#costaParadas [data-extremo]');
    const paradas = $$('#costaParadas .parada');
    const centroY = (el) => el.offsetTop + el.offsetHeight / 2;
    const yIni = centroY(extremos[0].firstElementChild);
    const yFin = centroY(extremos[1].firstElementChild);
    const yParadas = paradas.map((p) => centroY(p.querySelector('.parada-num')));

    // Un muelle al inicio, uno en cada parada y uno al final
    const yMuelles = [yIni, ...yParadas, yFin];
    const xMuelles = yMuelles.map((_, i) => xOrilla + (azar(i + 1) - .5) * 6);

    // Camino del barco: atraca en cada muelle y sale al lago entre medio
    const pts = [];
    yMuelles.forEach((y, i) => {
      if (i > 0) pts.push([xLago + (azar(i * 3) - .5) * 10, (yMuelles[i - 1] + y) / 2]);
      pts.push([xMuelles[i] - atraque, y]);
    });

    // Orilla irregular
    const orilla = [[xOrilla, 0]];
    yMuelles.forEach((y, i) => {
      const yAnt = orilla[orilla.length - 1][1];
      const tramos = Math.floor((y - yAnt) / 110);
      for (let t = 1; t <= tramos; t++) {
        orilla.push([xOrilla + (azar(i * 13 + t) - .5) * 12, yAnt + ((y - yAnt) * t) / (tramos + 1)]);
      }
      orilla.push([xMuelles[i], y]);
    });
    orilla.push([xOrilla, H]);

    // ---------- Dibujar ----------
    svg.replaceChildren();
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', `costa-svg modo-${modo}`);
    const defs = nodo('defs', {}, svg);
    degradeVertical(defs, 'costaAgua', 'tono-agua', H);
    degradeVertical(defs, 'costaArena', 'tono-arena', H);

    nodo('path', { class: 'agua', d: `${curva(orilla)} L0 ${H} L0 0 Z` }, svg);
    nodo('path', { class: 'orilla', d: curva(orilla) }, svg);

    // Olitas
    const olas = nodo('g', {}, svg);
    for (let y = 60, k = 0; y < H - 60; y += 46 + azar(k + 3) * 50, k++) {
      const x = 6 + azar(k + 11) * Math.max(0, xOrilla - 30);
      const ola = nodo('path', { class: 'ola', d: `M${x.toFixed(1)} ${y.toFixed(1)} q3 -3 6 0 t6 0` }, olas);
      ola.style.animationDelay = `${(azar(k + 5) * 3).toFixed(2)}s`;
    }

    // Muelles (tablones que salen de la orilla) y farolitos
    const muelles = nodo('g', { class: 'muelles' }, svg);
    const faroles = yMuelles.map((y, i) => {
      const x = xMuelles[i];
      nodo('rect', { class: 'muelle', x: (x - 15).toFixed(1), y: (y - 2.5).toFixed(1), width: 17, height: 5, rx: 1.2 }, muelles);
      nodo('path', { class: 'muelle-poste', d: `M${(x - 13).toFixed(1)} ${(y + 2.5).toFixed(1)} v4 M${(x - 4).toFixed(1)} ${(y + 2.5).toFixed(1)} v4` }, muelles);
      return nodo('circle', { class: 'farol', cx: (x + 7).toFixed(1), cy: y.toFixed(1), r: 4 }, svg);
    });

    // Camino: punteado lo que falta, iluminado lo recorrido (la estela)
    const d = curva(pts);
    nodo('path', { class: 'sendero-fondo', d }, svg);
    const brillo = nodo('path', { class: 'sendero-brillo', d }, svg);
    const linea = nodo('path', { class: 'sendero', d }, svg);
    const largo = linea.getTotalLength();
    [brillo, linea].forEach((p) => {
      p.style.strokeDasharray = `${largo} ${largo}`;
      p.style.strokeDashoffset = largo;
    });

    const marcador = modo === 'barco' ? crearBarco(svg) : crearPunto(svg);

    // Tabla de posiciones para mover el marcador rápido al scrollear
    const N = Math.max(120, Math.ceil(largo / 4));
    const tabla = new Float32Array((N + 1) * 3);
    for (let i = 0; i <= N; i++) {
      const L = (largo * i) / N;
      const p = linea.getPointAtLength(L);
      tabla[i * 3] = L; tabla[i * 3 + 1] = p.x; tabla[i * 3 + 2] = p.y;
    }

    faroles[0].classList.add('alcanzado');
    extremos[0].classList.add('alcanzada');
    geo = {
      modo, largo, tabla, N, yIni, yFin, yParadas, paradas, extremos,
      faroles, linea, brillo, marcador, mira: -1, ultimo: -1,
    };
    actualizarCosta();
  }

  function actualizarCosta() {
    if (!geo || $('#recorrido').hidden) return;
    const arriba = $('#costa').getBoundingClientRect().top;
    let y = window.innerHeight * 0.55 - arriba;
    y = Math.min(Math.max(y, geo.yIni), geo.yFin);

    // Buscar en la tabla el punto del camino a esa altura
    let lo = 0, hi = geo.N;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (geo.tabla[mid * 3 + 2] < y) lo = mid + 1; else hi = mid;
    }
    const L = geo.tabla[lo * 3];
    const x = geo.tabla[lo * 3 + 1], yy = geo.tabla[lo * 3 + 2];
    geo.linea.style.strokeDashoffset = geo.largo - L;
    geo.brillo.style.strokeDashoffset = geo.largo - L;

    // El barco mira hacia donde navega
    let giro = '';
    if (geo.modo === 'barco') {
      const a = Math.max(0, lo - 4), b = Math.min(geo.N, lo + 4);
      const dx = geo.tabla[b * 3 + 1] - geo.tabla[a * 3 + 1];
      const dy = geo.tabla[b * 3 + 2] - geo.tabla[a * 3 + 2];
      if (Math.abs(dx) > Math.abs(dy) * 0.2) geo.mira = dx > 0 ? 1 : -1;
      if (geo.mira > 0) giro = ' scale(-1 1)';
    }
    geo.marcador.setAttribute('transform', `translate(${x.toFixed(1)} ${yy.toFixed(1)})${giro}`);

    // Paradas alcanzadas
    const cuantas = geo.yParadas.filter((py) => py <= y + 1).length;
    const llego = y >= geo.yFin - 1;
    const clave = cuantas + (llego ? 1000 : 0);
    if (clave !== geo.ultimo) {
      geo.paradas.forEach((p, i) => {
        p.classList.toggle('alcanzada', i < cuantas);
        geo.faroles[i + 1].classList.toggle('alcanzado', i < cuantas);
      });
      geo.extremos[1].classList.toggle('alcanzada', llego);
      geo.faroles[geo.faroles.length - 1].classList.toggle('alcanzado', llego);
      geo.ultimo = clave;
    }
  }

  // Si cambia el alto de las tarjetas (fuentes, fotos, giro del celular), se redibuja
  let redibujo = false;
  const pedirRedibujo = () => {
    if (redibujo) return;
    redibujo = true;
    requestAnimationFrame(() => { redibujo = false; construirCosta(); });
  };
  if ('ResizeObserver' in window) new ResizeObserver(pedirRedibujo).observe($('#costaParadas'));
  if (document.fonts) document.fonts.ready.then(pedirRedibujo);

  /* =================================================================
     SCROLL: intro con profundidad, costa y barra
     ================================================================= */
  const intro = $('#intro');
  const introTexto = $('#introTexto');
  const deslizar = $('.deslizar');
  // Fotos del collage: cada una se mueve a su velocidad (data-vel) para dar profundidad
  const fotos = $$('#intro .foto').map((el) => ({ el, vel: Number(el.dataset.vel) || 0 }));

  function actualizarIntro() {
    if (reducir) return;
    const p = Math.min(1, Math.max(0, window.scrollY / intro.offsetHeight));
    introTexto.style.transform = `translate3d(0, ${(-p * 70).toFixed(1)}px, 0)`;
    introTexto.style.opacity = Math.max(0, 1 - p * 1.6).toFixed(3);
    deslizar.style.opacity = Math.max(0, 1 - p * 5).toFixed(3);
    if (!intro.classList.contains('asentada')) return; // mientras caen, no las movemos
    fotos.forEach(({ el, vel }) => { el.style.translate = `0 ${(p * vel).toFixed(1)}px`; });
  }

  function actualizarBarra() {
    const mostrar = window.scrollY > intro.offsetHeight * 0.75 && !mapaAbierto;
    $('#barra').classList.toggle('visible', mostrar);
  }

  let cuadroPendiente = false;
  function alScroll() {
    if (cuadroPendiente) return;
    cuadroPendiente = true;
    requestAnimationFrame(() => {
      cuadroPendiente = false;
      actualizarIntro();
      actualizarCosta();
      actualizarBarra();
    });
  }
  window.addEventListener('scroll', alScroll, { passive: true });
  window.addEventListener('resize', alScroll);

  /* =================================================================
     MAPA (pantalla completa)
     ================================================================= */
  let mapa = null, capaNegocios = null, marcadorYo = null;

  const iconoPin = (c) => L.divIcon({
    className: 'pin',
    html: `<span class="pin-burbuja" style="--c:${c.color}">${ic(c.icono)}</span>`,
    iconSize: [40, 40],
    iconAnchor: [20, 49],
    popupAnchor: [0, -46],
  });

  function popupHTML(n) {
    const c = categoria(n.categoria);
    const h = estadoHorario(n);
    return `
      <div class="popup" style="--c:${c.color}">
        ${fotosDe(n).length ? `<img class="popup-foto" src="${esc(fotosDe(n)[0].src)}" alt="" loading="lazy">` : ''}
        <span class="popup-cat">${ic(c.icono)}${esc(c.nombre)}</span>
        <strong>${esc(n.nombre)}</strong>
        <span class="estado ${h.clase}">${h.texto}</span>
        <p>${esc(n.descripcion)}</p>
        ${botonContacto(n, false)}
        <a class="btn btn-borde" href="${esc(urlComoLlegar(n))}" target="_blank" rel="noopener">${ic('navegar')}Cómo llegar</a>
      </div>`;
  }

  function iniciarMapa() {
    mapa = L.map('mapa', { zoomControl: true }).setView(CONFIG.centro, CONFIG.zoom);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(mapa);
    capaNegocios = L.layerGroup().addTo(mapa);
  }

  function renderChips() {
    $('#mapaChips').innerHTML = CATEGORIAS.map((c) => `
      <button class="chip" type="button" data-filtro="${c.id}" aria-pressed="${c.id === estado.mapaCat}" style="--c:${c.color}">
        ${ic(c.icono)}${esc(c.nombre)}
      </button>`).join('');
    sombraChips();
  }

  function renderMapa() {
    capaNegocios.clearLayers();
    if (marcadorYo) { mapa.removeLayer(marcadorYo); marcadorYo = null; }

    const lista = estado.mapaCat === 'todo' ? NEGOCIOS : NEGOCIOS.filter((n) => n.categoria === estado.mapaCat);
    lista.forEach((n) => {
      L.marker([n.lat, n.lng], { icon: iconoPin(categoria(n.categoria)), title: n.nombre })
        .bindPopup(popupHTML(n), { minWidth: 220, maxWidth: 260, autoPanPadding: [20, 60] })
        .addTo(capaNegocios);
    });

    if (estado.origen) {
      marcadorYo = L.marker([estado.origen.lat, estado.origen.lng], {
        icon: L.divIcon({ className: 'pin-yo', html: '<span></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
        zIndexOffset: 1000,
        keyboard: false,
      }).bindTooltip('Estás acá', { permanent: true, direction: 'top', offset: [0, -14], className: 'etiqueta-yo' })
        .addTo(mapa);
    }

    const pts = lista.map((n) => [n.lat, n.lng]);
    if (estado.origen) pts.push([estado.origen.lat, estado.origen.lng]);
    if (pts.length > 1) mapa.fitBounds(L.latLngBounds(pts), { padding: [40, 40], maxZoom: 16 });
    else if (pts.length === 1) mapa.setView(pts[0], 16);
  }

  function abrirMapa(catId = 'todo') {
    estado.mapaCat = categoria(catId) ? catId : 'todo';
    $('#mapaPantalla').hidden = false;
    mapaAbierto = true;
    document.body.classList.add('sin-scroll');
    actualizarBarra();
    if (!mapa) iniciarMapa(); else mapa.invalidateSize();
    renderChips();
    renderMapa();
    if (!(history.state && history.state.mapa)) {
      history.pushState({ ...(history.state || {}), mapa: true }, '');
      mapaConHistorial = true;
    }
    $('#mapaVolver').focus();
  }

  function cerrarMapa({ desdeHistorial = false } = {}) {
    if (!mapaAbierto) return;
    mapaAbierto = false;
    $('#mapaPantalla').hidden = true;
    document.body.classList.remove('sin-scroll');
    actualizarBarra();
    if (mapaConHistorial && !desdeHistorial) {
      ignorarPop = true;
      history.back();
    }
    mapaConHistorial = false;
  }

  const sombraChips = sombrear($('#mapaChips'));
  $('#mapaVolver').addEventListener('click', () => cerrarMapa());
  $('#mapaChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-filtro]');
    if (!b) return;
    estado.mapaCat = b.dataset.filtro;
    renderChips();
    renderMapa();
  });

  $('#btnUbicacion').addEventListener('click', (e) => {
    const texto = e.currentTarget.querySelector('span');
    if (!navigator.geolocation) { aviso('Tu celular no permite usar la ubicación.'); return; }
    texto.textContent = 'Buscando…';
    navigator.geolocation.getCurrentPosition((pos) => {
      texto.textContent = 'Dónde estoy';
      estado.origen = { nombre: 'Tu ubicación', tipo: 'gps', lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (distancia(estado.origen, { lat: CONFIG.centro[0], lng: CONFIG.centro[1] }) > 30000) {
        aviso(`Parece que todavía no llegaste a ${CONFIG.pueblo}.`);
      }
      renderMapa();
      if (estado.ruta) { estado.ruta = resolverRuta(estado.ruta.clave); renderRecorrido(); }
    }, () => {
      texto.textContent = 'Dónde estoy';
      aviso('No pudimos saber dónde estás. Revisá que la ubicación esté activada.');
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 });
  });

  /* =================================================================
     COMPARTIR · CLIMA
     ================================================================= */
  async function compartir(n) {
    if (!n) return;
    const url = `${urlPagina()}?lugar=${encodeURIComponent(n.id)}`;
    const texto = `${n.nombre} — ${n.descripcion}`;
    if (navigator.share) {
      try { await navigator.share({ title: n.nombre, text: texto, url }); } catch (e) { /* cancelado */ }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${texto}\n${url}`)}`, '_blank', 'noopener');
  }

  function descripcionClima(codigo, esDeDia) {
    if (codigo === 0) return esDeDia ? ['sol', 'Despejado'] : ['luna', 'Despejado'];
    if (codigo <= 2) return esDeDia ? ['sol-nube', 'Algo nublado'] : ['luna', 'Algo nublado'];
    if (codigo === 3) return ['nube', 'Nublado'];
    if (codigo <= 48) return ['niebla', 'Niebla'];
    if (codigo <= 67 || (codigo >= 80 && codigo <= 82)) return ['lluvia', codigo <= 57 ? 'Llovizna' : 'Lluvia'];
    if (codigo <= 86) return ['nieve', 'Nieve'];
    return ['tormenta', 'Tormenta'];
  }

  async function cargarClima() {
    try {
      const [lat, lng] = CONFIG.centro;
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}` +
        '&current=temperature_2m,weather_code,wind_speed_10m,is_day&timezone=auto');
      if (!r.ok) return;
      const { current: c } = await r.json();
      if (!c) return;
      const [icono, texto] = descripcionClima(c.weather_code, c.is_day === 1);
      const el = $('#clima');
      el.innerHTML = `${ic(icono)}${Math.round(c.temperature_2m)}° · ${texto}`;
      el.title = `Viento: ${Math.round(c.wind_speed_10m)} km/h`;
      el.hidden = false;
    } catch (e) { /* sin conexión: no mostramos nada */ }
  }

  /* =================================================================
     CLICS Y BOTÓN "ATRÁS"
     ================================================================= */
  document.addEventListener('click', (e) => {
    const foto = e.target.closest('[data-ver]');
    if (foto) { verFoto(foto.dataset.ver, foto.dataset.txt); return; }
    const ruta = e.target.closest('[data-ruta]');
    if (ruta) { elegirRuta(ruta.dataset.ruta); return; }
    const map = e.target.closest('[data-mapa]');
    if (map) { abrirMapa(map.dataset.mapa); return; }
    const comp = e.target.closest('[data-compartir]');
    if (comp) { compartir(negocio(comp.dataset.compartir)); return; }
    const volver = e.target.closest('[data-volver]');
    if (volver) { e.preventDefault(); volverAOpciones(); return; }
    const bajar = e.target.closest('.deslizar');
    if (bajar) { e.preventDefault(); $('#opciones').scrollIntoView({ behavior: comoScroll }); }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if ($('#visor.abierto')) { cerrarFoto(); return; }
    if (mapaAbierto) cerrarMapa();
  });

  window.addEventListener('popstate', (e) => {
    const st = e.state || {};
    if (mapaAbierto && !st.mapa) { cerrarMapa({ desdeHistorial: true }); return; }
    if (ignorarPop) { ignorarPop = false; return; }
    if (st.mapa) { abrirMapa(estado.mapaCat); return; }
    if (st.ruta) {
      if (!estado.ruta || estado.ruta.clave !== st.ruta) elegirRuta(st.ruta, { historial: false });
      return;
    }
    rutaConHistorial = false;
    $('#opciones').scrollIntoView({ behavior: comoScroll });
  });

  /* =================================================================
     PALETA SEGÚN LA HORA (el cálculo está en js/paleta.js)
     ================================================================= */
  function cambiarPaleta(nombre) {
    const html = document.documentElement;
    html.classList.add('transicion-paleta'); // los colores pasan suave en vez de saltar
    aplicarPaleta(nombre);
    clearTimeout(cambiarPaleta.t);
    cambiarPaleta.t = setTimeout(() => html.classList.remove('transicion-paleta'), 1500);
  }

  // Si la página queda abierta, cambia sola cuando amanece, al mediodía y cuando anochece
  function revisarPaleta() {
    cambiarPaleta(paletaParaAhora());
  }
  setInterval(revisarPaleta, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) revisarPaleta(); });

  /* =================================================================
     INICIO
     ================================================================= */
  const params = new URLSearchParams(location.search);
  const desde = params.get('desde');
  if (desde && PUNTOS_QR[desde]) {
    estado.origen = { ...PUNTOS_QR[desde], tipo: 'qr' };
    const el = $('#introLugar');
    el.innerHTML = `${ic('pin')}Estás en ${esc(PUNTOS_QR[desde].nombre)}`;
    el.hidden = false;
  }

  $('#btnSumate').href = urlWhatsapp(CONFIG.whatsappAdmin,
    `¡Hola! Quiero sumar mi emprendimiento a ${CONFIG.nombre}, la guía de ${CONFIG.pueblo}.`);

  $$('[data-partir]').forEach(partirPalabras);
  renderOpciones();
  renderPlanes();
  sombrear($('#planes'));
  renderEventos();
  renderBarra();
  observar($$('main [data-partir], main .revelar'));

  // La intro aparece sola al entrar
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$('#intro [data-partir], #intro .revelar').forEach((el) => el.classList.add('visible'));
    intro.classList.add('lista'); // las fotos del collage caen una por una
    setTimeout(() => { intro.classList.add('asentada'); alScroll(); }, 1800);
  }));

  cargarClima();
  alScroll();

  // Link directo a un negocio: ?lugar=la-pintada-resto-bar
  const lugar = negocio(params.get('lugar'));
  if (lugar) {
    elegirRuta(`cat:${lugar.categoria}`, { historial: false, enfocar: lugar.id });
    const tarjeta = document.querySelector(`.parada[data-id="${CSS.escape(lugar.id)}"]`);
    if (tarjeta) tarjeta.classList.add('visible', 'destacada');
  }
})();
