// ============================================================
//  HORA CORRECTA DE CHILE, sin depender del reloj del televisor
// ------------------------------------------------------------
//  Muchos TV tienen el reloj o la zona horaria mal (ej. una hora atrasada
//  porque no aplican el horario de verano de Chile). Este archivo:
//   1. Toma la hora exacta del servidor de internet (encabezado "Date").
//   2. Calcula la hora oficial de Chile continental (America/Santiago)
//      con la regla vigente: horario de verano (UTC-3) desde el domingo
//      siguiente al primer sábado de septiembre hasta el domingo siguiente
//      al primer sábado de abril; el resto del año, UTC-4.
//   3. Ajusta Date para que TODA la app (reloj, "Hoy", horarios de reunión…)
//      use esa hora, sin importar cómo esté configurado el equipo.
//  Si Chile cambia la regla, se puede fijar en config.js: UTC_OFFSET_HORAS: -3
//  Debe cargarse ANTES que los demás archivos .js
// ============================================================
(function () {
  const RealDate = Date;
  const KEY = 'cmch_desfase_utc';
  // diferencia (ms) entre la hora UTC real y la del equipo; se recuerda por si no hay internet
  let desfase = 0;
  try { desfase = +localStorage.getItem(KEY) || 0; } catch (e) {}

  // domingo siguiente al primer sábado del mes (año, mes 0-11), a la hora UTC indicada
  function cambioHora(anio, mes, horaUtc) {
    const dia1 = new RealDate(RealDate.UTC(anio, mes, 1)).getUTCDay();
    const primerSabado = 1 + ((6 - dia1 + 7) % 7);
    return RealDate.UTC(anio, mes, primerSabado + 1, horaUtc);
  }
  // minutos respecto de UTC en Chile continental para un instante UTC (ms)
  function offsetChile(utc) {
    const fijo = window.APP_CONFIG && window.APP_CONFIG.UTC_OFFSET_HORAS;
    if (typeof fijo === 'number') return fijo * 60;
    const anio = new RealDate(utc).getUTCFullYear();
    // termina: sábado 24:00 (UTC-3) = domingo 03:00 UTC · comienza: sábado 24:00 (UTC-4) = domingo 04:00 UTC
    const fin = cambioHora(anio, 3, 3);
    const inicio = cambioHora(anio, 8, 4);
    return utc < fin || utc >= inicio ? -180 : -240;
  }
  // instante "desplazado": sus campos locales (getHours, toLocaleTimeString…) muestran la hora de Chile
  function ahora() {
    const utc = RealDate.now() + desfase;
    const offEquipo = -new RealDate(utc).getTimezoneOffset();
    return utc + (offsetChile(utc) - offEquipo) * 60000;
  }

  class DateChile extends RealDate {
    constructor(...a) {
      if (a.length) super(...a);
      else super(ahora());
    }
    static now() { return ahora(); }
  }
  window.Date = DateChile;
  window.HORA_CHILE = { ahora, offsetChile, desfase: () => desfase };

  // sincroniza con la hora del servidor (al abrir y cada 30 minutos)
  async function sincronizar() {
    try {
      const t0 = RealDate.now();
      const r = await fetch('version.json?hora=' + t0, { method: 'HEAD', cache: 'no-store' });
      const t1 = RealDate.now();
      const fecha = RealDate.parse(r.headers.get('Date') || '');
      if (!fecha) return;
      // el encabezado tiene precisión de 1 s: se suma medio segundo y la mitad del viaje
      desfase = fecha + 500 + (t1 - t0) / 2 - t1;
      try { localStorage.setItem(KEY, String(Math.round(desfase))); } catch (e) {}
    } catch (e) {}
  }
  sincronizar();
  setInterval(sincronizar, 30 * 60 * 1000);
})();
