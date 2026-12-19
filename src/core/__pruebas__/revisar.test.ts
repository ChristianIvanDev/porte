import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DOMParser } from '@xmldom/xmldom';
import { revisar } from '../revisar';
import { revisarValor } from '../estructura';
import { cargarGrandes, desdeDeltas, existe, peligroDe } from '../catalogo';

const analizador = new DOMParser({ onError: () => {} }) as unknown as { parseFromString(s: string, t: string): Document };
const ejemplo = (n: string) => readFileSync(join(__dirname, '../../../public/ejemplos', n), 'utf8');
const HOY = new Date('2026-12-19T12:00:00');
const probar = (texto: string, nombre = 'prueba.xml') => revisar(nombre, texto, analizador, HOY);
const codigos = (hs: { codigo: string; nivel: string }[]) => [...new Set(hs.filter((h) => h.nivel === 'error').map((h) => h.codigo))].sort();

describe('ejemplos', () => {
  it('el traslado Monterrey–CDMX no tiene errores', async () => {
    const r = await probar(ejemplo('traslado-monterrey-cdmx.xml'));
    expect(r.falla).toBeUndefined();
    expect(r.hallazgos).toEqual([]);
    expect(r.tipoComprobante).toBe('T');
    expect(r.modalidades).toEqual(['Autotransporte']);
    expect(r.distancia).toBe(875);
    expect(r.paradas.map((p) => p.tipo)).toEqual(['Origen', 'Destino', 'Destino']);
  });

  it('la importación por Laredo no tiene errores', async () => {
    const r = await probar(ejemplo('importacion-laredo.xml'));
    expect(r.hallazgos).toEqual([]);
    expect(r.internacional).toBe(true);
  });

  it('el flete con errores encuentra cada uno', async () => {
    const r = await probar(ejemplo('flete-con-errores.xml'));
    expect(codigos(r.hallazgos)).toEqual(['CP126', 'CP141', 'CP146', 'CP149', 'CP154', 'CP155', 'CP184', 'CP196', 'XSD']);
    const xsd = r.hallazgos.filter((h) => h.codigo === 'XSD');
    expect(xsd.map((h) => h.ruta).sort()).toEqual([
      'CartaPorte/@TranspInternac',
      'CartaPorte/Mercancias/Autotransporte/IdentificacionVehicular/@PlacaVM',
    ]);
    expect(xsd.find((h) => h.ruta.endsWith('TranspInternac'))?.mensaje).toContain('«Sí», con mayúscula y acento');
    expect(r.hallazgos.find((h) => h.codigo === 'CP126')?.mensaje).toContain('suman 225 km');
  });
});

