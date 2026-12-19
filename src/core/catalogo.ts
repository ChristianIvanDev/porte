/**
 * Acceso a los catálogos del SAT. Los chicos vienen con la página; los grandes (productos,
 * fracciones, códigos postales, estaciones…) se cargan aparte con `cargarGrandes()`, la primera
 * vez que se revisa un archivo.
 */
import { CATALOGOS, ESTADOS_MEX, LOCALIDADES, MUNICIPIOS } from '../datos/catalogos';

interface Grandes {
  prodServ: Set<number>;
  peligroSi: Set<string>;
  peligroOpcional: Set<string>;
  materialPeligroso: Set<string>;
  estaciones: Set<string>;
  /** clave → [clave de transporte, nombre, nacionalidad] */
  estacionesDatos: Record<string, string[]>;
  claveUnidad: Set<string>;
  fracciones: Set<number>;
  fraccionesOtras: Set<string>;
  codigosPostales: Set<number>;
}

let grandes: Grandes | null = null;

/** Lista codificada como diferencias en base 36 → conjunto de números. */
export function desdeDeltas(s: string): Set<number> {
  const out = new Set<number>();
  let n = 0;
  for (const d of s.split(',')) {
    if (!d) continue;
    n += parseInt(d, 36);
    out.add(n);
  }
  return out;
}

const palabras = (s: string) => new Set(s.split(' ').filter(Boolean));

export async function cargarGrandes(): Promise<void> {
  if (grandes) return;
  const { GRANDES: g } = await import('../datos/grandes');
  grandes = {
    prodServ: desdeDeltas(g.prodServ),
    peligroSi: palabras(g.peligroSi),
    peligroOpcional: palabras(g.peligroOpcional),
    materialPeligroso: palabras(g.materialPeligroso),
    estaciones: palabras(g.estaciones),
    estacionesDatos: g.estacionesDatos as Record<string, string[]>,
    claveUnidad: palabras(g.claveUnidad),
    fracciones: desdeDeltas(g.fracciones),
    fraccionesOtras: palabras(g.fraccionesOtras),
    codigosPostales: desdeDeltas(g.codigosPostales),
  };
}

function g(): Grandes {
  if (!grandes) throw new Error('Faltan los catálogos grandes: llama a cargarGrandes() antes de revisar.');
  return grandes;
}

const numerico = (v: string, largo: number) => v.length === largo && /^\d+$/.test(v);

/** ¿La clave existe en el catálogo? */
export function existe(catalogo: string, clave: string): boolean {
  switch (catalogo) {
    case 'c_ClaveProdServCP':
      return numerico(clave, 8) && g().prodServ.has(Number(clave));
    case 'c_FraccionArancelaria':
      return (numerico(clave, 8) && g().fracciones.has(Number(clave))) || g().fraccionesOtras.has(clave);
    case 'c_MaterialPeligroso':
      return g().materialPeligroso.has(clave);
    case 'c_Estaciones':
      return g().estaciones.has(clave);
    case 'c_ClaveUnidad':
      return g().claveUnidad.has(clave);
    case 'c_CodigoPostal':
      return numerico(clave, 5) && g().codigosPostales.has(Number(clave));
    default: {
      const c = CATALOGOS[catalogo];
      if (!c) throw new Error(`Catálogo desconocido: ${catalogo}`);
      return Object.prototype.hasOwnProperty.call(c, clave);
    }
  }
}

/** Descripción y columnas extra de un catálogo chico. */
export function fila(catalogo: string, clave: string): string[] | undefined {
  const c = CATALOGOS[catalogo];
  return c && Object.prototype.hasOwnProperty.call(c, clave) ? c[clave] : undefined;
}

export const descripcion = (catalogo: string, clave: string) => fila(catalogo, clave)?.[0] ?? '';

/** «0», «1» o «0,1»: si la clave de producto obliga a declarar material peligroso. */
export function peligroDe(clave: string): '0' | '1' | '0,1' {
  if (g().peligroSi.has(clave)) return '1';
  if (g().peligroOpcional.has(clave)) return '0,1';
  return '0';
}

/** Datos de una estación: transporte, nombre y nacionalidad. Las claves viejas no los tienen. */
export function estacion(clave: string): { transporte: string; nombre: string; extranjera: boolean } | undefined {
  const d = g().estacionesDatos[clave];
  return d ? { transporte: d[0], nombre: d[1], extranjera: d[2] === 'Extranjera' } : undefined;
}

const LOC = new Set(LOCALIDADES);
const EDO_MEX = new Set(ESTADOS_MEX);


export const municipioDe = (estado: string, clave: string) => Object.prototype.hasOwnProperty.call(MUNICIPIOS, `${estado}|${clave}`);
export const nombreMunicipio = (estado: string, clave: string) => (municipioDe(estado, clave) ? MUNICIPIOS[`${estado}|${clave}`] : '');
export const localidadDe = (estado: string, clave: string) => LOC.has(`${estado}|${clave}`);
export const estadoMexicano = (clave: string) => EDO_MEX.has(clave);
/** Estados de EUA y Canadá: el catálogo c_Estado sin los de México. */
export const estadoExtranjero = (clave: string) => existe('c_Estado', clave) && !EDO_MEX.has(clave);
