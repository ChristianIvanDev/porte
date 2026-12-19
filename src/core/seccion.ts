/** Agrupa los hallazgos por la parte del documento donde están. */
import type { Hallazgo, Resultado } from './tipos';

export const SECCIONES = [
  'Comprobante',
  'Datos generales',
  'Ubicaciones',
  'Mercancías',
  'Autotransporte',
  'Transporte marítimo',
  'Transporte aéreo',
  'Transporte ferroviario',
  'Figuras del transporte',
] as const;
export type Seccion = (typeof SECCIONES)[number];

export function seccion(ruta: string): Seccion {
  if (ruta.startsWith('Comprobante')) return 'Comprobante';
  const partes = ruta.split('/').map((p) => p.replace(/\[\d+\]$/, ''));
  if (partes.includes('Autotransporte')) return 'Autotransporte';
  if (partes.includes('TransporteMaritimo')) return 'Transporte marítimo';
  if (partes.includes('TransporteAereo')) return 'Transporte aéreo';
  if (partes.includes('TransporteFerroviario')) return 'Transporte ferroviario';
  if (partes.includes('Ubicaciones')) return 'Ubicaciones';
  if (partes.includes('Mercancias')) return 'Mercancías';
  if (partes.includes('FiguraTransporte')) return 'Figuras del transporte';
  return 'Datos generales';
}

export function porSeccion(hs: Hallazgo[]): [Seccion, Hallazgo[]][] {
  const m = new Map<Seccion, Hallazgo[]>();
  for (const h of hs) {
    const s = seccion(h.ruta);
    m.set(s, [...(m.get(s) ?? []), h]);
  }
  return SECCIONES.filter((s) => m.has(s)).map((s) => [s, m.get(s)!]);
}

/** Ruta sin el prefijo CartaPorte/, más fácil de leer. */
export const rutaCorta = (ruta: string) => ruta.replace(/^CartaPorte\//, '');

export const errores = (r: Resultado) => r.hallazgos.filter((h) => h.nivel === 'error').length;
export const avisos = (r: Resultado) => r.hallazgos.filter((h) => h.nivel === 'aviso').length;

export interface Frecuente {
  codigo: string;
  archivos: number;
  ejemplo: Hallazgo;
}

/** Los errores que más se repiten entre archivos, por código (y por ruta para los del XSD). */
export function frecuentes(rs: Resultado[]): Frecuente[] {
  const m = new Map<string, { archivos: Set<string>; ejemplo: Hallazgo }>();
  for (const r of rs) {
    for (const h of r.hallazgos) {
      if (h.nivel !== 'error') continue;
      const clave = h.codigo === 'XSD' ? `XSD ${h.ruta.replace(/\[\d+\]/g, '')}` : h.codigo;
      const x = m.get(clave) ?? { archivos: new Set<string>(), ejemplo: h };
      x.archivos.add(r.archivo);
      m.set(clave, x);
    }
  }
  return [...m.values()]
    .map((x) => ({ codigo: x.ejemplo.codigo, archivos: x.archivos.size, ejemplo: x.ejemplo }))
    .sort((a, b) => b.archivos - a.archivos || a.codigo.localeCompare(b.codigo));
}