describe('variantes del traslado', () => {
  const base = ejemplo('traslado-monterrey-cdmx.xml');

  it('sin figura de transporte', async () => {
    const r = await probar(base.replace(/<cartaporte31:FiguraTransporte>[\s\S]*<\/cartaporte31:FiguraTransporte>/, ''));
    expect(codigos(r.hallazgos)).toEqual(['CP193']);
  });

  it('traslado con moneda y RFC de receptor distintos', async () => {
    const r = await probar(base.replace('Moneda="XXX"', 'Moneda="MXN"').replace('<cfdi:Receptor Rfc="EKU9003173C9"', '<cfdi:Receptor Rfc="URE180429TM6"'));
    expect(codigos(r.hallazgos)).toEqual(['CP103', 'CP107']);
  });

  it('nodos fuera de orden y atributos inventados', async () => {
    const t = base
      .replace(/(<cartaporte31:Ubicaciones>[\s\S]*<\/cartaporte31:Ubicaciones>)\s*(<cartaporte31:Mercancias[\s\S]*<\/cartaporte31:Mercancias>)/, '$2$1')
      .replace('TranspInternac="No"', 'TranspInternac="No" Kilometros="875"');
    const r = await probar(t);
    const msg = r.hallazgos.map((h) => h.mensaje).join('\n');
    expect(msg).toContain('Ubicaciones va antes que Mercancias');
    expect(msg).toContain('no tiene un atributo «Kilometros»');
  });

  it('internacional sin régimen ni país', async () => {
    const r = await probar(base.replace('TranspInternac="No"', 'TranspInternac="Sí"'));
    expect(codigos(r.hallazgos)).toEqual(expect.arrayContaining(['CP116', 'CP119', 'CP121', 'CP123', 'CP170']));
  });

  it('el complemento suelto se revisa sin las reglas del comprobante', async () => {
    const solo = base.slice(base.indexOf('<cartaporte31:CartaPorte'), base.indexOf('</cartaporte31:CartaPorte>') + '</cartaporte31:CartaPorte>'.length)
      .replace('<cartaporte31:CartaPorte ', '<cartaporte31:CartaPorte xmlns:cartaporte31="http://www.sat.gob.mx/CartaPorte31" ');
    const r = await probar(solo);
    expect(codigos(r.hallazgos)).toEqual([]);
    expect(r.hallazgos[0].nivel).toBe('aviso');
  });

  it('un pedimento con año futuro', async () => {
    const r = await probar(ejemplo('importacion-laredo.xml').replace('26  24  3954', '29  24  3954'));
    expect(codigos(r.hallazgos)).toEqual(['CP174']);
  });
});

describe('archivos que no se pueden revisar', () => {
  it('Carta Porte 3.0', async () => {
    const r = await probar('<cartaporte30:CartaPorte xmlns:cartaporte30="http://www.sat.gob.mx/CartaPorte30" Version="3.0"/>');
    expect(r.falla).toContain('Carta Porte 3.0');
  });
  it('XML roto', async () => {
    expect((await probar('<cfdi:Comprobante')).falla).toBeTruthy();
  });
  it('DOCTYPE', async () => {
    expect((await probar('<!DOCTYPE x [<!ENTITY a "b">]><x/>')).falla).toContain('DOCTYPE');
  });
  it('CFDI sin complemento', async () => {
    expect((await probar('<cfdi:Comprobante xmlns:cfdi="http://www.sat.gob.mx/cfd/4" Version="4.0"/>')).falla).toContain('no trae el complemento');
  });
});

describe('valores', () => {
  it('decimales, enteros y patrones', () => {
    expect(revisarValor('1.2345', { b: 'decimal', f: 3 })).toContain('4 decimales');
    expect(revisarValor('1.2300', { b: 'decimal', f: 3 })).toBeNull();
    expect(revisarValor('1,200', { b: 'decimal' })).toContain('no es un número');
    expect(revisarValor('0', { b: 'decimal', lo: 0.001 })).toContain('menor que el mínimo');
    expect(revisarValor('', { b: 'string' })).toContain('vacío');
    expect(revisarValor('Si', { b: 'string', e: ['Sí', 'No'] })).toContain('acento');
    const pedimento = { b: 'string', mx: 21, p: '[0-9]{2}  [0-9]{2}  [0-9]{4}  [0-9]{7}' };
    expect(revisarValor('26  24  3954  6000123', pedimento)).toBeNull();
    expect(revisarValor('26 24 3954 6000123', pedimento)).toContain('dos espacios');
  });

  it('catálogos', async () => {
    await cargarGrandes();
    expect(desdeDeltas('a,1,z')).toEqual(new Set([10, 11, 46]));
    expect(existe('c_ClaveProdServCP', '43211507')).toBe(true);
    expect(existe('c_ClaveProdServCP', '4321150')).toBe(false);
    expect(existe('c_CodigoPostal', '06000')).toBe(true);
    expect(existe('c_Pais', 'MEX')).toBe(true);
    expect(peligroDe('12131500')).toBe('1');
    expect(peligroDe('43211507')).toBe('0');
  });
});
