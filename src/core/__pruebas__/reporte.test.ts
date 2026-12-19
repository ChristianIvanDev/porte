import { describe, expect, it } from 'vitest';
import { csv } from '../exportar';
import { frecuentes, porSeccion, seccion } from '../seccion';
import type { Resultado } from '../tipos';

const base: Resultado = {
  archivo: 'a.xml', idCCP: 'CCC1', version: '3.1', tipoComprobante: 'I', emisor: '', fecha: '', internacional: false,
  modalidades: ['Autotransporte'], paradas: [], distancia: null, peso: null, unidadPeso: '', mercancias: 1, hallazgos: [],
};

describe('secciones', () => {
  it('ubica cada ruta', () => {
    expect(seccion('Comprobante/@Moneda')).toBe('Comprobante');
    expect(seccion('CartaPorte/@TotalDistRec')).toBe('Datos generales');
    expect(seccion('CartaPorte/Ubicaciones/Ubicacion[2]/Domicilio/@Estado')).toBe('Ubicaciones');
    expect(seccion('CartaPorte/Mercancias/Autotransporte/Remolques')).toBe('Autotransporte');
    expect(seccion('CartaPorte/Mercancias/Mercancia[1]/@PesoEnKg')).toBe('Mercancías');
    expect(seccion('CartaPorte/FiguraTransporte/TiposFigura/@NumLicencia')).toBe('Figuras del transporte');
  });

  it('agrupa en el orden del documento', () => {
    const g = porSeccion([
      { codigo: 'CP196', nivel: 'error', ruta: 'CartaPorte/FiguraTransporte/TiposFigura/@NumLicencia', mensaje: 'x' },
      { codigo: 'CP101', nivel: 'error', ruta: 'Comprobante/@Version', mensaje: 'y' },
    ]);
    expect(g.map(([s]) => s)).toEqual(['Comprobante', 'Figuras del transporte']);
  });

  it('cuenta los errores repetidos por archivo', () => {
    const h = { codigo: 'CP126', nivel: 'error' as const, ruta: 'CartaPorte/@TotalDistRec', mensaje: 'm' };
    const f = frecuentes([{ ...base, hallazgos: [h, h] }, { ...base, archivo: 'b.xml', hallazgos: [h] }]);
    expect(f).toHaveLength(1);
    expect(f[0].archivos).toBe(2);
  });
});

describe('CSV', () => {
  it('una fila por hallazgo, sin fórmulas y con comillas', () => {
    const t = csv([
      { ...base, hallazgos: [{ codigo: 'XSD', nivel: 'error', ruta: 'CartaPorte/@IdCCP', mensaje: '=HYPERLINK("x"), con coma' }] },
      { ...base, archivo: 'b.xml' },
      { ...base, archivo: 'c.xml', falla: 'No es XML' },
    ]);
    const filas = t.replace('\uFEFF', '').trim().split('\r\n');
    expect(filas).toHaveLength(4);
    expect(filas[1]).toContain(`"'=HYPERLINK(""x""), con coma"`);
    expect(filas[2]).toBe('b.xml,CCC1,Ingreso,Sin errores,,,,,');
    expect(filas[3]).toContain('No se pudo leer');
  });
});
