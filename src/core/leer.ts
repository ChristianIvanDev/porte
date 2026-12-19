/** Lee el XML y encuentra el comprobante y su complemento Carta Porte. */
import type { Nodo } from './tipos';

export const NS_CP = 'http://www.sat.gob.mx/CartaPorte31';
export const NS_CFDI = 'http://www.sat.gob.mx/cfd/4';
const NS_CFDI3 = 'http://www.sat.gob.mx/cfd/3';

/** Tamaño máximo de un archivo: una carta porte real pesa decenas de KB. */
export const MAX_BYTES = 10 * 1024 * 1024;

export interface Leido {
  comprobante: Nodo | null;
  /** Todos los CartaPorte 3.1 que hay en el archivo (debería ser uno). */
  cartas: Nodo[];
  /** Nombres de los demás complementos, para la regla de coexistencia. */
  complementos: string[];
  /** CartaPorte que está fuera del nodo Complemento. */
  fueraDeComplemento: boolean;
}

interface Analizador {
  parseFromString(s: string, tipo: string): Document;
}

function aNodo(el: Element, ruta: string): Nodo {
  const a: Record<string, string> = {};
  for (let i = 0; i < el.attributes.length; i++) {
    const at = el.attributes[i];
    if (at.name === 'xmlns' || at.name.startsWith('xmlns:') || at.namespaceURI === 'http://www.w3.org/2001/XMLSchema-instance') continue;
    a[at.localName ?? at.name] = at.value;
  }
  const hijos: Element[] = [];
  for (let c = el.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) hijos.push(c as Element);
  const cuenta = new Map<string, number>();
  for (const h of hijos) cuenta.set(h.localName, (cuenta.get(h.localName) ?? 0) + 1);
  const vistos = new Map<string, number>();
  const h = hijos.map((c) => {
    const i = (vistos.get(c.localName) ?? 0) + 1;
    vistos.set(c.localName, i);
    const nombre = (cuenta.get(c.localName) ?? 0) > 1 ? `${c.localName}[${i}]` : c.localName;
    return aNodo(c, ruta ? `${ruta}/${nombre}` : nombre);
  });
  return { n: el.localName, ns: el.namespaceURI ?? '', a, h, ruta };
}

function elementos(raiz: Element | Document): Element[] {
  const out: Element[] = [];
  const todos = raiz.getElementsByTagName('*');
  for (let i = 0; i < todos.length; i++) out.push(todos[i]);
  return out;
}

/** Devuelve lo leído o, si no se puede, un texto con el motivo. */
export function leer(texto: string, analizador: Analizador): Leido | string {
  if (texto.length > MAX_BYTES) return 'El archivo pasa de 10 MB; una carta porte no debería pesar tanto.';
  if (!texto.trim()) return 'El archivo está vacío.';
  if (/<!DOCTYPE/i.test(texto)) return 'El archivo trae una declaración DOCTYPE; un CFDI no la lleva y no se procesa por seguridad.';
  let doc: Document;
  try {
    doc = analizador.parseFromString(texto.replace(/^\uFEFF/, ''), 'application/xml');
  } catch (e) {
    return `No es un XML bien formado: ${(e as Error).message}`;
  }
  if (!doc.documentElement || doc.getElementsByTagName('parsererror').length > 0) {
    return 'No es un XML bien formado: revisa que no esté cortado y que las etiquetas cierren.';
  }
  const raiz = doc.documentElement;
  const todos = elementos(doc);
  const cartas = todos.filter((e) => e.localName === 'CartaPorte');
  const cartas31 = cartas.filter((e) => e.namespaceURI === NS_CP);
  if (cartas31.length === 0) {
    if (cartas.length > 0) {
      const v = cartas[0].getAttribute('Version') ?? '';
      return `El complemento es Carta Porte ${v || 'de otra versión'} (${cartas[0].namespaceURI}); Porte revisa la versión 3.1, la única vigente.`;
    }
    if (raiz.namespaceURI === NS_CFDI || raiz.namespaceURI === NS_CFDI3) return 'El comprobante no trae el complemento Carta Porte 3.1.';
    return 'No se encontró un CFDI ni un complemento Carta Porte 3.1 en este archivo.';
  }

  let comprobante: Nodo | null = null;
  let complementos: string[] = [];
  let fuera = false;
  if (raiz.localName === 'Comprobante') {
    if (raiz.namespaceURI !== NS_CFDI) {
      return raiz.namespaceURI === NS_CFDI3
        ? 'Es un CFDI 3.3; Carta Porte 3.1 solo se usa con CFDI 4.0.'
        : `El nodo Comprobante usa un espacio de nombres desconocido (${raiz.namespaceURI}).`;
    }
    comprobante = aNodo(raiz, 'Comprobante');
    const comp = comprobante.h.find((h) => h.n === 'Complemento');
    complementos = comp ? comp.h.filter((h) => !(h.n === 'CartaPorte' && h.ns === NS_CP)).map((h) => h.n) : [];
    fuera = cartas31.some((c) => !(c.parentNode as Element | null) || (c.parentNode as Element).localName !== 'Complemento');
  }
  return {
    comprobante,
    cartas: cartas31.map((c) => aNodo(c, 'CartaPorte')),
    complementos,
    fueraDeComplemento: fuera,
  };
}

// ---------- Ayudas para recorrer el árbol ----------

export const hijos = (n: Nodo | undefined | null, nombre: string): Nodo[] => (n ? n.h.filter((h) => h.n === nombre) : []);
export const hijo = (n: Nodo | undefined | null, nombre: string): Nodo | undefined => (n ? n.h.find((h) => h.n === nombre) : undefined);
/** Valor de un atributo; vacío si no viene. */
export const at = (n: Nodo | undefined | null, nombre: string): string => (n && nombre in n.a ? n.a[nombre] : '');
export const tiene = (n: Nodo | undefined | null, nombre: string): boolean => !!n && nombre in n.a;
/** Baja por una ruta de nombres: camino(cp, 'Mercancias', 'Mercancia') → todos los Mercancia. */
export function camino(n: Nodo | undefined | null, ...nombres: string[]): Nodo[] {
  let actual: Nodo[] = n ? [n] : [];
  for (const nom of nombres) actual = actual.flatMap((x) => hijos(x, nom));
  return actual;
}
