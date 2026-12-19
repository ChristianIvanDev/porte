/**
 * Revisión contra el esquema XSD del complemento: nodos permitidos y su orden, cuántas veces
 * aparecen, atributos obligatorios, patrones, longitudes, decimales y catálogos.
 */
import { ESQUEMA } from '../datos/esquema';
import { existe } from './catalogo';
import { NS_CP } from './leer';
import type { Atributo, Elemento, Hallazgo, Nodo, Tipo } from './tipos';

const regex = new Map<string, RegExp>();
function patron(p: string): RegExp {
  let r = regex.get(p);
  if (!r) {
    r = new RegExp(`^(?:${p})$`);
    regex.set(p, r);
  }
  return r;
}

const corto = (v: string) => (v.length > 60 ? `${v.slice(0, 57)}…` : v);
const colapsar = (v: string) => v.replace(/[\t\n\r ]+/g, ' ').trim();
const DECIMAL = /^[+-]?(\d+(\.\d*)?|\.\d+)$/;

/** Revisa un valor contra su tipo. Devuelve el problema o null. */
export function revisarValor(valor: string, t: Tipo): string | null {
  const v = t.ws === 'collapse' ? colapsar(valor) : valor;
  if (v === '') return 'viene vacío; si no aplica, se omite el atributo.';
  if (t.fijo !== undefined) return v === t.fijo ? null : `debe ser «${t.fijo}» y trae «${corto(v)}».`;
  if (t.e) {
    if (t.e.includes(v)) return null;
    const pista = t.e.includes('Sí') && /^s[ií]$/i.test(v) ? ' Ojo: se escribe «Sí», con mayúscula y acento.' : '';
    return `«${corto(v)}» no es un valor permitido; puede ser ${t.e.map((x) => `«${x}»`).join(' o ')}.${pista}`;
  }
  if (t.c) return existe(t.c, v) ? null : `«${corto(v)}» no está en el catálogo ${t.c} del SAT.`;

  const largo = [...v].length;
  if (t.l !== undefined && largo !== t.l) return `debe tener ${t.l} caracteres y tiene ${largo}.`;
  if (t.mn !== undefined && largo < t.mn) return `debe tener al menos ${t.mn} caracteres y tiene ${largo}.`;
  if (t.mx !== undefined && largo > t.mx) return `admite hasta ${t.mx} caracteres y tiene ${largo}.`;

  if (t.b === 'decimal' || t.b === 'int') {
    if (t.b === 'int' ? !/^[+-]?\d+$/.test(v) : !DECIMAL.test(v)) {
      return `«${corto(v)}» no es un número${t.b === 'int' ? ' entero' : ''} válido (sin comas ni símbolos; el punto es el separador decimal).`;
    }
    const n = Number(v);
    if (t.lo !== undefined && n < t.lo) return `${v} es menor que el mínimo permitido (${t.lo}).`;
    if (t.hi !== undefined && n > t.hi) return `${v} es mayor que el máximo permitido (${t.hi}).`;
    if (t.f !== undefined) {
      const dec = (v.split('.')[1] ?? '').replace(/0+$/, '');
      if (dec.length > t.f) return `${v} tiene ${dec.length} decimales; se admiten hasta ${t.f}.`;
    }
  }
  if (t.p && !patron(t.p).test(v)) return `«${corto(v)}» no tiene el formato que pide el SAT.${pistaFormato(t.p)}`;
  return null;
}

