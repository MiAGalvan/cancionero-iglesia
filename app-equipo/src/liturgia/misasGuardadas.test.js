// Correr con: node src/liturgia/misasGuardadas.test.js
import {
  tituloConFecha,
  nombreMes,
  agruparPorMes,
  proximaFechaMismoDia,
  contarCanciones,
  resumenCanciones,
} from './misasGuardadas.js';

let failures = 0;
function check(condition, label, detalle = '') {
  if (condition) {
    console.log(`PASS: ${label}`);
  } else {
    failures++;
    console.log(`FAIL: ${label}${detalle ? `\n  ${detalle}` : ''}`);
  }
}

// 2026-11-29 es domingo; 2026-11-28 sábado.
check(tituloConFecha('2026-11-29', '12:00') === 'Domingo 29/11 · 12:00 hs', 'título con fecha, día y horario', tituloConFecha('2026-11-29', '12:00'));
check(tituloConFecha('2026-11-28', '19:00') === 'Sábado 28/11 · 19:00 hs', 'sábado a la tarde');
check(tituloConFecha('2026-11-29', '') === 'Domingo 29/11', 'sin horario, solo día y fecha');
check(nombreMes('2026-11-29') === 'Noviembre 2026', 'nombre del mes con año');
check(nombreMes('2027-01-03') === 'Enero 2027', 'enero del año siguiente');

const misas = [
  { fecha: '2026-11-22', hora: '19:00' },
  { fecha: '2026-12-06', hora: '12:00' },
  { fecha: '2026-11-29', hora: '19:00' },
  { fecha: '2026-11-29', hora: '12:00' },
  { fecha: '2026-12-05', hora: '19:00' },
  { fecha: '2025-12-07', hora: '12:00' },
];
const grupos = agruparPorMes(misas);
check(grupos.map((g) => g.clave).join() === '2026-12,2026-11,2025-12', 'meses del más nuevo al más viejo (y el mismo mes de otro año va aparte)', grupos.map((g) => g.clave).join());
check(grupos[0].nombre === 'Diciembre 2026', 'nombre del primer grupo');
check(
  grupos[0].misas.map((m) => `${m.fecha} ${m.hora}`).join() === '2026-12-06 12:00,2026-12-05 19:00',
  'dentro del mes, la fecha más nueva arriba'
);
check(
  grupos[1].misas.map((m) => `${m.fecha} ${m.hora}`).join() === '2026-11-29 12:00,2026-11-29 19:00,2026-11-22 19:00',
  'misma fecha: 12 hs antes que 19 hs',
  grupos[1].misas.map((m) => `${m.fecha} ${m.hora}`).join()
);
check(agruparPorMes([]).length === 0, 'sin listas, sin grupos');
check(misas[0].fecha === '2026-11-22', 'agrupar no reordena el arreglo original');

check(proximaFechaMismoDia('2026-11-29', '2026-12-01') === '2026-12-06', 'domingo pasado → domingo que viene');
check(proximaFechaMismoDia('2026-11-29', '2026-12-06') === '2026-12-06', 'si hoy es ese domingo, se queda en hoy');
check(proximaFechaMismoDia('2026-10-04', '2026-12-01') === '2026-12-06', 'lista vieja: salta de a semanas hasta la próxima fecha');
check(proximaFechaMismoDia('2026-12-27', '2026-12-01') === '2027-01-03', 'cruza fin de año');
check(proximaFechaMismoDia('2026-12-06', '2026-12-01') === '2026-12-13', 'lista futura: la semana siguiente');

const misa = { items: { ENTRADA: [1, 2], COMUNIÓN: 3, SALIDA: [4], OFERTORIO: [] } };
check(contarCanciones(misa) === 4, 'cuenta canciones (arrays y valor suelto)');
check(contarCanciones({ items: {} }) === 0, 'lista vacía: 0');
const titulos = (id) => ({ 1: 'Pueblo de Reyes', 2: 'Otra', 3: 'Pan de vida', 4: 'Madre' })[id];
const orden = ['ENTRADA', 'OFERTORIO', 'COMUNIÓN', 'SALIDA'];
check(resumenCanciones(misa, titulos, orden) === 'Entrada: Pueblo de Reyes · Salida: Madre', 'resumen: primera de entrada y de salida', resumenCanciones(misa, titulos, orden));
check(
  resumenCanciones({ items: { COMUNIÓN: [3], OFERTORIO: [2] } }, titulos, orden) === 'Otra · Pan de vida',
  'sin entrada ni salida: las primeras en orden litúrgico'
);
check(resumenCanciones({ items: { ENTRADA: [99] } }, titulos, orden) === '', 'canción que ya no existe: no rompe');
check(resumenCanciones({ items: {} }, titulos, orden) === '', 'lista vacía: sin resumen');

if (failures) {
  console.log(`\n${failures} test(s) fallaron`);
  process.exit(1);
}
console.log('\nTodos los tests pasaron');
