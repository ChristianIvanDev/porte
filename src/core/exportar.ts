/** Reporte en CSV: una fila por hallazgo (o una por archivo sin hallazgos). */
import { seccion } from './seccion';
import type { Resultado } from './tipos';

const celda = (v: string) => {
  // Evita que Excel interprete el texto como fórmula.
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function csv(rs: Resultado[]): string {
  const filas = [['Archivo', 'IdCCP', 'Tipo', 'Estado', 'Nivel', 'Código', 'Sección', 'Ruta', 'Mensaje']];
  for (const r of rs) {
    const tipo = r.tipoComprobante === 'I' ? 'Ingreso' : r.tipoComprobante === 'T' ? 'Traslado' : '';
    if (r.falla) {
      filas.push([r.archivo, '', '', 'No se pudo leer', 'error', '', '', '', r.falla]);
      continue;
    }
    const hayErrores = r.hallazgos.some((h) => h.nivel === 'error');
    const estado = hayErrores ? 'Con errores' : 'Sin errores';
    if (r.hallazgos.length === 0) filas.push([r.archivo, r.idCCP, tipo, estado, '', '', '', '', '']);
    for (const h of r.hallazgos) filas.push([r.archivo, r.idCCP, tipo, estado, h.nivel, h.codigo, seccion(h.ruta), h.ruta, h.mensaje]);
  }
  return '\uFEFF' + filas.map((f) => f.map(celda).join(',')).join('\r\n') + '\r\n';
}
