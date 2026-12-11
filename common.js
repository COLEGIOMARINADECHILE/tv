// Utilidades compartidas por las pantallas TV.
(function () {
  const CFG = window.APP_CONFIG;
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  // "2026-10-31" → Date local (sin desfase UTC)
  function parseFecha(s) {
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return null;
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  function hoy() {
    const t = new Date();
    return new Date(t.getFullYear(), t.getMonth(), t.getDate());
  }
  function diasHasta(s) {
    const d = parseFecha(s);
    return d ? Math.round((d - hoy()) / 86400000) : null;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function header(perfil) {
    return `
      <header class="tv-header">
        <div class="brand">
          <img src="insignia.png" alt="Escudo ${esc(CFG.NOMBRE)}">
          <div class="brand-text">
            <div class="name">${esc(CFG.NOMBRE)}</div>
            <div class="city">${esc(CFG.CIUDAD)}</div>
          </div>
        </div>
        <div class="profile-pill">${esc(perfil)}</div>
        <div class="clock"><div class="time" id="clk-time">--:--</div><div class="date" id="clk-date"></div></div>
      </header>`;
  }

  // 🎵 Melodía de "Cumpleaños feliz" (melodía tradicional, de dominio público) tocada como caja musical
  // con el propio navegador: no necesita archivos ni internet. Devuelve una promesa que termina al acabar.
  function melodiaCumple(volumen) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return Promise.resolve();
    const ctx = new AC();
    const N = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, G4: 392, A4: 440, B4: 493.88 };
    const notas = [['G4', .75], ['G4', .25], ['A4', 1], ['G4', 1], ['C5', 1], ['B4', 2],
      ['G4', .75], ['G4', .25], ['A4', 1], ['G4', 1], ['D5', 1], ['C5', 2],
      ['G4', .75], ['G4', .25], ['G5', 1], ['E5', 1], ['C5', 1], ['B4', 1], ['A4', 2],
      ['F5', .75], ['F5', .25], ['E5', 1], ['C5', 1], ['D5', 1], ['C5', 3]];
    const pulso = 0.45;
    const maestro = ctx.createGain();
    maestro.gain.value = volumen == null ? 0.35 : volumen;
    maestro.connect(ctx.destination);
    let t = ctx.currentTime + 0.15;
    notas.forEach(([n, d]) => {
      const dur = d * pulso;
      // dos osciladores (fundamental + octava suave) con caída rápida: suena a caja musical
      [[1, 'triangle', 1], [2, 'sine', 0.25]].forEach(([mult, tipo, nivel]) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = tipo;
        o.frequency.value = N[n] * mult;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(nivel, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(dur, 0.35) + 0.4);
        o.connect(g).connect(maestro);
        o.start(t);
        o.stop(t + Math.max(dur, 0.35) + 0.45);
      });
      t += dur;
    });
    const total = (t - ctx.currentTime + 0.6) * 1000;
    if (ctx.resume) ctx.resume().catch(() => {});
    return new Promise(ok => setTimeout(() => { try { ctx.close(); } catch (e) {} ok(); }, total));
  }

  // 🛡️ Escudos en 3D (el del encabezado y el grande de Familias): se mecen suavemente, con grosor y un brillo
  // que los recorre; cada 24 s dan una vuelta completa y, si hay varias insignias, cambian a la siguiente.
  // Insignias: las dos del colegio + todas las subidas en Admin, menos las que se desmarquen ("insigniasOcultas").
  const INSIGNIAS_BASE = ['insignia.png', 'insignia-color.png'];
  let logos = ['insignia.png'];
  let logoI = 0;
  function insignias(data) {
    const aj = ajustes(data);
    const ocultas = leerJSON(aj.insigniasOcultas, []);
    const lista = INSIGNIAS_BASE.concat((data.insignias || []).map(i => i.url)).filter(u => u && !ocultas.includes(u));
    logos = lista.length ? lista : ['insignia.png'];
    logos.forEach(u => { new Image().src = u; }); // se cargan antes, para que el cambio sea limpio
    if (logoI >= logos.length) logoI = 0;
    montarEscudos();
    cambiarEscudos(logos[logoI]);
  }
  const CAPAS_3D = 0; // (el relieve se hace con luces y sombras, sin copias)
  // convierte cada escudo en una pieza 3D: varias copias detrás (el grosor), la cara y el brillo
  function montarEscudos() {
    document.querySelectorAll('.brand > img, .side-logo > img').forEach(img => {
      const src = img.getAttribute('src');
      const caja = document.createElement('div');
      caja.className = 'escudo3d' + (img.closest('.side-logo') ? ' grande' : '');
      caja.innerHTML = `<div class="e3d-giro">${Array.from({ length: CAPAS_3D }, (_, k) =>
        `<img class="e3d-capa" style="--z:${k + 1}" src="${esc(src)}" alt="">`).join('')}
        <img class="e3d-frente" src="${esc(src)}" alt="${esc(img.alt || 'Escudo')}"><span class="e3d-brillo"></span></div>`;
      img.replaceWith(caja);
      cambiarEscudos(logos[logoI] || src, caja); // todos los escudos muestran la misma insignia
    });
  }
  function cambiarEscudos(src, solo) {
    (solo ? [solo] : document.querySelectorAll('.escudo3d')).forEach(c => {
      c.querySelectorAll('img').forEach(i => { if (i.getAttribute('src') !== src) i.src = src; });
      c.querySelector('.e3d-brillo').style.setProperty('--mascara', `url("${String(src).replace(/["\\]/g, '')}")`);
    });
  }
  function girarLogo() {
    montarEscudos();
    const giros = [...document.querySelectorAll('.escudo3d .e3d-giro')].filter(g => g.offsetParent);
    if (!giros.length || !giros[0].animate || document.hidden || document.body.classList.contains('video-activo')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    // quieto la mayor parte del tiempo: solo da una vuelta para cambiar de insignia (si hay más de una)
    if (logos.length < 2) return;
    const sig = (logoI + 1) % logos.length;
    document.querySelectorAll('.escudo3d').forEach(c => { c.classList.remove('brilla'); void c.offsetWidth; c.classList.add('brilla'); });
    // media vuelta (hasta quedar de canto), cambio de insignia y la otra media vuelta
    Promise.all(giros.map(g => g.animate([{ transform: 'rotateY(0deg)' }, { transform: 'rotateY(90deg)' }],
      { duration: 650, easing: 'ease-in' }).finished))
      .then(() => {
        if (sig > -1) { logoI = sig; cambiarEscudos(logos[sig]); }
        return Promise.all(giros.map(g => g.animate([{ transform: 'rotateY(-90deg)' }, { transform: 'rotateY(0deg) scale(1.08)', offset: 0.7 }, { transform: 'rotateY(0deg) scale(1)' }],
          { duration: 950, easing: 'ease-out' }).finished));
      }).catch(() => {});
  }
  // cada 45 s cambia de insignia (con una vuelta); el resto del tiempo el escudo está quieto
  setTimeout(() => { girarLogo(); setInterval(girarLogo, 45000); }, 8000);

  function startClock() {
    const t = document.getElementById('clk-time');
    const d = document.getElementById('clk-date');
    const tick = () => {
      const n = new Date();
      t.textContent = n.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', hour12: false });
      d.textContent = n.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    };
    tick();
    setInterval(tick, 10000);
  }

  // velocidad: 'lenta' | 'normal' | 'rapida' (Admin → Ajustes)
  function renderTicker(el, avisos, velocidad) {
    // correo de contacto vigente: los avisos antiguos que indicaban otro correo muestran el oficial
    const correo = t => String(t).replace(/\b(?:admision|matriculas?)2027@andaliensur\.cl\b/gi, 'marinadechile@andaliensur.cl');
    const textos = avisos.length ? avisos.map(a => correo(a.texto)) : ['Bienvenidos al ' + CFG.NOMBRE];
    const html = textos.map(t => `<span>${esc(t)}</span>`).join('');
    el.innerHTML = `<div class="label">Avisos</div><div style="flex:1;overflow:hidden"><div class="track">${html}</div></div>`;
    const track = el.querySelector('.track');
    // velocidad constante según largo del texto
    // velocidad constante (píxeles por segundo) según el ajuste elegido en el panel
    const pxSeg = { lenta: 25, normal: 40, rapida: 65 }[velocidad] || 40;
    requestAnimationFrame(() => (track.style.animationDuration = Math.max(25, track.scrollWidth / pxSeg) + 's'));
  }

  // Carga datos y los mantiene al día: cada pocos segundos consulta si el
  // administrador publicó algo y solo entonces descarga y redibuja (onData).
  function autoData(onData) {
    let firma = null;
    let version = null;
    let ocupado = false;

    const cargar = async () => {
      const data = await API.cargarDatos();
      const f = JSON.stringify(Object.assign({}, data, { actualizado: 0, version: 0 }));
      if (f === firma) return; // nada cambió → no interrumpir animaciones ni videos
      firma = f;
      document.querySelector('.demo-badge')?.remove();
      if (data.demo) document.body.insertAdjacentHTML('beforeend', '<div class="demo-badge">MODO DEMO</div>');
      aplicarTema(ajustes(data)); // colores y fondo elegidos en Admin
      insignias(data); // escudos que se alternan en el encabezado
      onData(data);
    };

    const revisar = async () => {
      if (ocupado) return;
      ocupado = true;
      try {
        const v = await API.version();
        if (v === undefined) return; // sin conexión
        if (v === null || v !== version) {
          // null = backend sin "version" → se compara el contenido completo
          version = v;
          await cargar();
        }
      } finally {
        ocupado = false;
      }
    };

    cargar();
    setInterval(revisar, CFG.VERIFICAR_CAMBIOS_SEG * 1000);
    setInterval(cargar, CFG.REFRESCO_DATOS_SEG * 1000); // por si se edita la hoja a mano
    autoActualizarApp();
  }

  // Si se subió una versión nueva de la página a GitHub, las pantallas se recargan solas
  // (evita que el TV o el navegador sigan mostrando una copia antigua guardada en memoria).
  function autoActualizarApp() {
    const script = document.querySelector('script[src*="common.js"]');
    const actual = script && (script.src.match(/[?&]v=(\w+)/) || [])[1];
    if (!actual || !location.protocol.startsWith('http')) return;
    const revisar = async () => {
      try {
        const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
        const j = await r.json();
        if (!j.v || j.v === actual) return;
        // evitar recargas seguidas si el servidor aún entrega la versión antigua
        const ultimo = +sessionStorage.getItem('cmch_recarga') || 0;
        if (Date.now() - ultimo < 10 * 60000) return;
        sessionStorage.setItem('cmch_recarga', Date.now());
        const u = new URL(location.href);
        u.searchParams.set('r', Date.now()); // dirección nueva = la página se descarga de nuevo
        location.replace(u.toString());
      } catch (e) {}
    };
    setTimeout(revisar, 8000);
    setInterval(revisar, 2 * 60000);
  }

  // Botón "Atrás" del control remoto → volver al inicio
  function backToHome() {
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' || e.key === 'GoBack' || e.key === 'BrowserBack' || e.keyCode === 4) {
        e.preventDefault();
        location.href = 'index.html';
      }
    });
  }

  // ¿Se puede reproducir audio sin que alguien toque la pantalla?
  // En la app Android TV siempre; en un navegador, solo después de un clic o tecla.
  function sonidoPermitido() {
    return !!window.AndroidTV || !!(navigator.userActivation && navigator.userActivation.hasBeenActive);
  }

  // Muestra "Presione OK para activar el sonido" hasta el primer clic/tecla.
  function pedirSonido(onActivar) {
    if (sonidoPermitido() || document.getElementById('activar-sonido')) return;
    document.body.insertAdjacentHTML('beforeend',
      '<button class="sound-pill" id="activar-sonido">🔊 Presione OK o haga clic para activar el sonido</button>');
    const activar = e => {
      if (e.type === 'keydown' && (e.key === 'Escape' || e.keyCode === 4)) return;
      document.removeEventListener('keydown', activar, true);
      document.removeEventListener('click', activar, true);
      document.getElementById('activar-sonido')?.remove();
      onActivar();
    };
    document.addEventListener('keydown', activar, true);
    document.addEventListener('click', activar, true);
  }

  function ytCmd(iframe, func, args) {
    iframe?.contentWindow?.postMessage(JSON.stringify({ event: 'command', func, args: args || [] }), '*');
  }

  // ---------- Límite de veces al día con sonido (por video, perfil y televisor) ----------
  // vecesAudio vacío = siempre. Si es N, suena como máximo N veces al día y
  // repartidas en la jornada (no antes de JORNADA_MIN / N minutos desde la última vez).
  function cuotaLeer(clave) {
    const hoy = new Date().toDateString();
    let r = null;
    try { r = JSON.parse(localStorage.getItem(clave)); } catch (e) {}
    return r && r.d === hoy ? r : { d: hoy, n: 0, t: 0 };
  }

  function cuotaDisponible(clave, veces) {
    if (!veces) return true;
    const r = cuotaLeer(clave);
    if (r.n >= veces) return false;
    const separacion = (CFG.JORNADA_MIN || 600) / veces * 60000;
    return !r.t || Date.now() - r.t >= separacion;
  }

  function cuotaRegistrar(clave, veces) {
    if (!veces) return;
    const r = cuotaLeer(clave);
    r.n++;
    r.t = Date.now();
    try { localStorage.setItem(clave, JSON.stringify(r)); } catch (e) {}
  }

  // Letra a la medida del espacio: en los elementos [data-ajustar="máx"] busca el tamaño más grande con el que
  // todo el contenido cabe en su caja (desde 50 % hasta "máx" veces el tamaño normal, por defecto 1,5).
  // Así un texto largo no se corta y uno corto no deja espacio vacío.
  function ajustarTextos(raiz) {
    raiz.querySelectorAll('[data-ajustar]').forEach(caja => {
      caja.style.fontSize = '';
      const base = parseFloat(getComputedStyle(caja).fontSize);
      if (!base || !caja.clientHeight) return;
      const cabe = f => {
        caja.style.fontSize = base * f + 'px';
        // también cada tarjeta interior marcada [data-medir] (ej. un sello) debe mostrar todo su contenido
        return caja.scrollHeight <= caja.clientHeight + 1 && caja.scrollWidth <= caja.clientWidth + 1 &&
          [...caja.querySelectorAll('[data-medir]')].every(t => {
            // (los adornos de posición absoluta no cuentan)
            const R = t.getBoundingClientRect();
            return [...t.children].filter(c => getComputedStyle(c).position !== 'absolute')
              .every(c => {
                const r = c.getBoundingClientRect();
                return r.top >= R.top - 1 && r.bottom <= R.bottom + 1 && c.scrollWidth <= c.clientWidth + 1 && r.right <= R.right + 1;
              });
          });
      };
      let lo = 0.5, hi = +caja.dataset.ajustar || 1.5;
      if (cabe(hi)) return;
      for (let k = 0; k < 8; k++) { const m = (lo + hi) / 2; if (cabe(m)) lo = m; else hi = m; }
      cabe(lo);
    });
  }
  // al cambiar el tamaño de la ventana o terminar de cargar las letras, se vuelve a medir lo que se está viendo
  const reajustar = () => document.querySelectorAll('.ph.active').forEach(ajustarTextos);
  window.addEventListener('resize', () => { clearTimeout(reajustar._t); reajustar._t = setTimeout(reajustar, 300); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reajustar);

  // Galería de fotos (transición tipo Ken Burns) y videos de YouTube.
  // opts: { seg, maxVideo, sonido, perfil, onCambio(videoConAudio) }
  // Devuelve (en el elemento) el._activarSonido() para quitar el silencio al video actual.
  function gallery(el, fotos, opts, etiqueta) {
    // Al refrescar datos no reiniciar el carrusel (ni cortar un video) si nada cambió
    const firma = JSON.stringify(fotos.map(f => [f.url, f.titulo, f.texto, f.audio, f.audioFunc, f.vecesAudio, f.etiqueta].join('|')).concat(!!opts.sonido, opts.seg));
    // qué videos llevan sonido en este perfil (por defecto: el campo "audio" de Familias)
    const audioDe = opts.audioDe || (f => f.audio !== 'no');
    // carrusel chico (menos de 40 % de la altura de la pantalla): los destacados usan textos más compactos.
    // Se vuelve a revisar cada vez que el recuadro cambia de tamaño (ej. Funcionarios sin actividades lo agranda)
    const medir = () => {
      el.classList.toggle('gal-chica', el.clientHeight > 0 && el.clientHeight < innerHeight * 0.4);
      const activa = el.querySelector('.ph.active');
      if (activa) ajustarTextos(activa);
    };
    medir();
    if (!el._obs && window.ResizeObserver) {
      let t;
      el._obs = new ResizeObserver(() => { clearTimeout(t); t = setTimeout(medir, 150); });
      el._obs.observe(el);
    }
    if (el._firma === firma) return;
    el._firma = firma;
    clearTimeout(el._timer);
    if (el._onMsg) window.removeEventListener('message', el._onMsg);
    el._activarSonido = () => {};
    const avisar = conAudio => opts.onCambio && opts.onCambio(conAudio);
    if (!fotos.length) {
      el.innerHTML = '<p class="empty-msg" style="padding-top:20vh">Aún no hay fotografías ni videos publicados</p>';
      avisar(false);
      return;
    }
    el.innerHTML =
      fotos.map(f => {
        // 🎂 saludo de cumpleaños (pantalla Funcionarios)
        if (f.destacado === 'cumple') {
          return `<div class="ph cumple n${f.personas.length}" data-seg="15">
            <div class="cumple-confeti" aria-hidden="true">${'<i></i>'.repeat(18)}</div>
            <div class="cumple-cabeza"><span class="cumple-torta">🎂</span><h2>¡Feliz cumpleaños!</h2></div>
            <div class="cumple-grid">${f.personas.map(p => `<div class="cumple-card">
              <b>${esc(p.nombre)}</b>${p.cargo ? `<span>${esc(p.cargo)}</span>` : ''}<p>${esc(p.mensaje)}</p></div>`).join('')}</div></div>`;
        }
        // 🏫 Visión / Misión: todo centrado y ordenado: el rótulo, la frase grande, una línea dorada
        // y el texto completo justificado en una tarjeta (las palabras clave en negrita dorada)
        if (f.destacado === 'inst') {
          const vis = f.clave === 'vision';
          return `<div class="ph inst inst-${vis ? 'vision' : 'mision'}" data-seg="24">
            <img class="inst-marca" src="insignia.png" alt="" aria-hidden="true">
            <div class="inst-cuerpo" data-ajustar="3">
              <span class="inst-rotulo">${vis ? '🔭' : '🧭'} ${vis ? 'Nuestra Visión' : 'Nuestra Misión'}</span>
              <h3 class="inst-lema">${esc(f.titulo)}</h3>
              <span class="inst-linea" aria-hidden="true"><i></i>✦<i></i></span>
              <p class="inst-texto">${resaltar(f.texto)}</p>
            </div></div>`;
        }
        // 🏫 Sellos educativos: título centrado y tarjetas iguales en dos columnas (ícono, título y texto justificado)
        if (f.destacado === 'sellos') {
          return `<div class="ph inst-sellos n${f.sellos.length}" data-seg="22">
            <img class="inst-marca" src="insignia.png" alt="" aria-hidden="true">
            <div class="sellos-cuerpo" data-ajustar="2.5">
              <span class="inst-rotulo">🏅 Nuestros sellos educativos</span>
              <div class="sellos-grid">${f.sellos.map((s, k) => {
                // fondo: la imagen del sello (si se subió) o un color propio de cada sello, con su ícono gigante de marca de agua
                const img = /^https?:\/\//.test(s.img || '') ? s.img : '';
                return `<div class="sello-card c${(s.n || 0) % 4} ${img ? 'con-img' : ''}" data-medir style="--k:${k}${img ? `;--sello-img:url('${esc(img)}')` : ''}">
                <span class="sello-marca" aria-hidden="true">${esc(s.icono || '⭐')}</span>
                <span class="sello-num">${String((s.n || 0) + 1).padStart(2, '0')}</span>
                <span class="sello-ico">${esc(s.icono || '⭐')}</span>
                <b>${esc(s.titulo || '')}</b><p>${esc(s.texto || '')}</p></div>`;
              }).join('')}</div>
            </div></div>`;
        }
        // 👥 Conoce al equipo de gestión (de a 4)
        if (f.destacado === 'equipo') {
          const foto = p => (p.url ? `<img src="${esc(p.url)}" alt="${esc(p.nombre)}">`
            : `<span class="dest-inicial">${esc(String(p.nombre || '?').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase())}</span>`);
          return `<div class="ph equipo n${f.personas.length}" data-seg="16">
            <div class="equipo-cabeza"><small>Colegio Marina de Chile</small><h2>👥 Conoce al equipo de gestión</h2></div>
            <div class="equipo-grid">${f.personas.map((p, k) => `<div class="equipo-card" style="--k:${k}">
              <div class="equipo-foto">${foto(p)}</div><b>${esc(p.nombre)}</b><span>${esc(p.cargo || '')}</span></div>`).join('')}</div></div>`;
        }
        // diapositiva de solo texto (Educación sin video)
        if (!f.url && f.texto !== undefined) {
          return `<div class="ph texto"><div class="slide-texto">
            <h3>${esc(f.titulo)}</h3>${f.texto ? `<p>${esc(f.texto)}</p>` : ''}</div></div>`;
        }
        // ⭐ Alumnos destacados (de a 3 por diapositiva) · 🏆 Curso destacado (foto grande y el motivo)
        if (f.destacado === 'alumnos') {
          const foto = p => (p.url ? `<img src="${esc(p.url)}" alt="${esc(p.nombre)}">`
            : `<span class="dest-inicial">${esc(String(p.nombre || '⭐').trim().charAt(0).toUpperCase())}</span>`);
          return `<div class="ph destacado alumnos n${f.personas.length}" data-seg="14">
            <div class="dest-cabeza"><span class="dest-sello">${esc(f.sello || '⭐ Alumnos/as destacados/as')}</span>${f.titulo ? `<b>${esc(f.titulo)}</b>` : ''}</div>
            <div class="dest-grid">${f.personas.map(p => `<div class="dest-card">
              <div class="dest-foto">${foto(p)}</div>
              <div class="dest-datos"><h3>${esc(p.nombre)}</h3>${p.curso ? `<span class="dest-curso">${esc(p.curso)}</span>` : ''}
                ${p.motivo ? `<p>${esc(p.motivo)}</p>` : ''}</div></div>`).join('')}</div></div>`;
        }
        if (f.destacado === 'curso') {
          const motivo = String(f.texto || '').trim();
          return `<div class="ph destacado curso" data-seg="14">
            <div class="ig-fondo" style="background-image:url('${esc(f.url)}')"></div>
            <div class="ig-foto"><img src="${esc(f.url)}" alt="${esc(f.titulo)}"></div>
            <div class="dest-lado" data-ajustar="1.4"><span class="dest-sello">${esc(f.sello || '🏆 Curso destacado')}</span>
              <h3>${esc(f.titulo)}</h3>${motivo ? `<p class="${motivo.length < 140 ? 'g' : 'm'}">${esc(motivo)}</p>` : ''}</div></div>`;
        }
        // Publicación o reel de Instagram por enlace: tarjeta oficial de Instagram y el mensaje al lado
        const ig = instagramRuta(f.url);
        if (ig) {
          const texto = String(f.texto || '').trim();
          const tam = texto.length < 140 ? 'g' : texto.length < 380 ? 'm' : 'c';
          return `<div class="ph insta enlace" data-ig="${ig}" data-cap="${texto ? '' : '1'}">
            <div class="ig-marco"></div>
            <div class="ig-resena">
              <span class="ig-logo">📸 Instagram${ig.startsWith('reel/') ? ' · Reel' : ''}</span>
              ${texto ? `<p class="ig-texto ${tam}">${esc(texto)}</p>` : `<b class="ig-titulo">${esc(f.titulo)}</b>`}
            </div></div>`;
        }
        // Video MP4 subido (ej. un reel descargado de Instagram): se reproduce solo, completo y con su mensaje al lado
        if (f.formato === 'video') {
          const texto = String(f.texto || '').trim();
          const tam = texto.length < 140 ? 'g' : texto.length < 380 ? 'm' : 'c';
          const audio = opts.sonido && audioDe(f);
          // los subidos a Drive se descargan vía Apps Script (data-file); los demás se usan directo
          return `<div class="ph insta mp4 ${texto ? '' : 'solo'}" data-mp4="1" data-clave="${esc(f.fileId || f.id || f.url)}"
              data-file="${esc(f.fileId || '')}" data-audio="${audio ? 1 : ''}" data-veces="${esc(f.vecesAudio || '')}">
            <div class="ig-foto"><video ${f.fileId ? '' : `src="${esc(f.url)}"`} muted playsinline preload="none"
              poster="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"></video></div>
            ${texto ? `<div class="ig-resena"><span class="ig-logo">${esc(f.rotulo || '🎬 Reel')}</span><p class="ig-texto ${tam}">${esc(texto)}</p></div>` : ''}
          </div>`;
        }
        // Instagram (publicación elegida o historia): foto destacada y la reseña al lado
        if (f.origen === 'instagram' || f.historia) {
          const texto = String(f.texto || '').trim();
          const tam = texto.length < 140 ? 'g' : texto.length < 380 ? 'm' : 'c';
          return `<div class="ph insta ${f.historia ? 'historia' : ''}">
            <div class="ig-fondo" style="background-image:url('${esc(f.url)}')"></div>
            <div class="ig-foto"><img src="${esc(f.url)}" alt="${esc(f.titulo)}"></div>
            <div class="ig-resena">
              <span class="ig-logo">${f.rotulo ? esc(f.rotulo) : '📸 ' + (f.historia ? 'Historia de Instagram' : 'Instagram')}</span>
              ${f.historia ? `<b class="ig-hace">${esc(haceCuanto(f.fecha))}</b>`
                : `<p class="ig-texto ${tam}">${esc(texto || f.titulo)}</p>`}
            </div></div>`;
        }
        const yt = youtubeId(f.url);
        const media = yt
          ? `<img src="https://img.youtube.com/vi/${yt}/hqdefault.jpg" alt="">` // portada mientras carga
          : `<img src="${esc(f.url)}" alt="${esc(f.titulo)}">`; // se cargan todas desde el inicio
        // audio: 'no' lo silencia; vacío o 'si' suena (solo donde opts.sonido lo permite)
        const audio = yt && opts.sonido && audioDe(f);
        return `<div class="ph ${yt ? 'video' : ''}" data-yt="${yt || ''}" data-audio="${audio ? 1 : ''}" data-veces="${esc(f.vecesAudio || '')}">${media}
          <div class="caption"><small>${yt ? '▶ Video · ' : ''}${esc(f.etiqueta || etiqueta)}</small>${esc(f.titulo)}</div></div>`;
      }).join('') +
      `<div class="dots">${fotos.map(() => '<i></i>').join('')}</div>`;
    const phs = [...el.querySelectorAll('.ph')];
    const dots = el.querySelectorAll('.dots i');
    let i = -1;

    // ¿Puede sonar ahora este video? (quiere sonido, se permite, nadie tiene prioridad
    // y aún le quedan veces hoy). Cada reproducción cuenta una sola vez.
    const tocaSonido = ph => {
      if (!ph.dataset.audio || !sonidoPermitido() || el._mudo) return false;
      if (ph._sonoEstaVez) return true;
      const veces = +ph.dataset.veces || 0;
      const clave = `cmch_snd_${opts.perfil || 'x'}_${ph.dataset.yt || ph.dataset.clave}`;
      if (!cuotaDisponible(clave, veces)) return false;
      cuotaRegistrar(clave, veces);
      ph._sonoEstaVez = true;
      return true;
    };

    // ¿Está lista para mostrarse? (así nunca aparece un recuadro vacío)
    // - foto: ya cargó · video MP4: ya se descargó · la que falló hace poco se salta un rato
    const listo = p => {
      if (p._falla && Date.now() - p._falla < 20 * 60000) return false;
      if (p.dataset.mp4 && p.dataset.file) return !!p._url;
      const img = !p.dataset.yt && p.querySelector('.ig-foto img, :scope > img');
      return !img || (img.complete && img.naturalWidth > 0);
    };
    el.querySelectorAll('img').forEach(im => (im.onerror = () => {
      // en Alumnos destacados una foto que no carga no oculta a los demás: se ve la inicial del nombre
      const card = im.closest('.dest-card, .equipo-card');
      if (card) { im.replaceWith(Object.assign(document.createElement('span'), { className: 'dest-inicial', textContent: (card.querySelector('h3, b')?.textContent || '⭐').trim().charAt(0) })); return; }
      const p = im.closest('.ph'); if (p) p._falla = Date.now();
    }));

    const siguiente = () => {
      clearTimeout(el._timer);
      const prev = phs[i];
      // la próxima que esté lista (si ninguna lo está, se sigue con la que corresponde)
      let saltos = 0;
      do { i = (i + 1) % phs.length; } while (++saltos < phs.length && !listo(phs[i]));
      const ph = phs[i];
      // solo un video a la vez: se quita el reproductor del anterior
      if (prev && prev !== ph) {
        prev.querySelector('iframe')?.remove();
        prev.querySelector('video')?.pause();
      }
      document.body.classList.remove('video-activo');
      ph._duracion = 0;
      ph._sonoEstaVez = false;
      ph._reintentos = 0;
      phs.forEach(p => p.classList.toggle('active', p === ph));
      // textos (Misión, Visión, Sellos, destacados…): la letra se ajusta al espacio para que se lean completos
      ajustarTextos(ph);
      setTimeout(() => ph.classList.contains('active') && ajustarTextos(ph), 1200); // por si la foto o la letra llegó después
      // 🎂 aparece el saludo de cumpleaños: la pantalla decide si suena la melodía
      if (ph.classList.contains('cumple') && opts.onCumple) opts.onCumple();
      dots.forEach((d, k) => d.classList.toggle('on', k === i));
      const conAudio = tocaSonido(ph);
      if (ph.dataset.yt) {
        document.body.classList.add('video-activo'); // pausa los efectos: el TV se dedica al video
        if (!ph.querySelector('iframe')) {
          const origin = location.protocol.startsWith('http') ? '&origin=' + encodeURIComponent(location.origin) : '';
          ph.insertAdjacentHTML('afterbegin', `<iframe allow="autoplay; encrypted-media"
            src="https://www.youtube.com/embed/${ph.dataset.yt}?autoplay=1&mute=${conAudio ? 0 : 1}&controls=0&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&enablejsapi=1${origin}"></iframe>`);
          const fr = ph.querySelector('iframe');
          // pedir a YouTube que avise cuando el video termine
          fr.onload = () => {
            fr.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1 }), '*');
            if (conAudio) { ytCmd(fr, 'unMute'); ytCmd(fr, 'setVolume', [100]); }
          };
        }
        // Si en 30 s YouTube no informa la duración (video bloqueado o sin internet), se sigue
        el._timer = setTimeout(siguiente, 30000);
      } else if (ph.dataset.ig) {
        // tarjeta oficial de Instagram: se carga al mostrarse (oculta hasta que Instagram confirma que cargó bien)
        // Si Instagram la bloquea (pide iniciar sesión, sin internet): no se muestra el error;
        // se ve solo el mensaje en grande o, si no tiene mensaje, se salta.
        const conMensaje = !!ph.querySelector('.ig-texto');
        if (ph._bloqueado) {
          ph.classList.add('sin-tarjeta');
        } else {
          if (!ph.querySelector('iframe')) {
            ph.querySelector('.ig-marco').innerHTML = `<iframe scrolling="no" allow="autoplay; encrypted-media"
              src="https://www.instagram.com/${ph.dataset.ig}/embed/${ph.dataset.cap ? 'captioned/' : ''}"></iframe>`;
            ajustarInsta(ph, ph.dataset.cap ? 760 : 560);
          }
          if (!ph._medido) ph.classList.add('esperando');
          // la espera sigue corriendo aunque cambie la diapositiva (no se reinicia)
          if (!ph._medido && !ph._igTimer) ph._igTimer = setTimeout(() => {
            ph._igTimer = null;
            if (ph._medido) return;
            // se recuerda aunque ya se haya pasado a otra diapositiva (la próxima vez ni se intenta)
            ph._bloqueado = true;
            ph.querySelector('.ig-marco').innerHTML = '';
            ph.classList.remove('esperando');
            if (conMensaje) ph.classList.add('sin-tarjeta');
            else { ph._falla = Date.now(); if (phs[i] === ph && phs.length > 1) siguiente(); }
          }, 8000);
        }
        if (phs.length > 1) el._timer = setTimeout(siguiente, opts.seg * (opts.segFijo ? 1000 : 1500)); // segFijo: todas duran opts.seg
      } else if (ph.dataset.mp4) {
        // video MP4: se ve completo y pasa al siguiente al terminar
        const v = ph.querySelector('video');
        const reproducir = () => {
          v.preload = 'auto';
          v.loop = phs.length === 1;
          v.muted = !conAudio;
          v.onended = () => phs.length > 1 && siguiente();
          // el TV no puede con este video (formato o resolución): se salta y se reintenta en 20 min
          const noPuede = () => { ph._falla = Date.now(); ph.classList.remove('cargando'); avisar(false); if (phs.length > 1) siguiente(); };
          v.onerror = noPuede;
          ph.classList.add('cargando'); // "⏳" en vez del ícono ▶ gigante hasta que parte
          v.onplaying = () => { ph._arranco = true; ph.classList.remove('cargando'); };
          ph._arranco = false;
          clearTimeout(ph._vigia);
          ph._vigia = setTimeout(() => { if (phs[i] === ph && !ph._arranco) noPuede(); }, 10000);
          try { v.currentTime = 0; } catch (e) {}
          document.body.classList.add('video-activo'); // pausa los efectos: el TV se dedica al video
          avisar(conAudio); // la música baja solo cuando el video ya suena
          // si el navegador no deja sonar sin un clic, se reproduce en silencio
          v.play().catch(() => {
            v.muted = true;
            avisar(false);
            v.play().catch(() => {});
          });
        };
        avisar(false);
        if (!v.getAttribute('src') && ph._url) v.src = ph._url; // ya descargado en segundo plano
        if (v.getAttribute('src')) reproducir();
        else {
          ph.classList.add('cargando');
          API.video(ph.dataset.file)
            .then(url => { v.src = url; ph.classList.remove('cargando'); if (phs[i] === ph) reproducir(); })
            .catch(() => { ph.classList.remove('cargando'); if (phs[i] === ph && phs.length > 1) siguiente(); });
        }
        if (phs.length > 1) el._timer = setTimeout(siguiente, opts.maxVideo * 1000); // tope de seguridad
      } else if (ph.classList.contains('insta') && phs.length > 1) {
        // un poco más que una foto, para alcanzar a leer la reseña
        el._timer = setTimeout(siguiente, opts.seg * (opts.segFijo ? 1000 : 1500)); // segFijo: todas duran opts.seg
      } else if (phs.length > 1) {
        // las de texto (misión, visión, sellos, equipo, destacados) se quedan más, para alcanzar a leerlas
        el._timer = setTimeout(siguiente, (opts.segFijo ? opts.seg : Math.max(opts.seg, +ph.dataset.seg || 0)) * 1000);
      }
      if (!ph.dataset.mp4) avisar(!!ph.dataset.yt && conAudio); // el MP4 avisa al comenzar a sonar
    };

    // tras el primer clic/OK en un navegador: dar sonido al video que se está viendo
    el._activarSonido = () => {
      const ph = phs[i];
      if (ph && ph.dataset.mp4 && tocaSonido(ph)) {
        const v = ph.querySelector('video');
        v.muted = false;
        v.play().catch(() => {});
        avisar(true);
      }
      if (ph && ph.dataset.yt && tocaSonido(ph)) {
        const fr = ph.querySelector('iframe');
        ytCmd(fr, 'unMute');
        ytCmd(fr, 'setVolume', [100]);
        avisar(true);
      }
    };

    // Silenciar / devolver el sonido desde afuera (cuando otro video tiene prioridad)
    el._setMudo = mudo => {
      if (!!el._mudo === !!mudo) return;
      el._mudo = mudo;
      const ph = phs[i];
      if (ph && ph.dataset.mp4 && ph.dataset.audio) {
        const suena = !mudo && tocaSonido(ph);
        ph.querySelector('video').muted = !suena;
        avisar(suena);
        return;
      }
      if (!ph || !ph.dataset.yt || !ph.dataset.audio) return;
      const fr = ph.querySelector('iframe');
      const suena = !mudo && tocaSonido(ph);
      ytCmd(fr, suena ? 'unMute' : 'mute');
      if (suena) ytCmd(fr, 'setVolume', [100]);
      avisar(suena);
    };

    // La tarjeta de Instagram mide 400 px de ancho: se escala para caber completa en el recuadro
    const ajustarInsta = (ph, alto) => {
      const fr = ph.querySelector('.ig-marco iframe');
      if (!fr) return;
      const s = Math.min(1.8, (ph.clientHeight * 0.94) / alto);
      fr.style.height = alto + 'px';
      fr.style.transform = `scale(${s})`;
      const marco = ph.querySelector('.ig-marco');
      marco.style.width = 400 * s + 'px';
      marco.style.height = alto * s + 'px';
    };

    el._onMsg = e => {
      let host = '';
      try { host = new URL(e.origin).hostname; } catch (err) { return; }
      if (/instagram\.com$/.test(host)) {
        // Instagram informa el alto real de la tarjeta
        const ph = phs[i];
        const fr = ph && ph.querySelector('.ig-marco iframe');
        if (!fr || e.source !== fr.contentWindow) return;
        try {
          const d = JSON.parse(e.data);
          if (d.type === 'MEASURE' && d.details.height > 0) {
            ph._medido = true;
            ph.classList.remove('esperando'); // cargó bien: recién ahora se muestra la tarjeta
            ajustarInsta(ph, d.details.height);
          }
        } catch (err) {}
        return;
      }
      if (!/youtube\.com$/.test(host)) return;
      // solo los avisos del video visible del carrusel (no los de la música de fondo)
      const fr = phs[i] && phs[i].querySelector('iframe');
      if (!fr || e.source !== fr.contentWindow) return;
      let d;
      try { d = JSON.parse(e.data); } catch (err) { return; }
      // Si YouTube partió en silencio (algunos equipos lo hacen) y este video debe sonar, se le devuelve el sonido
      const actual = phs[i];
      if (actual._sonoEstaVez && !el._mudo && (d.event === 'onReady' || (d.info && d.info.muted === true)) &&
          (actual._reintentos = (actual._reintentos || 0) + 1) <= 8) {
        ytCmd(fr, 'unMute');
        ytCmd(fr, 'setVolume', [100]);
      }
      // Al conocer la duración, el video se muestra completo (+5 s de margen)
      if (d.info && d.info.duration > 0 && phs[i] && phs[i].dataset.yt && !phs[i]._duracion) {
        phs[i]._duracion = d.info.duration;
        clearTimeout(el._timer);
        const resta = Math.min(d.info.duration - (d.info.currentTime || 0) + 5, opts.maxVideo);
        el._timer = setTimeout(siguiente, resta * 1000);
      }
      if (d.event === 'onError' && phs.length > 1) { setTimeout(siguiente, 3000); return; }
      const estado = d.event === 'onStateChange' ? d.info : d.info && d.info.playerState;
      if (estado === 0 && phs[i] && phs[i].dataset.yt) {
        if (phs.length > 1) siguiente();
        else {
          // un solo video: se repite, y cada repetición cuenta como una vez nueva con sonido
          const ph = phs[i];
          const frv = ph.querySelector('iframe');
          ph._sonoEstaVez = false;
          ph._duracion = 0;
          const suena = tocaSonido(ph);
          ytCmd(frv, suena ? 'unMute' : 'mute');
          if (suena) ytCmd(frv, 'setVolume', [100]);
          avisar(suena);
          ytCmd(frv, 'playVideo');
        }
      }
    };
    window.addEventListener('message', el._onMsg);
    siguiente();
    // los videos MP4 se van descargando de a uno; mientras no estén listos, el carrusel los salta
    phs.filter(p => p.dataset.file)
      .reduce((cadena, p) => cadena.then(() => API.video(p.dataset.file)
        .then(url => { p._url = url; p._falla = 0; })
        .catch(() => { p._falla = Date.now(); })), Promise.resolve());

    // Detener todo (videos, sonido) cuando otra cosa ocupa el recuadro, p. ej. el modo reunión
    el._detener = () => {
      clearTimeout(el._timer);
      el.querySelectorAll('iframe').forEach(f => f.remove());
      el.querySelectorAll('video').forEach(v => v.pause());
      document.body.classList.remove('video-activo');
      avisar(false);
      el._firma = null; // al volver se arma de nuevo
    };
  }

  // Si el contenido no cabe, se desplaza solo y lento hacia abajo y vuelve arriba.
  function autoScroll(el) {
    clearInterval(el._scroll);
    el.scrollTop = 0;
    let pausa = 120; // ~5 s quieto al inicio
    el._scroll = setInterval(() => {
      if (el.scrollHeight <= el.clientHeight + 2) return; // todo cabe
      if (pausa > 0) { pausa--; return; }
      el.scrollTop += 1;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
        pausa = 120;
        setTimeout(() => el.scrollTo({ top: 0, behavior: 'smooth' }), 4000);
      }
    }, 40);
  }

  // ---------- Íconos para fechas y actividades ----------
  // 'insignia' = escudo del colegio; el resto son emojis agrupados por tema.
  const ICONOS = [
    'insignia', '📅', '⏰', '📣', '⭐', '🎉', '🎓', '🏫', '📚', '✏️', '📝', '🔬',
    '💻', '🎨', '🎭', '🎵', '⚽', '🏆', '🏃', '🧘', '🩺', '💉', '🍎', '🥗',
    '👨‍👩‍👧', '🤝', '❤️', '🙌', '🇨🇱', '⚓', '🌊', '🌱', '🌎', '🚌', '🗳️', '🎄',
  ];

  function icono(valor, clase) {
    const v = valor || '📅';
    return v === 'insignia'
      ? `<div class="icon ${clase || ''}"><img src="insignia.png" alt="Insignia"></div>`
      : `<div class="icon ${clase || ''}">${esc(v)}</div>`;
  }

  // ---------- Recordatorio de las actividades de HOY ----------
  // Muestra la próxima actividad del día con hora, lugar y cuánto falta;
  // "AHORA" mientras está en curso (se considera 1 hora de duración).
  const DURACION_ACTIVIDAD_MIN = 60;

  function minutosDelDia(hora) {
    const m = String(hora || '').match(/^(\d{1,2}):(\d{2})/);
    return m ? +m[1] * 60 + +m[2] : null;
  }

  function faltaTexto(min) {
    if (min < 60) return `En ${min} min`;
    const h = Math.floor(min / 60);
    const r = min % 60;
    return `Faltan ${h} h${r ? ' ' + r + ' min' : ''}`;
  }

  function minutosAhora() {
    const t = new Date();
    return t.getHours() * 60 + t.getMinutes();
  }

  // Estado de una actividad de hoy según su hora: { texto, clase }
  // clase: 'hoy' (falta >1 h o sin hora) · 'pronto' (≤1 h) · 'ahora' (en curso) · 'fin' (terminó)
  function estadoHoy(hora) {
    const ini = minutosDelDia(hora);
    const now = minutosAhora();
    if (ini === null) return { texto: '📅 Durante el día', clase: 'hoy' };
    if (now >= ini + DURACION_ACTIVIDAD_MIN) return { texto: '✓ Finalizada', clase: 'fin' };
    if (now >= ini) return { texto: '🔴 AHORA · En este momento', clase: 'ahora' };
    if (ini - now <= 60) return { texto: '⏰ ' + faltaTexto(ini - now), clase: 'pronto' };
    return { texto: faltaTexto(ini - now), clase: 'hoy' };
  }

  // ¿Ya pasó? Un día anterior, o hoy cuando terminó (1 h después de su hora de inicio)
  function yaPaso(fecha, hora) {
    const d = diasHasta(fecha);
    if (d === null || d < 0) return true;
    const ini = minutosDelDia(hora);
    return d === 0 && ini !== null && minutosAhora() >= ini + DURACION_ACTIVIDAD_MIN;
  }

  function avisoHoy(el, actividades) {
    el._acts = actividades;
    const pintar = () => {
      const nowMin = minutosAhora();
      const hoyActs = (el._acts || [])
        .filter(a => diasHasta(a.fecha) === 0)
        .map(a => ({ ...a, ini: minutosDelDia(a.hora) }))
        .filter(a => a.ini === null || a.ini + DURACION_ACTIVIDAD_MIN > nowMin) // las terminadas se ocultan
        .sort((a, b) => (a.ini === null ? 9999 : a.ini) - (b.ini === null ? 9999 : b.ini));
      if (!hoyActs.length) {
        el.hidden = true;
        el.innerHTML = '';
        return;
      }
      const a = hoyActs[0];
      const est = estadoHoy(a.hora);
      const estado = a.ini === null ? 'Hoy' : est.texto;
      const clase = est.clase;
      const mas = hoyActs.length - 1;
      el.hidden = false;
      el.className = 'aviso-hoy ' + clase;
      el.innerHTML = `
        <div class="ah-estado">${estado}</div>
        <div class="ah-cuerpo">${icono(a.icono || '📅', 'ah-ico')}
          <div class="ah-titulo">${esc(a.titulo)}</div>
          <div class="ah-meta">${a.hora ? '🕒 ' + esc(a.hora) + ' hrs' : '📅 Durante el día'}${a.lugar ? ' · 📍 ' + esc(a.lugar) : ''}</div>
        </div>
        ${mas > 0 ? `<div class="ah-mas">+${mas} más hoy</div>` : ''}`;
    };
    pintar();
    clearInterval(el._timer);
    el._timer = setInterval(pintar, 30000);
  }

  // Ajustes editables desde el panel (con valores por defecto de config.js)
  function ajustes(data) {
    const a = {
      mensajeTitulo: 'Mensaje para las familias',
      mensajeTexto: '¡Gracias por acompañar a sus hijos e hijas en su aprendizaje!',
      segFotosFamilias: CFG.DURACION_FOTO_SEG,
      segFotosFuncionarios: CFG.DURACION_FOTO_FUNCIONARIOS_SEG,
      velocidadAvisos: 'normal',
      telefonos: '',
      sitioWeb: '',
      instagram: '',
      youtube: '',
    };
    (data.ajustes || []).forEach(r => { if (r.id) a[r.id] = r.valor; });
    a.segFotosFamilias = Math.max(3, +a.segFotosFamilias || CFG.DURACION_FOTO_SEG);
    a.segFotosFuncionarios = Math.max(3, +a.segFotosFuncionarios || CFG.DURACION_FOTO_FUNCIONARIOS_SEG);
    sumarEdificios(leerJSON(a.edificios, []), true);
    return a;
  }

  // ---------- 🎨 Colores y fondo de las pantallas (Admin → Ajustes) ----------
  // Ajuste "tema" = { preset, fondo, base, acento }. ?tema={...} en la dirección = vista previa sin guardar.
  const TEMAS = {
    marino:    { nombre: '⚓ Azul marino (original)', c: ['#06153a', '#0a1f52', '#0f2c72', '#163b94', '#2453c4'], acento: '#f6c90e' },
    oceano:    { nombre: '🌊 Océano', c: ['#03252e', '#063d4a', '#0a5566', '#0e7487', '#13a0b5'], acento: '#ffd166' },
    pacifico:  { nombre: '🐋 Pacífico profundo', c: ['#041a2f', '#06294a', '#0b3d6b', '#12579a', '#1f7bd6'], acento: '#5ee2ff' },
    atardecer: { nombre: '🌅 Atardecer', c: ['#25082b', '#3d0f3d', '#5a1750', '#86265f', '#c2416b'], acento: '#ffb347' },
    bosque:    { nombre: '🌲 Bosque', c: ['#08200f', '#0e3219', '#154625', '#1e6334', '#2e8b4c'], acento: '#f4d35e' },
    granate:   { nombre: '🍷 Granate', c: ['#250508', '#3d0a10', '#561018', '#7a1622', '#ab2232'], acento: '#f6c90e' },
    morado:    { nombre: '🔮 Morado', c: ['#170a2e', '#26114a', '#371a68', '#4e2694', '#6f3fd0'], acento: '#ffcf33' },
    noche:     { nombre: '🌌 Noche estrellada', c: ['#07081a', '#0e1030', '#171a48', '#232868', '#3a40a8'], acento: '#a5b4ff' },
    grafito:   { nombre: '🖤 Grafito elegante', c: ['#101215', '#191c21', '#23272e', '#30363f', '#4a5463'], acento: '#f6c90e' },
    chile:     { nombre: '🇨🇱 Patrio', c: ['#071a3d', '#0b2557', '#103479', '#1747a3', '#d52b1e'], acento: '#ffffff' },
  };
  const FONDOS = {
    degradado: '✨ Degradado con brillo (original)',
    aurora: '🌈 Aurora en movimiento suave',
    ondas: '🌊 Ondas',
    puntos: '🔹 Puntos finos',
    diagonal: '📐 Líneas diagonales',
    liso: '⬛ Color liso',
    imagen: '🖼️ Imagen propia',
  };
  // 🖼️ Imagen de fondo con sus ajustes: oscurecer, desenfoque, color, zoom, posición, tinte del tema y movimiento suave
  const IMG_DEF = { imgOscuro: 45, imgBlur: 0, imgSat: 100, imgZoom: 100, imgPos: 'center', imgTinte: 35, imgMover: '' };
  function fondoImagen(t, c) {
    const st = document.documentElement.style;
    const usar = t.fondo === 'imagen' && /^https?:\/\//.test(t.img || '');
    if (document.body) document.body.classList.toggle('fondo-mover', usar && !!t.imgMover);
    if (!usar) { st.removeProperty('--fondo-img'); return; }
    const v = k => (t[k] === undefined || t[k] === '' ? IMG_DEF[k] : t[k]);
    st.setProperty('--fondo-img', `url("${String(t.img).replace(/["\\]/g, '')}")`);
    st.setProperty('--fondo-brillo', String(1 - Math.min(90, +v('imgOscuro')) / 100));
    st.setProperty('--fondo-blur', Math.min(30, +v('imgBlur')) / 10 + 'vh');
    st.setProperty('--fondo-sat', Math.min(200, +v('imgSat')) / 100);
    st.setProperty('--fondo-zoom', Math.max(100, Math.min(250, +v('imgZoom'))) / 100);
    st.setProperty('--fondo-pos', { top: 'center top', bottom: 'center bottom', left: 'left center', right: 'right center' }[v('imgPos')] || 'center');
    // tinte: los colores del tema encima de la foto (así el texto se lee bien y combina)
    const ti = Math.min(90, +v('imgTinte')) / 100;
    st.setProperty('--fondo-tinte', `linear-gradient(160deg, ${rgba(c[2], ti)}, ${rgba(c[0], Math.min(1, ti + 0.15))})`);
  }
  const hexRgb = h => { const n = parseInt(String(h).replace('#', '').padEnd(6, '0').slice(0, 6), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
  const rgbHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mezclar = (h, con, t) => { const a = hexRgb(h), b = hexRgb(con); return rgbHex(a.map((v, i) => v + (b[i] - v) * t)); };
  const rgba = (h, al) => `rgba(${hexRgb(h).join(',')},${al})`;
  // colores del tema elegido (o los personalizados: un color principal y uno de acento)
  function coloresTema(t) {
    t = t || {};
    if (t.preset === 'propio' && /^#[0-9a-f]{6}$/i.test(t.base || '')) {
      const b = t.base;
      return { c: [mezclar(b, '#000', 0.6), mezclar(b, '#000', 0.4), b, mezclar(b, '#fff', 0.15), mezclar(b, '#fff', 0.35)],
        acento: /^#[0-9a-f]{6}$/i.test(t.acento || '') ? t.acento : '#f6c90e' };
    }
    const p = TEMAS[t.preset] || TEMAS.marino;
    return { c: p.c, acento: /^#[0-9a-f]{6}$/i.test(t.acento || '') && t.acentoPropio ? t.acento : p.acento };
  }
  // Perfil de esta pantalla (cada perfil puede tener sus propios colores y fondo)
  const perfilPagina = () => (/funcionarios/.test(location.pathname) ? 'funcionarios' : /familias/.test(location.pathname) ? 'familias' : 'todas');
  // Ajuste "tema" = { todas: {...}, familias: {...} | null, funcionarios: {...} | null } (o el formato anterior: un solo tema)
  function temaDePerfil(obj, perfil) {
    if (!obj || typeof obj !== 'object') return {};
    if (!obj.todas && !obj.familias && !obj.funcionarios) return obj; // formato anterior
    return (perfil !== 'todas' && obj[perfil]) || obj.todas || {};
  }
  // temaTexto: un tema para aplicar ya (vista previa del panel); si no, el de la dirección (?tema=) o el guardado
  function aplicarTema(aj, temaTexto) {
    let obj = {};
    const q = new URLSearchParams(location.search).get('tema');
    try { obj = JSON.parse(temaTexto != null ? temaTexto : (q || (aj && aj.tema) || '{}')) || {}; } catch (e) {}
    const t = temaDePerfil(obj, perfilPagina());
    const { c, acento } = coloresTema(t);
    const st = document.documentElement.style;
    ['--navy-900', '--navy-800', '--navy-700', '--navy-600', '--navy-500'].forEach((v, i) => st.setProperty(v, c[i]));
    st.setProperty('--gold', acento);
    st.setProperty('--gold-soft', mezclar(acento, '#fff', 0.45));
    st.setProperty('--brillo1', rgba(c[4], 0.55));
    st.setProperty('--brillo2', rgba(acento, 0.12));
    if (document.body) document.body.dataset.fondo = FONDOS[t.fondo] ? t.fondo : 'degradado';
    fondoImagen(t, c);
    // se recuerda en el equipo para que al abrir la pantalla ya parta con estos colores
    if (aj && !/[?&]tema=/.test(location.search)) try { localStorage.setItem('cmch_tema', aj.tema || ''); } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = c[1];
  }

  // ---------- 🏫 Edificios agregados desde el panel (Ajustes → Edificios) ----------
  // Ajuste "edificios" = [{ id, nombre, ico }]. Se guardan en el equipo para conocerlos antes de cargar los datos.
  function sumarEdificios(lista, guardar) {
    (lista || []).filter(e => e && /^ed[\w-]+$/.test(e.id) && e.nombre).forEach(e => {
      EDIFICIOS[e.id] = (e.ico || '🏢') + ' ' + e.nombre;
      ESPACIOS[e.id] = { nombre: (e.ico || '🏢') + ' ' + e.nombre, corto: e.nombre, grupos: [e.id], extra: true };
    });
    if (guardar) try { localStorage.setItem('cmch_edificios', JSON.stringify(lista || [])); } catch (e) {}
  }

  // Modo reunión de apoderados (Admin → 👨‍👩‍👧 Reunión): salas de cada edificio y varias reuniones guardadas
  // (ej. "Básica" y "Media"), cada una con su horario y la sala de cada curso.
  // Ajustes "salas" = [{edificio, sala, piso}]
  //         "reuniones" = [{id, nombre, activo, titulo, desde, hasta, cursos:[{curso, edificio, sala, estado, cambio}]}]
  // estado: '' = con reunión · 'sin' = sin reunión · 'cambio' = cambiada a otro día (cambio = cuándo)
  const EDIFICIOS = { prebasica: '🧸 Prebásica', menor: '🧒 Ciclo Menor', matriz: '🏫 Colegio Matriz' };
  // Espacio (edificio) donde está cada TV Familias y qué grupos de reunión le corresponden.
  // Prebásica tiene su propio horario de reunión, pero está en el Edificio Matriz.
  const ESPACIOS = {
    matriz: { nombre: '🏫 Edificio Matriz', corto: 'Edificio Matriz', grupos: ['prebasica', 'matriz'] },
    menor: { nombre: '🧒 Edificio Ciclo Menor', corto: 'Ciclo Menor', grupos: ['menor'] },
  };
  // edificios nuevos ya conocidos por este equipo
  try { sumarEdificios(JSON.parse(localStorage.getItem('cmch_edificios') || '[]')); } catch (e) {}
  // colores guardados en el equipo (antes de que lleguen los datos); el panel Admin mantiene los suyos
  if (!/admin\.html/.test(location.pathname)) {
    let temaGuardado = '';
    try { temaGuardado = localStorage.getItem('cmch_tema') || ''; } catch (e) {}
    const aplicarGuardado = () => aplicarTema(null, /[?&]tema=/.test(location.search) ? null : temaGuardado);
    if (document.body) aplicarGuardado(); else document.addEventListener('DOMContentLoaded', aplicarGuardado);
  }
  // Espacio de este TV: ?espacio=matriz|menor|general|ed… (se recuerda en el equipo). '' = general (todo)
  function espacioTv() {
    const KEY = 'cmch_espacio';
    const valido = v => {
      if (ESPACIOS[v]) return v;
      // edificio nuevo que este equipo aún no conoce: se acepta y su nombre llega con los datos
      if (/^ed[\w-]+$/.test(v || '')) { ESPACIOS[v] = { nombre: '🏢 Edificio', corto: 'Edificio', grupos: [v], extra: true }; return v; }
      return '';
    };
    const q = new URLSearchParams(location.search).get('espacio');
    if (q !== null) {
      const v = valido(q);
      try { localStorage.setItem(KEY, v); } catch (e) {}
      return v;
    }
    let v = '';
    try { v = localStorage.getItem(KEY) || ''; } catch (e) {}
    return valido(v);
  }
  // Solo lo publicado para todos o para el espacio de este TV (el TV General muestra todo)
  const paraEspacio = (lista, esp) => (lista || []).filter(x => !esp || !x.espacio || x.espacio === esp);
  const leerJSON = (s, def) => { try { const v = JSON.parse(s); return v && typeof v === 'object' ? v : def; } catch (e) { return def; } };
  // lista de reuniones guardadas (acepta también la versión anterior, de una sola reunión)
  function reuniones(aj) {
    const lista = leerJSON(aj.reuniones, null);
    if (Array.isArray(lista)) return lista;
    const una = leerJSON(aj.reunion, null);
    return una && una.cursos ? [Object.assign({ id: 'r1', nombre: 'Reunión' }, una)] : [];
  }
  // El tablero de salas se muestra: en el horario Desde/Hasta si se indicó; si no, todo el día de la reunión
  // (campo "fecha"); y si no tiene fecha ni horario, mientras esté activada.
  const estaVigente = (r, ahora) => {
    if (r.activo !== 'si') return false;
    if (r.desde || r.hasta) return (!r.desde || Date.parse(r.desde) <= ahora) && (!r.hasta || Date.parse(r.hasta) >= ahora);
    return r.fecha ? diasHasta(r.fecha) === 0 : true;
  };
  // Grupo de reunión → edificio donde está (Prebásica está en el Edificio Matriz)
  const espacioDeGrupo = g => Object.keys(ESPACIOS).find(k => ESPACIOS[k].grupos.includes(g)) || '';
  // Cursos de un grupo en pocas palabras: "Pre-Kínder y Kínder", "1° a 4° Básico", "5° a 8° Básico · 1° a 4° Medio"
  function resumenCursos(cursos) {
    const pre = new Set();
    const basico = [];
    const medio = [];
    const otros = new Set();
    cursos.forEach(c => {
      const n = String(c.curso || '').trim();
      if (/pre.?k/i.test(n)) pre.add('Pre-Kínder');
      else if (/k[ií]nder/i.test(n)) pre.add('Kínder');
      else {
        // "5° Básico A", "1° Medio B" o simplemente "5° A" (sin la palabra, se entiende Básico)
        const m = n.match(/^(\d+)\s*°?\s*(b[áa]sico|medio)?/i);
        if (m) (m[2] && /^m/i.test(m[2]) ? medio : basico).push(+m[1]);
        else if (n) otros.add(n);
      }
    });
    const rango = (a, nombre) => {
      if (!a.length) return '';
      const mn = Math.min(...a), mx = Math.max(...a);
      return mn === mx ? `${mn}° ${nombre}` : `${mn}° a ${mx}° ${nombre}`;
    };
    const ordenPre = ['Pre-Kínder', 'Kínder'].filter(x => pre.has(x));
    return [ordenPre.join(' y '), rango(basico, 'Básico'), rango(medio, 'Medio'), ...otros].filter(Boolean).join(' · ');
  }
  // Próximas reuniones (activadas, con fecha de hoy en adelante y que aún no muestran sus salas):
  // [{ id, titulo, fecha, grupos: [{ grupo, cursos (resumen), espacio, hora }] }]
  function proximasReuniones(aj) {
    const ahora = Date.now();
    return reuniones(aj)
      .filter(r => r.activo === 'si' && r.fecha && diasHasta(r.fecha) >= 0 && !estaVigente(r, ahora))
      .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)))
      .map(r => Object.assign({}, r, {
        grupos: Object.keys(EDIFICIOS).map(g => {
          const conReunion = (r.cursos || []).filter(c => c.curso && c.edificio === g && !c.estado);
          const texto = ((r.resumen || {})[g] || '').trim() || resumenCursos(conReunion);
          return { grupo: g, cursos: texto, espacio: espacioDeGrupo(g), hora: (r.horas || {})[g] || '' };
        }).filter(x => x.cursos),
      }))
      .filter(r => r.grupos.length);
  }
  // La reunión que se muestra ahora (la primera activa dentro de su horario), con el piso de cada sala
  // Lámina fija: Reunión de apoderados de diciembre (solo el 10 de diciembre de 2026), Edificio Matriz.
  // Se muestra con el mismo tablero de salas; si en Admin hay otra reunión vigente, esa tiene prioridad.
  const REUNION_FIJA = {
    id: 'fija-2026-12-10', nombre: 'Reunión de diciembre', activo: 'si', fecha: '2026-12-10',
    titulo: 'Diciembre · 5° a 8° Básico',
    cursos: [['5° Básico A', 6], ['5° Básico B', 4], ['6° Básico A', 3], ['6° Básico B', 7],
      ['7° Básico A', 8], ['7° Básico B', 9], ['8° Básico A', 5], ['8° Básico B', 10]]
      .map(([curso, sala]) => ({ curso, edificio: 'matriz', sala: String(sala), estado: '', piso: sala <= 5 ? 1 : 2 })),
  };
  function reunion(aj) {
    const salas = leerJSON(aj.salas, []);
    const r = reuniones(aj).find(x => estaVigente(x, Date.now()))
      || (estaVigente(REUNION_FIJA, Date.now()) ? REUNION_FIJA : {});
    const cursos = (r.cursos || []).filter(c => c && c.curso).map(c => {
      const s = salas.find(x => x.edificio === c.edificio && String(x.sala) === String(c.sala));
      return Object.assign({}, c, { piso: c.piso || (s ? s.piso : '') });
    });
    return Object.assign({}, r, { salas, cursos, vigente: !!r.activo });
  }
  // Reunión general previa (ej. en el gimnasio con una institución): "Gimnasio · 17:00 hrs · Charla … · con Carabineros"
  function textoPrevia(p) {
    if (!p || p.activa === '' || p.activa === 'no' || !(p.lugar || p.hora)) return '';
    return [p.lugar, p.hora ? p.hora + ' hrs' : '', p.tema, p.institucion ? 'con ' + p.institucion : ''].filter(Boolean).join(' · ');
  }
  // Reuniones generales de una reunión: puede haber varias (ej. una por ciclo), cada una "para" todos o un ciclo.
  // Devuelve [{ para, quien, texto, espacio }] (en el TV de un edificio, solo las que le corresponden)
  function previasDe(r, esp) {
    const lista = Array.isArray(r && r.previas) ? r.previas
      : r && r.previa && r.previa.activa === 'si' ? [Object.assign({ para: 'todos' }, r.previa)] : [];
    return lista.map(p => {
      const N = NIVELES[p.para];
      return { para: p.para || 'todos', quien: N ? N.corto : 'Todos los cursos', texto: textoPrevia(Object.assign({}, p, { activa: 'si' })),
        espacio: N ? espacioDeGrupo(N.edificio) : '' };
    }).filter(p => p.texto && (!esp || !p.espacio || p.espacio === esp));
  }

  // Cursos del colegio por ciclo y dónde tienen reunión (así no hay que escribirlos uno a uno en cada reunión)
  const NIVELES = {
    pre: { nombre: '🧸 Prebásica (Pre-Kínder y Kínder)', corto: 'Prebásica', edificio: 'prebasica', cursos: ['Pre-Kínder', 'Kínder'] },
    menor: { nombre: '🧒 Primer ciclo (1° a 4° Básico · Ciclo Menor)', corto: 'Primer ciclo', edificio: 'menor',
      cursos: [1, 2, 3, 4].flatMap(n => ['A', 'B'].map(l => `${n}° Básico ${l}`)) },
    basica: { nombre: '🏫 Segundo ciclo (5° a 8° Básico · Matriz)', corto: 'Segundo ciclo', edificio: 'matriz',
      cursos: [5, 6, 7, 8].flatMap(n => ['A', 'B'].map(l => `${n}° Básico ${l}`)) },
    media: { nombre: '🎓 Enseñanza Media (1° a 4° Medio · Matriz)', corto: 'Enseñanza Media', edificio: 'matriz',
      cursos: [1, 2, 3, 4].flatMap(n => ['A', 'B', 'C'].map(l => `${n}° Medio ${l}`)) },
  };

  // "12" → "Sala 12" · "Laboratorio" queda igual
  const nombreSala = s => (/^\d+\s*[A-Za-z]?$/.test(String(s).trim()) ? 'Sala ' + String(s).trim() : String(s || ''));

  // Teléfonos guardados en Ajustes: lista JSON [{tipo, nombre, numero}]
  // (acepta también el formato antiguo "Nombre: número" por línea)
  function contactos(valor) {
    const s = String(valor || '').trim();
    if (!s) return [];
    try {
      const lista = JSON.parse(s);
      if (Array.isArray(lista)) return lista.filter(t => t && t.numero);
    } catch (e) {}
    return s.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => {
      const k = l.indexOf(':');
      return k > 0
        ? { tipo: 'telefono', nombre: l.slice(0, k).trim(), numero: l.slice(k + 1).trim() }
        : { tipo: 'telefono', nombre: 'Contacto', numero: l };
    });
  }

  // Sitio web, Instagram y YouTube → { nombre, ico, url, texto, clase } para mostrar con QR
  function redes(aj) {
    const out = [];
    const web = String(aj.sitioWeb || '').trim();
    if (web) {
      const url = /^https?:\/\//i.test(web) ? web : 'https://' + web;
      out.push({ nombre: 'Sitio web', ico: '🌐', url, texto: url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), clase: 'r-web' });
    }
    const ig = String(aj.instagram || '').trim();
    if (ig) {
      const usuario = ig.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?].*$/, '');
      out.push({ nombre: 'Instagram', ico: '📸', url: 'https://www.instagram.com/' + usuario, texto: '@' + usuario, clase: 'r-ig' });
    }
    const yt = String(aj.youtube || '').trim();
    if (yt) {
      const url = /^https?:\/\//i.test(yt) ? yt : 'https://www.youtube.com/' + (yt.startsWith('@') ? yt : '@' + yt);
      const texto = (url.match(/youtube\.com\/(@[\w.-]+)/i) || [])[1] || 'YouTube';
      out.push({ nombre: 'YouTube', ico: '▶️', url, texto, clase: 'r-yt' });
    }
    return out;
  }

  // Video de una publicación de Educación: en el campo del enlace o pegado en el texto
  function enlaceVideo(n) {
    const id = youtubeId(n.url) || youtubeId(n.texto);
    return id ? 'https://www.youtube.com/watch?v=' + id : '';
  }

  // Texto sin enlaces pegados (para mostrarlo limpio en pantalla)
  function textoLimpio(n) {
    return String(n.texto || '').replace(/https?:\/\/\S+/g, '').trim();
  }

  // Carrusel: fotos y videos con su categoría (Actividades del colegio o 📚 Educación).
  // También incluye los videos publicados antes en la antigua sección Educación.
  function carrusel(data, perfil) {
    const ahora = Date.now();
    const fotos = API.para(data.fotos, perfil)
      // historias subidas a mano: se ven 24 h (campo "vence") y luego desaparecen
      .filter(f => !f.vence || Date.parse(f.vence) > ahora)
      .map(f => (f.vence ? Object.assign({}, f, { historia: true, fecha: new Date(Date.parse(f.vence) - 864e5).toISOString(), etiqueta: 'Recién publicado' }) : f))
      .map(f => (f.categoria === 'educacion' ? Object.assign({}, f, { etiqueta: '📚 Educación' }) : f));
    const antiguos = API.para(data.noticias, perfil)
      .filter(n => enlaceVideo(n))
      .map(n => ({ titulo: n.titulo, url: enlaceVideo(n), audio: n.audio, audioFunc: n.audioFunc, vecesAudio: n.vecesAudio, etiqueta: '📚 Educación' }));
    // historias de Instagram vigentes (24 h): van primero, en ambas pantallas
    const historias = (data.historias || [])
      .filter(h => new Date(h.vence).getTime() > Date.now())
      .map(h => ({ titulo: 'Historia de Instagram', url: h.url, fecha: h.fecha, historia: true, etiqueta: 'Recién publicado' }));
    const resto = intercalarInstitucional(historias.concat(destacados(data, perfil), fotos, antiguos), data);
    const cumple = cumpleanosHoy(data, perfil);
    if (!cumple.length) return resto;
    // el saludo de cumpleaños aparece primero y se repite cada 4 publicaciones durante el día
    const out = cumple.slice();
    resto.forEach((f, k) => { out.push(f); if ((k + 1) % 4 === 0 && k < resto.length - 1) out.push(...cumple); });
    return out;
  }

  // ---------- 🏫 Misión, Visión, Sellos y "Conoce al equipo de gestión" (Admin → 🏫 Institucional) ----------
  // Aparecen "a veces": una después de cada N publicaciones, turnándose. **texto** = palabras destacadas.
  const INSTITUCIONAL = {
    vision: {
      lema: 'Formar personas para el siglo XXI',
      texto: 'Como comunidad, buscamos ser reconocidos como una institución **formadora de personas para el siglo XXI**, bajo un sistema educativo con **enfoque humanista** que les permita: cultivar la **autonomía**, el **respeto**, desarrollar **habilidades de orden superior**, participar activamente de procesos educativos, **artísticos y deportivos**, favoreciendo la **continuidad de estudios superiores**.',
    },
    mision: {
      lema: 'Educar para liderar la sociedad del futuro',
      texto: 'Somos una comunidad educativa de carácter **científico – humanista**, comprometida en el **respeto por el medioambiente**, el **entorno social** y los procesos formativos de nuestros/as estudiantes. Nuestro propósito es **educar a personas para el siglo XXI** bajo un enfoque humanista y los sellos de nuestro colegio, otorgándoles herramientas que les permita **adaptarse** a las diversas necesidades de la comunidad y **liderar la sociedad del futuro**.',
    },
    sellos: [
      { icono: '🎓', titulo: 'Camino a la educación superior', texto: 'Formación de personas para la continuidad de estudios superiores.' },
      { icono: '🧭', titulo: 'Autonomía y constancia', texto: 'Desarrollo de la autonomía, compromiso y constancia con los procesos educativos, en nuestros/as estudiantes.' },
      { icono: '🌱', titulo: 'Solidaridad y medioambiente', texto: 'Formación de personas solidarias y responsables tanto en aspectos sociales como medioambientales.' },
      { icono: '🎨', titulo: 'Deporte y arte', texto: 'Desarrollo de aprendizajes deportivos y artísticos, en nuestros/as estudiantes.' },
    ],
  };
  // lo guardado en Ajustes ("institucional" = { vision, mision, sellos, activo, cada }) o lo de arriba
  function institucional(aj) {
    const g = leerJSON(aj && aj.institucional, {});
    return {
      vision: Object.assign({}, INSTITUCIONAL.vision, g.vision || {}),
      mision: Object.assign({}, INSTITUCIONAL.mision, g.mision || {}),
      sellos: Array.isArray(g.sellos) && g.sellos.length ? g.sellos : INSTITUCIONAL.sellos,
      activo: g.activo !== 'no', equipo: g.equipo !== 'no',
      cada: Math.max(2, +g.cada || 5),
    };
  }
  // "**palabra**" → resaltado (con el texto ya escapado)
  const resaltar = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<mark>$1</mark>');
  function slidesInstitucionales(data) {
    const ins = institucional(ajustes(data));
    const out = [];
    if (ins.activo) {
      // los sellos van de a 2 por imagen (grandes, para leerlos desde lejos), seguidos uno tras otro
      const ss = ins.sellos.filter(s => s.titulo || s.texto);
      for (let k = 0; k < ss.length; k += 2) {
        out.push({ destacado: 'sellos', titulo: 'Sellos ' + k, texto: JSON.stringify(ss.slice(k, k + 2)), url: '',
          sellos: ss.slice(k, k + 2).map((s, j) => Object.assign({ n: k + j }, s)) });
      }
      ['vision', 'mision'].forEach(k => { if (ins[k].texto) out.push({ destacado: 'inst', clave: k, titulo: ins[k].lema, texto: ins[k].texto, url: '' }); });
    }
    if (ins.equipo) {
      // el equipo de gestión, de a 4 por imagen, en el orden elegido
      const eq = (data.equipo || []).filter(p => p.nombre)
        .sort((a, b) => (+a.orden || 999) - (+b.orden || 999));
      for (let k = 0; k < eq.length; k += 4) {
        const ps = eq.slice(k, k + 4);
        out.push({ destacado: 'equipo', titulo: 'Equipo', texto: ps.map(p => p.nombre + p.cargo + p.url).join('|'), url: '',
          personas: ps.map(p => ({ nombre: p.nombre, cargo: p.cargo, url: p.url })) });
      }
    }
    return { lista: out, cada: ins.cada };
  }
  // una institucional después de cada N publicaciones, turnándose (si hay pocas publicaciones, van todas al final)
  function intercalarInstitucional(resto, data) {
    const { lista, cada } = slidesInstitucionales(data);
    if (!lista.length) return resto;
    if (resto.length < cada) return resto.concat(lista);
    // las de sellos van seguidas (1-2 y 3-4), como un solo bloque
    const bloques = [];
    lista.forEach(s => {
      const ult = bloques[bloques.length - 1];
      if (ult && s.destacado === 'sellos' && ult[0].destacado === 'sellos') ult.push(s); else bloques.push([s]);
    });
    const out = [];
    let j = 0;
    resto.forEach((f, k) => { out.push(f); if ((k + 1) % cada === 0) out.push(...bloques[j++ % bloques.length]); });
    // que todas alcancen a aparecer en cada vuelta
    while (j < bloques.length) out.push(...bloques[j++]);
    return out;
  }

  // 🎂 Cumpleaños de funcionarios/as (Admin → 🎂 Cumpleaños): el mismo día (el año no importa) aparece un saludo
  // en la pantalla Funcionarios, primero en el carrusel. Si cumplen varios el mismo día, pasan de a 3.
  const MENSAJE_CUMPLE = '¡Te deseamos un día lleno de alegría! Con cariño, tu comunidad del Colegio Marina de Chile 💙';
  function cumpleanosHoy(data, perfil) {
    if (perfil !== 'funcionarios') return [];
    const n = new Date();
    const hoy = String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    const lista = (data.cumpleanos || []).filter(c => c.nombre && String(c.fecha || '').slice(5, 10) === hoy);
    const slides = [];
    for (let k = 0; k < lista.length; k += 3) {
      const ps = lista.slice(k, k + 3);
      slides.push({ destacado: 'cumple', titulo: ps.map(p => p.nombre).join(', '), texto: ps.map(p => p.mensaje).join('|'), url: '',
        personas: ps.map(p => ({ nombre: p.nombre, cargo: p.cargo, mensaje: String(p.mensaje || '').trim() || MENSAJE_CUMPLE })) });
    }
    return slides;
  }

  // ⭐ Alumnos destacados: los subidos juntos (mismo "grupo") pasan de a 3 por diapositiva.
  // 🏆 Cursos destacados: uno por diapositiva. Se dejan de mostrar después de "vence" (si se indicó).
  const TIPOS_DEST = { alumno: '⭐ Alumnos/as destacados/as', apoderado: '💙 Apoderados/as destacados/as', funcionario: '🏅 Funcionarios/as destacados/as' };
  // posición del curso en el colegio (Pre-Kínder primero, 4° Medio al final) para ordenar
  const ordenCurso = c => {
    const todos = Object.values(NIVELES).flatMap(n => n.cursos);
    const i = todos.findIndex(x => String(c || '').includes(x));
    return i < 0 ? 999 : i;
  };
  function destacados(data, perfil) {
    const hoy = new Date().toISOString().slice(0, 10);
    const lista = API.para(data.destacados, perfil).filter(d => !d.vence || String(d.vence) >= hoy);
    const slides = [];
    // alumnos/as, apoderados/as y funcionarios/as: cada grupo pasa de a 3 (ordenados por curso)
    Object.entries(TIPOS_DEST).forEach(([tipo, sello]) => {
      const g = lista.filter(d => (d.tipo || 'alumno') === tipo)
        .sort((a, b) => ordenCurso(a.curso) - ordenCurso(b.curso));
      for (let k = 0; k < g.length; k += 3) {
        const personas = g.slice(k, k + 3);
        // si todos comparten el motivo, va una vez arriba (como título)
        const mismo = personas.every(p => p.motivo === personas[0].motivo) && personas.length > 1 ? personas[0].motivo : '';
        slides.push({ destacado: 'alumnos', sello, titulo: mismo, url: personas.map(p => p.url).join(' '),
          texto: personas.map(p => p.nombre + p.curso + p.motivo).join('|'),
          personas: personas.map(p => ({ nombre: p.nombre, curso: p.curso, motivo: mismo ? '' : p.motivo, url: p.url })) });
      }
    });
    lista.filter(d => d.tipo === 'curso').forEach(d =>
      slides.push({ destacado: 'curso', sello: '🏆 Curso destacado', titulo: d.curso || d.nombre, texto: d.motivo, url: d.url }));
    // grupos o actividades destacadas de funcionarios/as y apoderados/as (una foto con varias personas)
    lista.filter(d => /^grupo_/.test(d.tipo)).forEach(d =>
      slides.push({ destacado: 'curso', sello: d.tipo === 'grupo_funcionario' ? '🏅 Funcionarios/as destacados/as' : '💙 Apoderados/as destacados/as',
        titulo: d.nombre, texto: d.motivo, url: d.url }));
    return slides;
  }

  // Miniatura de video para tarjetas de Educación
  function miniaturaVideo(url) {
    const id = youtubeId(url);
    return id ? `<div class="edu-thumb"><img src="https://img.youtube.com/vi/${id}/mqdefault.jpg" alt="">
      <span>▶ En el carrusel</span></div>` : '';
  }

  // ID de un enlace de YouTube (watch, youtu.be, shorts, live, embed) o null
  function youtubeId(url) {
    const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/);
    return m ? m[1] : null;
  }

  // Ruta de una publicación o reel de Instagram ("p/CODIGO" o "reel/CODIGO") o null
  function instagramRuta(url) {
    const m = String(url || '').match(/instagram\.com\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]+)/);
    return m ? (m[1] === 'p' ? 'p' : 'reel') + '/' + m[2] : null;
  }

  // "Hace 3 h" desde una fecha ISO (historias de Instagram)
  function haceCuanto(iso) {
    const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    return min < 60 ? `Hace ${min || 1} min` : `Hace ${Math.round(min / 60)} h`;
  }

  window.UI = { MESES, parseFecha, diasHasta, esc, header, startClock, renderTicker, autoData, backToHome, gallery, youtubeId, instagramRuta, sonidoPermitido, pedirSonido, autoScroll, carrusel, miniaturaVideo, enlaceVideo, textoLimpio, ajustes, reunion, reuniones, estaVigente, proximasReuniones, resumenCursos, espacioDeGrupo, leerJSON, EDIFICIOS, ESPACIOS, espacioTv, paraEspacio, nombreSala, textoPrevia, previasDe, NIVELES, destacados, institucional, INSIGNIAS_BASE, ajustarTextos, melodiaCumple, TEMAS, FONDOS, IMG_DEF, coloresTema, aplicarTema, temaDePerfil, avisoHoy, estadoHoy, yaPaso, minutosDelDia, ICONOS, icono, contactos, redes };
})();
