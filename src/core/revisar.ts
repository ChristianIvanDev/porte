/** Revisa un archivo completo: lo lee, lo compara con el XSD y aplica la matriz de errores. */
import { cargarGrandes, descripcion, nombreMunicipio } from './catalogo';
import { revisarEstructura } from './estructura';
import { at, camino, hijo, leer, tiene } from './leer';
import { MODALIDADES, reglas } from './reglas';
import type { Hallazgo, Parada, Resultado } from './tipos';

interface Analizador {
  parseFromString(s: string, tipo: string): Document;
}

const vacio = (archivo: string, falla: string): Resultado => ({
  archivo,
  falla,
  idCCP: '',
  version: '',
  tipoComprobante: '',
  emisor: '',
  fecha: '',
  internacional: false,
  modalidades: [],
  paradas: [],
  distancia: null,
  peso: null,
  unidadPeso: '',
  mercancias: 0,
  hallazgos: [],
});

const numero = (s: string) => (s.trim() !== '' && Number.isFinite(Number(s)) ? Number(s) : null);

/** Quita repetidos: misma ruta y mismo mensaje. */
function unicos(hs: Hallazgo[]): Hallazgo[] {
  const vistos = new Set<string>();
  return hs.filter((h) => {
    const k = `${h.codigo}|${h.ruta}|${h.mensaje}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

export async function revisar(archivo: string, texto: string, analizador: Analizador, hoy = new Date()): Promise<Resultado> {
  await cargarGrandes();
  const l = leer(texto, analizador);
  if (typeof l === 'string') return vacio(archivo, l);
  const cp = l.cartas[0];
  const c = l.comprobante;

  const hallazgos = [
    ...revisarEstructura(cp),
    ...reglas(cp, { comprobante: c, complementos: l.complementos, cartas: l.cartas.length, fueraDeComplemento: l.fueraDeComplemento, hoy }),
  ];
  if (!c) {
    hallazgos.unshift({
      codigo: 'Aviso',
      nivel: 'aviso',
      ruta: 'CartaPorte',
      mensaje: 'El archivo trae el complemento suelto, sin el CFDI: no se revisan las reglas del comprobante (CP101 a CP114).',
    });
  }

  const merc = hijo(cp, 'Mercancias');
  const paradas: Parada[] = camino(cp, 'Ubicaciones', 'Ubicacion').map((u) => {
    const d = hijo(u, 'Domicilio');
    const lugar = d
      ? [
          at(d, 'Pais') === 'MEX' ? nombreMunicipio(at(d, 'Estado'), at(d, 'Municipio')) || at(d, 'Localidad') : at(d, 'Localidad') || at(d, 'Municipio'),
          at(d, 'Estado'),
          at(d, 'Pais') !== 'MEX' ? at(d, 'Pais') : '',
          at(d, 'CodigoPostal') ? `CP ${at(d, 'CodigoPostal')}` : '',
        ]
          .filter(Boolean)
          .join(', ')
      : at(u, 'NombreEstacion');
    return {
      tipo: at(u, 'TipoUbicacion'),
      id: at(u, 'IDUbicacion'),
      rfc: at(u, 'RFCRemitenteDestinatario'),
      nombre: at(u, 'NombreRemitenteDestinatario'),
      lugar,
      fecha: at(u, 'FechaHoraSalidaLlegada'),
      distancia: numero(at(u, 'DistanciaRecorrida')),
    };
  });

  const orden = { error: 0, aviso: 1 } as const;
  return {
    archivo,
    idCCP: at(cp, 'IdCCP'),
    version: at(cp, 'Version'),
    tipoComprobante: at(c, 'TipoDeComprobante'),
    emisor: [at(hijo(c, 'Emisor'), 'Rfc'), at(hijo(c, 'Emisor'), 'Nombre')].filter(Boolean).join(' · '),
    fecha: at(c, 'Fecha'),
    internacional: at(cp, 'TranspInternac') === 'Sí',
    modalidades: MODALIDADES.filter((m) => hijo(merc, m)),
    paradas,
    distancia: tiene(cp, 'TotalDistRec') ? numero(at(cp, 'TotalDistRec')) : null,
    peso: numero(at(merc, 'PesoBrutoTotal')),
    unidadPeso: at(merc, 'UnidadPeso') ? `${at(merc, 'UnidadPeso')}${descripcion('c_ClaveUnidadPeso', at(merc, 'UnidadPeso')) ? ` (${descripcion('c_ClaveUnidadPeso', at(merc, 'UnidadPeso')).toLowerCase()})` : ''}` : '',
    mercancias: camino(cp, 'Mercancias', 'Mercancia').length,
    hallazgos: unicos(hallazgos).sort((a, b) => orden[a.nivel] - orden[b.nivel]),
  };
}

export interface Entrada {
  nombre: string;
  texto: string;
}

/** Revisa muchos archivos en tandas, cediendo el turno al navegador para que la página no se congele. */
export async function revisarLote(entradas: Entrada[], analizador: Analizador, alAvanzar?: (hechas: number, total: number) => void): Promise<Resultado[]> {
  const out: Resultado[] = [];
  for (let i = 0; i < entradas.length; i++) {
    try {
      out.push(await revisar(entradas[i].nombre, entradas[i].texto, analizador));
    } catch (e) {
      out.push(vacio(entradas[i].nombre, `No se pudo revisar: ${(e as Error).message}`));
    }
    if ((i + 1) % 20 === 0) {
      alAvanzar?.(i + 1, entradas.length);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  alAvanzar?.(entradas.length, entradas.length);
  return out;
}
