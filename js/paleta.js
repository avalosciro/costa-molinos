/* =====================================================================
   PALETA SEGÚN LA HORA
   - Mañana:    desde que amanece hasta las 12 del mediodía
   - Atardecer: desde las 12 hasta que anochece
   - Noche:     desde que anochece hasta que amanece
   El amanecer y el anochecer se calculan con la posición real del sol
   en el pueblo (CONFIG.centro), para cada día del año. No usa internet.

   Para probar una paleta: agregá ?paleta=manana (o atardecer, o noche)
   al final de la dirección.
   Se carga en el <head> para que la página aparezca ya con sus colores.
   ===================================================================== */

const PALETAS = {
  manana:    { nombre: 'Mañana', fondo: '#E6E0C6' },
  atardecer: { nombre: 'Tarde',  fondo: '#DED1A7' },
  noche:     { nombre: 'Noche',  fondo: '#1B190F' },
};

/* Salida y puesta del sol (algoritmo de la NOAA, precisión de ~1-2 minutos) */
function horasDelSol(fecha, lat, lng) {
  const rad = Math.PI / 180;
  const inicioAnio = Date.UTC(fecha.getFullYear(), 0, 1);
  const hoyUTC = Date.UTC(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  const dia = Math.floor((hoyUTC - inicioAnio) / 86400000) + 1;
  const g = ((2 * Math.PI) / 365) * (dia - 1);

  const ecuacionTiempo = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const declinacion = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const cosH = Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(declinacion))
    - Math.tan(lat * rad) * Math.tan(declinacion);
  const h = Math.acos(Math.min(1, Math.max(-1, cosH))) / rad;

  const saleMin = 720 - 4 * (lng + h) - ecuacionTiempo;  // minutos desde la medianoche UTC
  const poneMin = 720 - 4 * (lng - h) - ecuacionTiempo;
  return { sale: new Date(hoyUTC + saleMin * 60000), pone: new Date(hoyUTC + poneMin * 60000) };
}

function paletaParaAhora(ahora = new Date()) {
  const deLaDireccion = new URLSearchParams(location.search).get('paleta');
  if (deLaDireccion && PALETAS[deLaDireccion]) return deLaDireccion;
  if (typeof CONFIG !== 'undefined' && PALETAS[CONFIG.paleta]) return CONFIG.paleta;

  const [lat, lng] = (typeof CONFIG !== 'undefined' && CONFIG.centro) || [-31.796, -64.5455];
  const { sale, pone } = horasDelSol(ahora, lat, lng);
  const MIN = 60000;
  // La noche empieza un rato después de que se pone el sol (cuando ya oscureció)
  if (ahora < sale.getTime() - 15 * MIN || ahora >= pone.getTime() + 25 * MIN) return 'noche';
  const mediodia = new Date(ahora);
  mediodia.setHours(12, 0, 0, 0);
  return ahora < mediodia ? 'manana' : 'atardecer';
}

function aplicarPaleta(nombre) {
  const html = document.documentElement;
  if (html.dataset.paleta === nombre) return false;
  html.dataset.paleta = nombre;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = PALETAS[nombre].fondo;
  return true;
}

aplicarPaleta(paletaParaAhora());
