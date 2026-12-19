/** Tipo de un atributo, tal como lo define el XSD del SAT. */
export interface Tipo {
  /** Tipo base: string, decimal, int, date, dateTime. */
  b: string;
  /** Patrón (expresión regular del XSD, implícitamente anclada). */
  p?: string;
  mn?: number;
  mx?: number;
  l?: number;
  /** Valores permitidos. */
  e?: string[];
  lo?: number;
  hi?: number;
  /** Decimales máximos. */
  f?: number;
  /** Catálogo del SAT. */
  c?: string;
  ws?: string;
  fijo?: string;
}

export interface Atributo {
  n: string;
  /** Requerido. */
  r: boolean;
  t: Tipo;
}

export interface Elemento {
  n: string;
  min: number;
  /** -1 = sin límite. */
  max: number;
  a: Atributo[];
  h: Elemento[];
}

/** Un nodo del XML ya leído. */
export interface Nodo {
  n: string;
  ns: string;
  a: Record<string, string>;
  h: Nodo[];
  /** Ruta legible, p. ej. «Mercancias/Mercancia[2]». */
  ruta: string;
}

export type Nivel = 'error' | 'aviso';

export interface Hallazgo {
  /** Código de la matriz de errores del SAT (CP101…) o «XSD» si viene del esquema. */
  codigo: string;
  nivel: Nivel;
  /** Nodo y atributo, p. ej. «Ubicaciones/Ubicacion[2]/@DistanciaRecorrida». */
  ruta: string;
  mensaje: string;
}

export type Modalidad = 'Autotransporte' | 'TransporteMaritimo' | 'TransporteAereo' | 'TransporteFerroviario';

export interface Parada {
  tipo: string;
  id: string;
  rfc: string;
  nombre: string;
  lugar: string;
  fecha: string;
  distancia: number | null;
}

export interface Resultado {
  archivo: string;
  /** Si no se pudo leer el archivo, el motivo; en ese caso lo demás va vacío. */
  falla?: string;
  idCCP: string;
  version: string;
  /** I, T o vacío si el complemento viene suelto. */
  tipoComprobante: string;
  emisor: string;
  fecha: string;
  internacional: boolean;
  modalidades: Modalidad[];
  paradas: Parada[];
  distancia: number | null;
  peso: number | null;
  unidadPeso: string;
  mercancias: number;
  hallazgos: Hallazgo[];
}