function pistaFormato(p: string): string {
  if (p.startsWith('[C]{3}')) return ' Debe ser «CCC» seguido de un UUID, p. ej. CCC12345-1234-1234-1234-123456789012.';
  if (p.includes('(OR|DE)')) return ' Debe ser OR o DE seguido de seis dígitos, p. ej. OR000001.';
  if (p.startsWith('OR[')) return ' Debe ser OR seguido de seis dígitos.';
  if (p.startsWith('DE[')) return ' Debe ser DE seguido de seis dígitos.';
  if (p.includes('T(([01]')) return ' Debe ser fecha y hora como AAAA-MM-DDThh:mm:ss.';
  if (p.startsWith('((19|20)') && !p.includes('T')) return ' Debe ser una fecha como AAAA-MM-DD.';
  if (p.includes('[A-Z&')) return ' Revisa el RFC: 12 caracteres para persona moral, 13 para persona física, en mayúsculas.';
  if (p.includes('[0-9]{2}  [0-9]{2}')) return ' El pedimento va como «AA  AA  PPPP  NNNNNNN»: 15 dígitos en cuatro grupos separados por dos espacios.';
  if (p.includes('(cm|plg)')) return ' Las dimensiones van como largo/ancho/alto y la unidad, p. ej. 120/80/150cm.';
  if (p.startsWith('IMO')) return ' Debe ser IMO seguido de siete dígitos.';
  if (p.includes('(?!.*')) return ' La placa lleva de 5 a 7 caracteres, sin espacios ni guiones.';
  return '';
}

function revisarNodo(n: Nodo, def: Elemento, out: Hallazgo[]) {
  const porNombre = new Map(def.a.map((a) => [a.n, a]));
  for (const [nombre, valor] of Object.entries(n.a)) {
    const a = porNombre.get(nombre);
    if (!a) {
      out.push({ codigo: 'XSD', nivel: 'error', ruta: `${n.ruta}/@${nombre}`, mensaje: `El nodo ${def.n} no tiene un atributo «${nombre}». Revisa mayúsculas y acentos del nombre.` });
      continue;
    }
    const p = revisarValor(valor, a.t);
    if (p) out.push({ codigo: 'XSD', nivel: 'error', ruta: `${n.ruta}/@${nombre}`, mensaje: `${nombre} ${p}` });
  }
  for (const a of def.a as Atributo[]) {
    if (a.r && !(a.n in n.a)) out.push({ codigo: 'XSD', nivel: 'error', ruta: `${n.ruta}/@${a.n}`, mensaje: `Falta ${a.n}, que es obligatorio en ${def.n}.` });
  }

  const orden = new Map(def.h.map((h, i) => [h.n, i]));
  const cuenta = new Map<string, number>();
  let ultimo = -1;
  let ultimoNombre = '';
  for (const h of n.h) {
    const i = orden.get(h.n);
    if (i === undefined || h.ns !== NS_CP) {
      out.push({
        codigo: 'XSD',
        nivel: 'error',
        ruta: h.ruta,
        mensaje: i === undefined ? `${def.n} no admite un nodo «${h.n}».` : `El nodo ${h.n} debe estar en el espacio de nombres de Carta Porte 3.1 (${NS_CP}).`,
      });
      continue;
    }
    if (i < ultimo) out.push({ codigo: 'XSD', nivel: 'error', ruta: h.ruta, mensaje: `El nodo ${h.n} va antes que ${ultimoNombre}; el esquema pide otro orden.` });
    else {
      ultimo = i;
      ultimoNombre = h.n;
    }
    cuenta.set(h.n, (cuenta.get(h.n) ?? 0) + 1);
    revisarNodo(h, def.h[i], out);
  }
  for (const h of def.h) {
    const c = cuenta.get(h.n) ?? 0;
    const ruta = n.ruta ? `${n.ruta}/${h.n}` : h.n;
    if (c < h.min) {
      out.push({
        codigo: 'XSD',
        nivel: 'error',
        ruta,
        mensaje: h.min === 1 ? `Falta el nodo ${h.n}, que es obligatorio en ${def.n}.` : `${def.n} necesita al menos ${h.min} nodos ${h.n} y trae ${c}.`,
      });
    }
    if (h.max !== -1 && c > h.max) out.push({ codigo: 'XSD', nivel: 'error', ruta, mensaje: `${def.n} admite como máximo ${h.max} ${h.max === 1 ? 'nodo' : 'nodos'} ${h.n} y trae ${c}.` });
  }
}

/** Revisa el nodo CartaPorte contra el XSD. */
export function revisarEstructura(cp: Nodo): Hallazgo[] {
  const out: Hallazgo[] = [];
  revisarNodo(cp, ESQUEMA, out);
  return out;
}
