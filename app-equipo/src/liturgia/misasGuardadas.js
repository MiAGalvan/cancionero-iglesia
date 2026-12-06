// Lógica pura (sin pantalla ni base de datos) de "Misas guardadas": cómo se
// nombra cada lista con su fecha, cómo se agrupan por mes, a qué fecha
// conviene copiarla y cómo se resume lo que tiene. Vive aparte para poder
// probarla sin abrir la app.
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

// Siempre al mediodía local: así no se corre de día por husos horarios.
function aFecha(fechaIso) {
  return new Date(`${fechaIso}T12:00:00`);
}

function aIso(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// "Domingo 29/11 · 12 hs" (con horario) o "Domingo 29/11" (sin). Es lo que
// permite reconocer de qué fecha es una lista de un vistazo.
export function tituloConFecha(fechaIso, hora) {
  const date = aFecha(fechaIso);
  const [, mes, dia] = fechaIso.split('-');
  const base = `${DIAS_SEMANA[date.getDay()]} ${dia}/${mes}`;
  return hora ? `${base} · ${hora} hs` : base;
}

// "Noviembre 2026"
export function nombreMes(fechaIso) {
  return `${MESES[aFecha(fechaIso).getMonth()]} ${fechaIso.slice(0, 4)}`;
}

// Agrupa las listas por mes, el más nuevo primero; adentro de cada mes, las
// más recientes arriba y, a igual fecha, el horario más temprano primero
// (12 hs antes que 19 hs) — igual que ya se ordenaba la lista plana.
// Devuelve [{ clave: '2026-11', nombre: 'Noviembre 2026', misas: [...] }].
export function agruparPorMes(misas) {
  const ordenadas = [...misas].sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
    return (a.hora || '').localeCompare(b.hora || '');
  });
  const grupos = [];
  for (const misa of ordenadas) {
    const clave = misa.fecha.slice(0, 7);
    let grupo = grupos[grupos.length - 1];
    if (!grupo || grupo.clave !== clave) {
      grupo = { clave, nombre: nombreMes(misa.fecha), misas: [] };
      grupos.push(grupo);
    }
    grupo.misas.push(misa);
  }
  return grupos;
}

// La misma fecha de la semana siguiente (domingo → domingo), que es lo que
// casi siempre se quiere al copiar la lista de la semana pasada. Si esa
// fecha ya pasó (copiar una lista de hace meses), se va corriendo de a
// semanas hasta llegar a hoy o más adelante, siempre el mismo día de la
// semana.
export function proximaFechaMismoDia(fechaIso, hoyIso) {
  const date = aFecha(fechaIso);
  do {
    date.setDate(date.getDate() + 7);
  } while (aIso(date) < hoyIso);
  return aIso(date);
}

// Mes que se muestra abierto por defecto: el de hoy.
export function claveMes(fechaIso) {
  return fechaIso.slice(0, 7);
}

function aArray(valor) {
  return Array.isArray(valor) ? valor : valor ? [valor] : [];
}

// Cantidad de canciones elegidas en una lista (cuenta todas las carpetas).
export function contarCanciones(misa) {
  return Object.values(misa.items || {}).reduce((total, ids) => total + aArray(ids).length, 0);
}

// Texto corto para reconocer una lista por lo que se cantó: la primera
// canción de ENTRADA y la de SALIDA (si están) o, en su defecto, las primeras
// que haya. `titulos` es (songId) => título (o undefined si ya no existe).
// Devuelve '' si la lista está vacía.
export function resumenCanciones(misa, titulos, categoriasEnOrden) {
  const primera = (categoria) => {
    for (const id of aArray(misa.items?.[categoria])) {
      const titulo = titulos(id);
      if (titulo) return titulo;
    }
    return null;
  };
  const partes = [];
  const entrada = primera('ENTRADA');
  const salida = primera('SALIDA');
  if (entrada) partes.push(`Entrada: ${entrada}`);
  if (salida) partes.push(`Salida: ${salida}`);
  if (partes.length) return partes.join(' · ');
  // Sin entrada ni salida: las primeras canciones que haya, en orden litúrgico.
  const otros = [];
  for (const categoria of categoriasEnOrden) {
    const titulo = primera(categoria);
    if (titulo) otros.push(titulo);
    if (otros.length === 2) break;
  }
  return otros.join(' · ');
}
