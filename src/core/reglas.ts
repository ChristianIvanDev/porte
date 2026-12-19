/**
 * Reglas de la matriz de errores del SAT para CFDI con complemento Carta Porte 3.1 (CP101–CP204).
 * Cada hallazgo lleva el código de la matriz para que se pueda buscar en el documento oficial.
 * Las reglas que necesitan la lista de RFC del SAT o el catálogo de colonias no se revisan
 * (ver NO_REVISADO).
 */
import { at, camino, hijo, hijos, tiene } from './leer';
import { descripcion, estacion, estadoExtranjero, estadoMexicano, existe, fila, localidadDe, municipioDe, peligroDe } from './catalogo';
import type { Hallazgo, Modalidad, Nodo } from './tipos';

export const MODALIDADES: Modalidad[] = ['Autotransporte', 'TransporteMaritimo', 'TransporteAereo', 'TransporteFerroviario'];
export const NOMBRE_MODALIDAD: Record<Modalidad, string> = {
  Autotransporte: 'autotransporte',
  TransporteMaritimo: 'marítimo',
  TransporteAereo: 'aéreo',
  TransporteFerroviario: 'ferroviario',
};
const CLAVE_MODALIDAD: Record<Modalidad, string> = { Autotransporte: '01', TransporteMaritimo: '02', TransporteAereo: '03', TransporteFerroviario: '04' };

/** Lo que Porte no puede comprobar, con los códigos de la matriz que toca. */
export const NO_REVISADO = [
  { codigos: 'CP108, CP132, CP176, CP188, CP195', texto: 'Que los RFC estén en la lista de contribuyentes inscritos no cancelados del SAT. Porte solo revisa su formato.' },
  { codigos: 'CP143, CP200', texto: 'Que la colonia exista en el catálogo c_Colonia y corresponda al código postal.' },
  { codigos: 'CP147, CP204', texto: 'Que el código postal corresponda al estado, municipio y localidad. Porte solo revisa que exista.' },
  { codigos: 'CP174', texto: 'Que la aduana, la patente y el consecutivo del pedimento existan en sus catálogos. Porte revisa el formato y el año.' },
  { codigos: '—', texto: 'El sello digital, el timbre fiscal y el resto del CFDI 4.0 fuera de lo que pide la matriz de Carta Porte.' },
];

const SERVICIOS_INGRESO = new Set(
  '78101500 78101501 78101502 78101503 78101600 78101601 78101602 78101603 78101604 78101700 78101701 78101702 78101703 78101704 78101705 78101706 78101800 78101801 78101802 78101803 78101804 78101806 78101807 78101900 78101901 78101902 78101903 78101904 78101905 78102200 78102201 78102203 78102204 78102205 78121603 78141500 78141501 84121806 92121800 92121801 92121802'.split(' '),
);
const INTERMODAL = new Set(['78101900', '78101901', '78101902', '78101903', '78101904']);
const COEXISTEN = new Set(['TimbreFiscalDigital', 'ComercioExterior', 'PFintegranteCoordinado', 'ImpuestosLocales', 'LeyendasFiscales']);
const RFC_EXTRANJERO = 'XEXX010101000';

const COFEPRIS: Record<string, { codigo: string; nombre: string; campos: string[] }> = {
  '01': { codigo: 'CP159', nombre: 'medicamentos', campos: ['DenominacionGenericaProd', 'DenominacionDistintivaProd', 'Fabricante', 'FechaCaducidad', 'LoteMedicamento', 'FormaFarmaceutica', 'CondicionesEspTransp', 'RegistroSanitarioFolioAutorizacion'] },
  '02': { codigo: 'CP160', nombre: 'precursores y químicos de uso dual', campos: ['NombreIngredienteActivo', 'NomQuimico', 'Fabricante', 'FechaCaducidad', 'LoteMedicamento', 'FormaFarmaceutica', 'CondicionesEspTransp'] },
  '03': { codigo: 'CP161', nombre: 'psicotrópicos y estupefacientes', campos: ['DenominacionGenericaProd', 'DenominacionDistintivaProd', 'Fabricante', 'FechaCaducidad', 'LoteMedicamento', 'FormaFarmaceutica', 'CondicionesEspTransp', 'RegistroSanitarioFolioAutorizacion'] },
  '04': { codigo: 'CP162', nombre: 'sustancias tóxicas', campos: ['NomQuimico', 'NumCAS'] },
  '05': { codigo: 'CP163', nombre: 'plaguicidas y fertilizantes', campos: ['NombreIngredienteActivo', 'NumRegSanPlagCOFEPRIS', 'DatosFabricante', 'DatosFormulador', 'DatosMaquilador', 'UsoAutorizado'] },
};
const CAMPOS_COFEPRIS = new Set(Object.values(COFEPRIS).flatMap((s) => s.campos));

/** Número de un atributo; NaN si no viene o no es número. */
const num = (n: Nodo | undefined, a: string) => (tiene(n, a) && at(n, a).trim() !== '' ? Number(at(n, a)) : NaN);
const suma = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
/** Iguales a la milésima. */
const iguales = (a: number, b: number) => Math.abs(a - b) < 0.0005;
const fmt = (x: number) => (Number.isFinite(x) ? x.toLocaleString('es-MX', { maximumFractionDigits: 6 }) : '—');
const r = (n: Nodo, a?: string) => (a ? `${n.ruta}/@${a}` : n.ruta);

export function reglas(cp: Nodo, contexto: { comprobante: Nodo | null; complementos: string[]; cartas: number; fueraDeComplemento: boolean; hoy: Date }): Hallazgo[] {
  const out: Hallazgo[] = [];
  const error = (codigo: string, ruta: string, mensaje: string) => out.push({ codigo, nivel: 'error', ruta, mensaje });
  const aviso = (codigo: string, ruta: string, mensaje: string) => out.push({ codigo, nivel: 'aviso', ruta, mensaje });
  /** Atributo que debe venir sí o sí según la condición, y omitirse si no. */
  const siYSoloSi = (codigo: string, n: Nodo, atributo: string, condicion: boolean, porque: string, sinoPorque = porque) => {
    if (condicion && !tiene(n, atributo)) error(codigo, r(n, atributo), `Falta ${atributo}: es obligatorio ${porque}.`);
    if (!condicion && tiene(n, atributo)) error(codigo, r(n, atributo), `${atributo} no debe venir: solo se registra ${sinoPorque}.`);
  };

  const c = contexto.comprobante;
  const mercancias = hijo(cp, 'Mercancias');
  const modos = MODALIDADES.filter((m) => hijo(mercancias, m));
  const auto = hijo(mercancias, 'Autotransporte');
  const maritimo = hijo(mercancias, 'TransporteMaritimo');
  const aereo = hijo(mercancias, 'TransporteAereo');
  const ferro = hijo(mercancias, 'TransporteFerroviario');
  const internacional = at(cp, 'TranspInternac') === 'Sí';
  const entradaSalida = at(cp, 'EntradaSalidaMerc');
  const ubicaciones = camino(cp, 'Ubicaciones', 'Ubicacion');
  const lista = hijos(mercancias, 'Mercancia');

  // ---------- El comprobante (CP101–CP114) ----------
  if (c) {
    const tipo = at(c, 'TipoDeComprobante');
    const conceptos = camino(c, 'Conceptos', 'Concepto');
    const claves = conceptos.map((x) => at(x, 'ClaveProdServ'));
    if (at(c, 'Version') !== '4.0') error('CP101', r(c, 'Version'), `La versión del CFDI debe ser «4.0» y es «${at(c, 'Version')}».`);
    if (tipo !== 'I' && tipo !== 'T') error('CP114', r(c, 'TipoDeComprobante'), `Carta Porte solo va en comprobantes de ingreso (I) o traslado (T); este es «${tipo}».`);
    if (tipo === 'T') {
      if (num(c, 'SubTotal') !== 0) error('CP102', r(c, 'SubTotal'), `En un comprobante de traslado el subtotal debe ser cero y es ${at(c, 'SubTotal') || 'vacío'}.`);
      if (num(c, 'Total') !== 0) error('CP105', r(c, 'Total'), `En un comprobante de traslado el total debe ser cero y es ${at(c, 'Total') || 'vacío'}.`);
      if (at(c, 'Moneda') !== 'XXX') error('CP103', r(c, 'Moneda'), `En un comprobante de traslado la moneda debe ser «XXX» y es «${at(c, 'Moneda')}».`);
      const emisor = at(hijo(c, 'Emisor'), 'Rfc');
      const receptor = hijo(c, 'Receptor');
      if (receptor && at(receptor, 'Rfc') !== emisor) error('CP107', r(receptor, 'Rfc'), `En un traslado el RFC del receptor debe ser el mismo del emisor (${emisor}).`);
      if (receptor && at(receptor, 'UsoCFDI') !== 'S01') error('CP111', r(receptor, 'UsoCFDI'), `En un traslado el uso del CFDI debe ser «S01» (sin efectos fiscales) y es «${at(receptor, 'UsoCFDI')}».`);
      const empaques = claves.some((k) => k === '31181701' || k === '24112700');
      if (empaques) {
        for (const m of lista) if (hijos(m, 'GuiasIdentificacion').length === 0) error('CP177', `${m.ruta}/GuiasIdentificacion`, 'Faltan las guías de identificación: un traslado de empaques o estibas (31181701, 24112700) debe registrarlas.');
      }
    }
    if (tipo === 'I') {
      if (at(c, 'Moneda') === 'XXX') error('CP104', r(c, 'Moneda'), 'En un comprobante de ingreso la moneda no puede ser «XXX».');
      if (!claves.some((k) => SERVICIOS_INGRESO.has(k))) error('CP109', 'Comprobante/Conceptos', 'Un ingreso con Carta Porte debe tener al menos un concepto con clave de servicio de transporte (7810…, 78121603, 78141500, 78141501, 84121806 o 921218…).');
      if (claves.some((k) => INTERMODAL.has(k)) && modos.length < 2) error('CP110', 'Comprobante/Conceptos', 'Hay un concepto de transporte intermodal (781019…) pero el complemento registra un solo medio de transporte.');
    }
    for (const x of conceptos) {
      if (!existe('c_ObjetoImp', at(x, 'ObjetoImp'))) error('CP106', r(x, 'ObjetoImp'), `ObjetoImp «${at(x, 'ObjetoImp')}» no está en el catálogo c_ObjetoImp.`);
    }
    if (contexto.cartas > 1) error('CP112', 'Comprobante/Complemento', `Solo puede haber un complemento Carta Porte y hay ${contexto.cartas}.`);
    if (contexto.fueraDeComplemento) error('CP112', 'CartaPorte', 'El nodo CartaPorte debe ir dentro de cfdi:Complemento.');
    for (const otro of contexto.complementos) {
      if (!COEXISTEN.has(otro)) error('CP113', `Comprobante/Complemento/${otro}`, `El complemento ${otro} no puede ir junto con Carta Porte. Solo se admiten Timbre Fiscal Digital, Comercio Exterior, Persona Física Integrante de Coordinado, Impuestos Locales y Leyendas Fiscales.`);
    }
  }

  // ---------- Transporte internacional (CP116–CP124, CP169) ----------
  const regimenes = camino(cp, 'RegimenesAduaneros', 'RegimenAduaneroCCP');
  if (internacional && !hijo(cp, 'RegimenesAduaneros')) error('CP116', 'CartaPorte/RegimenesAduaneros', 'Falta RegimenesAduaneros: es obligatorio cuando el transporte es internacional.');
  if (!internacional && hijo(cp, 'RegimenesAduaneros')) error('CP116', 'CartaPorte/RegimenesAduaneros', 'RegimenesAduaneros solo se registra cuando TranspInternac es «Sí».');
  if (entradaSalida && regimenes.length === 0) error('CP117', 'CartaPorte/RegimenesAduaneros', 'Hay EntradaSalidaMerc pero no se registró ningún régimen aduanero.');
  for (const reg of regimenes) {
    const clave = at(reg, 'RegimenAduanero');
    const sentido = fila('c_RegimenAduanero', clave)?.[1] ?? '';
    if (!sentido) continue;
    if (entradaSalida === 'Entrada' && !sentido.includes('Entrada')) error('CP118', r(reg, 'RegimenAduanero'), `El régimen ${clave} (${descripcion('c_RegimenAduanero', clave)}) es de salida y la mercancía entra al país.`);
    if (entradaSalida === 'Salida' && !sentido.includes('Salida')) error('CP169', r(reg, 'RegimenAduanero'), `El régimen ${clave} (${descripcion('c_RegimenAduanero', clave)}) es de entrada y la mercancía sale del país.`);
  }
  const intl = 'cuando el transporte es internacional (TranspInternac = «Sí»)';
  siYSoloSi(internacional ? 'CP119' : 'CP120', cp, 'EntradaSalidaMerc', internacional, intl);
  siYSoloSi(internacional ? 'CP121' : 'CP122', cp, 'PaisOrigenDestino', internacional, intl);
  siYSoloSi(internacional ? 'CP123' : 'CP124', cp, 'ViaEntradaSalida', internacional, intl);

  // ---------- Distancia y polos del istmo (CP125–CP127) ----------
  const conDistancia = !!auto || !!ferro;
  siYSoloSi('CP125', cp, 'TotalDistRec', conDistancia, 'cuando hay autotransporte o transporte ferroviario', 'con autotransporte o transporte ferroviario');
  const destinos = ubicaciones.filter((u) => at(u, 'TipoUbicacion') === 'Destino');
  const origenes = ubicaciones.filter((u) => at(u, 'TipoUbicacion') === 'Origen');
  if (tiene(cp, 'TotalDistRec') && destinos.length > 0) {
    const s = suma(destinos.map((u) => num(u, 'DistanciaRecorrida')).filter(Number.isFinite));
    if (!iguales(num(cp, 'TotalDistRec'), s)) error('CP126', r(cp, 'TotalDistRec'), `TotalDistRec es ${fmt(num(cp, 'TotalDistRec'))} km, pero las distancias de los destinos suman ${fmt(s)} km.`);
  }
  if (at(cp, 'RegistroISTMO') === 'Sí') {
    for (const a of ['UbicacionPoloOrigen', 'UbicacionPoloDestino']) if (!tiene(cp, a)) error('CP127', r(cp, a), `Falta ${a}: es obligatorio cuando RegistroISTMO es «Sí».`);
  } else {
    for (const a of ['UbicacionPoloOrigen', 'UbicacionPoloDestino']) if (tiene(cp, a)) error('CP127', r(cp, a), `${a} solo se registra cuando RegistroISTMO es «Sí».`);
  }

  // ---------- Ubicaciones (CP128–CP147) ----------
  if (ferro) {
    if (origenes.length === 0) error('CP128', 'CartaPorte/Ubicaciones', 'Con transporte ferroviario debe haber al menos una ubicación de origen.');
    if (destinos.length < 5) aviso('CP129', 'CartaPorte/Ubicaciones', `La matriz del SAT pide al menos cinco ubicaciones de destino con transporte ferroviario; hay ${destinos.length}. Confírmalo con tu proveedor de certificación.`);
  }
  if ((auto || maritimo || aereo) && (origenes.length === 0 || destinos.length === 0)) {
    error('CP130', 'CartaPorte/Ubicaciones', 'Debe haber al menos una ubicación de origen y una de destino.');
  }
  const hayCantidad = lista.some((m) => hijos(m, 'CantidadTransporta').length > 0);
  const transportes = new Set(modos.map((m) => CLAVE_MODALIDAD[m]));
  for (const u of ubicaciones) {
    const destino = at(u, 'TipoUbicacion') === 'Destino';
    if (hayCantidad && !tiene(u, 'IDUbicacion')) error('CP131', r(u, 'IDUbicacion'), 'Falta IDUbicacion: es obligatorio cuando las mercancías usan CantidadTransporta.');
    const rfc = at(u, 'RFCRemitenteDestinatario');
    siYSoloSi('CP133', u, 'NumRegIdTrib', rfc === RFC_EXTRANJERO, `cuando el RFC es el genérico extranjero (${RFC_EXTRANJERO})`);
    siYSoloSi('CP134', u, 'ResidenciaFiscal', tiene(u, 'NumRegIdTrib'), 'cuando hay NumRegIdTrib');
    if (at(u, 'ResidenciaFiscal') === 'MEX') error('CP134', r(u, 'ResidenciaFiscal'), 'La residencia fiscal de un extranjero no puede ser «MEX».');

    const numEst = at(u, 'NumEstacion');
    const est = numEst ? estacion(numEst) : undefined;
    if (auto && tiene(u, 'NumEstacion')) error('CP135', r(u, 'NumEstacion'), 'NumEstacion no se registra cuando hay autotransporte.');
    if (est && !auto && transportes.size > 0 && !transportes.has(est.transporte)) {
      error('CP136', r(u, 'NumEstacion'), `La estación ${numEst} (${est.nombre}) es de ${descripcion('c_CveTransporte', est.transporte).toLowerCase() || est.transporte} y no corresponde al medio de transporte registrado.`);
    }
    if (tiene(u, 'NumEstacion') && !tiene(u, 'NombreEstacion')) error('CP137', r(u, 'NombreEstacion'), 'Falta NombreEstacion: es obligatorio cuando hay NumEstacion.');
    if (!tiene(u, 'NumEstacion') && tiene(u, 'NombreEstacion')) error('CP137', r(u, 'NombreEstacion'), 'NombreEstacion solo se registra cuando hay NumEstacion.');
    if (est && tiene(u, 'NombreEstacion')) {
      const nombre = at(u, 'NombreEstacion').trim();
      if (est.extranjera && /^extranjera$/i.test(nombre)) error('CP138', r(u, 'NombreEstacion'), 'Para una estación extranjera se escribe su nombre real, no «Extranjera».');
      if (!est.extranjera && nombre.toLowerCase() !== est.nombre.toLowerCase()) error('CP137', r(u, 'NombreEstacion'), `El nombre no coincide con el catálogo: la estación ${numEst} es «${est.nombre}».`);
    }
    siYSoloSi('CP139', u, 'NavegacionTrafico', !!maritimo, 'cuando hay transporte marítimo');
    if (est?.extranjera) {
      if (tiene(u, 'TipoEstacion')) error('CP140', r(u, 'TipoEstacion'), 'TipoEstacion no se registra para una estación extranjera.');
    } else if (ferro || maritimo || aereo) {
      if (!tiene(u, 'TipoEstacion')) error('CP140', r(u, 'TipoEstacion'), 'Falta TipoEstacion: es obligatorio con transporte marítimo, aéreo o ferroviario.');
    } else if (tiene(u, 'TipoEstacion')) error('CP140', r(u, 'TipoEstacion'), 'TipoEstacion no se registra cuando solo hay autotransporte.');
    if (conDistancia) {
      if (destino && !tiene(u, 'DistanciaRecorrida')) error('CP141', r(u, 'DistanciaRecorrida'), 'Falta DistanciaRecorrida: es obligatoria en cada destino con autotransporte o ferrocarril.');
      if (!destino && tiene(u, 'DistanciaRecorrida')) error('CP141', r(u, 'DistanciaRecorrida'), 'DistanciaRecorrida no se registra en la ubicación de origen.');
    } else if (tiene(u, 'DistanciaRecorrida')) error('CP141', r(u, 'DistanciaRecorrida'), 'DistanciaRecorrida solo se registra con autotransporte o transporte ferroviario.');

    const dom = hijo(u, 'Domicilio');
    const intermedia = !!ferro && at(u, 'TipoEstacion') === '02';
    if (intermedia && dom) error('CP142', dom.ruta, 'Una estación intermedia de ferrocarril no lleva domicilio.');
    if (!intermedia && !dom) error('CP142', `${u.ruta}/Domicilio`, 'Falta el domicilio de la ubicación.');
    if (dom) domicilio(dom, { localidad: 'CP144', municipio: 'CP145', estado: 'CP146', cp: 'CP147' }, error);
  }

  // ---------- Mercancías (CP148–CP181) ----------
  if (mercancias) {
    if (lista.length === 0 || modos.length === 0) error('CP148', mercancias.ruta, 'Debe haber al menos una mercancía y un medio de transporte (autotransporte, marítimo, aéreo o ferroviario).');
    const pesoBruto = num(mercancias, 'PesoBrutoTotal');
    if (maritimo) {
      const s = suma(lista.map((m) => num(hijo(m, 'DetalleMercancia'), 'PesoBruto')).filter(Number.isFinite));
      if (!iguales(pesoBruto, s)) error('CP150', r(mercancias, 'PesoBrutoTotal'), `Con transporte marítimo el peso bruto total (${fmt(pesoBruto)}) debe ser la suma de los pesos brutos del detalle de cada mercancía (${fmt(s)}).`);
      const neto = num(mercancias, 'PesoNetoTotal');
      const sn = suma(lista.map((m) => num(hijo(m, 'DetalleMercancia'), 'PesoNeto')).filter(Number.isFinite));
      if (!iguales(neto, sn)) error('CP151', r(mercancias, 'PesoNetoTotal'), `Con transporte marítimo el peso neto total (${fmt(neto)}) debe ser la suma de los pesos netos del detalle (${fmt(sn)}).`);
    } else if (auto || aereo || ferro) {
      const s = suma(lista.map((m) => num(m, 'PesoEnKg')).filter(Number.isFinite));
      if (!iguales(pesoBruto, s)) error('CP149', r(mercancias, 'PesoBrutoTotal'), `El peso bruto total (${fmt(pesoBruto)}) debe ser la suma de PesoEnKg de las mercancías (${fmt(s)}).`);
    }
    if (ferro) {
      const neto = num(mercancias, 'PesoNetoTotal');
      const s = suma(hijos(ferro, 'Carro').map((x) => num(x, 'ToneladasNetasCarro')).filter(Number.isFinite));
      if (!iguales(neto, s)) error('CP152', r(mercancias, 'PesoNetoTotal'), `Con ferrocarril el peso neto total (${fmt(neto)}) debe ser la suma de ToneladasNetasCarro (${fmt(s)}).`);
    }
    if (!auto && tiene(mercancias, 'LogisticaInversaRecoleccionDevolucion')) error('CP153', r(mercancias, 'LogisticaInversaRecoleccionDevolucion'), 'LogisticaInversaRecoleccionDevolucion solo se registra con autotransporte.');
    if (num(mercancias, 'NumTotalMercancias') !== lista.length) error('CP154', r(mercancias, 'NumTotalMercancias'), `NumTotalMercancias dice ${at(mercancias, 'NumTotalMercancias') || 'nada'} y hay ${lista.length} ${lista.length === 1 ? 'mercancía' : 'mercancías'}.`);
  }

  const idsOrigen = new Set(origenes.map((u) => at(u, 'IDUbicacion')).filter(Boolean));
  const idsDestino = new Set(destinos.map((u) => at(u, 'IDUbicacion')).filter(Boolean));
  const algunaPeligrosa = lista.some((m) => at(m, 'MaterialPeligroso') === 'Sí');
  for (const m of lista) {
    const clave = at(m, 'BienesTransp');
    if (existe('c_ClaveProdServCP', clave)) {
      const p = peligroDe(clave);
      if (p !== '0' && !tiene(m, 'MaterialPeligroso')) error('CP155', r(m, 'MaterialPeligroso'), p === '1' ? `Falta MaterialPeligroso: la clave ${clave} es de material peligroso según el catálogo.` : `Falta MaterialPeligroso: con la clave ${clave} hay que declarar si la carga es material peligroso («Sí» o «No»).`);
      if (p === '0' && tiene(m, 'MaterialPeligroso')) error('CP155', r(m, 'MaterialPeligroso'), `MaterialPeligroso no se registra: la clave ${clave} no es de material peligroso según el catálogo.`);
    }
    siYSoloSi('CP156', m, 'CveMaterialPeligroso', at(m, 'MaterialPeligroso') === 'Sí', 'cuando MaterialPeligroso es «Sí»');
    siYSoloSi('CP157', m, 'Embalaje', tiene(m, 'CveMaterialPeligroso'), 'cuando hay CveMaterialPeligroso');

    const sector = at(m, 'SectorCOFEPRIS');
    const s = COFEPRIS[sector];
    for (const campo of CAMPOS_COFEPRIS) {
      const pide = !!s && s.campos.includes(campo);
      if (pide && !tiene(m, campo)) error(s.codigo, r(m, campo), `Falta ${campo}: es obligatorio para el sector COFEPRIS ${sector} (${s.nombre}).`);
      if (!pide && tiene(m, campo)) error(s?.codigo ?? 'CP159', r(m, campo), s ? `${campo} no se registra para el sector COFEPRIS ${sector} (${s.nombre}).` : `${campo} solo se registra cuando hay SectorCOFEPRIS que lo pide.`);
    }
    const entra = internacional && entradaSalida === 'Entrada';
    siYSoloSi('CP164', m, 'PermisoImportacion', entra && ['01', '02', '03'].includes(sector), 'en importaciones del sector COFEPRIS 01, 02 o 03');
    siYSoloSi('CP165', m, 'FolioImpoVUCEM', entra && ['01', '02', '04', '05'].includes(sector), 'en importaciones del sector COFEPRIS 01, 02, 04 o 05');
    siYSoloSi('CP166', m, 'RazonSocialEmpImp', entra && sector === '04', 'en importaciones de sustancias tóxicas (sector 04)');
    if (aereo && !tiene(m, 'ValorMercancia')) error('CP167', r(m, 'ValorMercancia'), 'Falta ValorMercancia: es obligatorio con transporte aéreo.');
    siYSoloSi('CP168', m, 'Moneda', tiene(m, 'ValorMercancia'), 'cuando hay ValorMercancia');
    siYSoloSi('CP170', m, 'TipoMateria', internacional, intl);
    siYSoloSi('CP171', m, 'DescripcionMateria', at(m, 'TipoMateria') === '05', 'cuando TipoMateria es «05» (otra)');

    const docs = hijos(m, 'DocumentacionAduanera');
    if (internacional && entradaSalida === 'Entrada' && docs.length === 0) error('CP172', `${m.ruta}/DocumentacionAduanera`, 'Falta la documentación aduanera: es obligatoria cuando la mercancía entra al país.');
    if (!internacional && docs.length > 0) error('CP172', docs[0].ruta, 'La documentación aduanera solo se registra en transporte internacional.');
    for (const d of docs) {
      const tipoDoc = at(d, 'TipoDocumento');
      if (entradaSalida === 'Salida' && tipoDoc === '01') error('CP173', r(d, 'TipoDocumento'), 'En una salida del país el tipo de documento no puede ser «01» (pedimento).');
      siYSoloSi('CP174', d, 'NumPedimento', entradaSalida === 'Entrada' && tipoDoc === '01', 'cuando entra mercancía con pedimento (TipoDocumento «01»)');
      const ped = at(d, 'NumPedimento');
      if (/^\d{2} {2}\d{2} {2}\d{4} {2}\d{7}$/.test(ped)) {
        const anio = Number(ped.slice(0, 2));
        if (anio > contexto.hoy.getFullYear() % 100) error('CP174', r(d, 'NumPedimento'), `El pedimento empieza con ${ped.slice(0, 2)}, un año que todavía no llega.`);
      }
      siYSoloSi('CP175', d, 'IdentDocAduanero', tiene(d, 'TipoDocumento') && tipoDoc !== '01', 'cuando el documento no es un pedimento');
      siYSoloSi('CP176', d, 'RFCImpo', tiene(d, 'NumPedimento'), 'cuando hay número de pedimento');
    }

    for (const ct of hijos(m, 'CantidadTransporta')) {
      if (tiene(ct, 'IDOrigen') && !idsOrigen.has(at(ct, 'IDOrigen'))) error('CP178', r(ct, 'IDOrigen'), `${at(ct, 'IDOrigen')} no corresponde a ninguna ubicación de origen.`);
      if (tiene(ct, 'IDDestino') && !idsDestino.has(at(ct, 'IDDestino'))) error('CP179', r(ct, 'IDDestino'), `${at(ct, 'IDDestino')} no corresponde a ninguna ubicación de destino.`);
      siYSoloSi('CP180', ct, 'CvesTransporte', modos.length > 1, 'cuando hay más de un medio de transporte', 'cuando hay más de un medio de transporte');
    }
    if (maritimo && !hijo(m, 'DetalleMercancia')) error('CP181', `${m.ruta}/DetalleMercancia`, 'Falta DetalleMercancia: es obligatorio con transporte marítimo.');
    if (!maritimo && hijo(m, 'DetalleMercancia')) error('CP181', `${m.ruta}/DetalleMercancia`, 'DetalleMercancia solo se registra con transporte marítimo.');
  }

  // ---------- Autotransporte (CP182–CP184) ----------
  if (auto) {
    const seguros = hijo(auto, 'Seguros');
    if (seguros) {
      siYSoloSi('CP182', seguros, 'AseguraMedAmbiente', algunaPeligrosa, 'cuando se trasladan materiales peligrosos');
      siYSoloSi('CP183', seguros, 'PolizaMedAmbiente', tiene(seguros, 'AseguraMedAmbiente'), 'cuando hay AseguraMedAmbiente');
    }
    const config = at(hijo(auto, 'IdentificacionVehicular'), 'ConfigVehicular');
    const remolque = (fila('c_ConfigAutotransporte', config)?.[1] ?? '').replace(/\s/g, '');
    const hay = !!hijo(auto, 'Remolques');
    if (remolque === '1' && !hay) error('CP184', `${auto.ruta}/Remolques`, `La configuración ${config} (${descripcion('c_ConfigAutotransporte', config)}) lleva remolque: faltan los datos del remolque.`);
    if (remolque === '0' && hay) error('CP184', `${auto.ruta}/Remolques`, `La configuración ${config} (${descripcion('c_ConfigAutotransporte', config)}) no lleva remolque.`);
  }

  // ---------- Marítimo (CP185–CP187) ----------
  if (maritimo) {
    siYSoloSi('CP185', maritimo, 'PermisoTempNavegacion', tiene(maritimo, 'NacionalidadEmbarc') && at(maritimo, 'NacionalidadEmbarc') !== 'MEX', 'cuando la embarcación es extranjera');
    for (const k of hijos(maritimo, 'Contenedor')) {
      const ferri = at(k, 'TipoContenedor') === 'CM011';
      for (const a of ['MatriculaContenedor', 'NumPrecinto']) siYSoloSi('CP186', k, a, !ferri, 'cuando el contenedor no es un ferri (CM011)', 'cuando el contenedor no es un ferri (CM011)');
      for (const a of ['IdCCPRelacionado', 'PlacaVMCCP', 'FechaCertificacionCCP']) siYSoloSi('CP186', k, a, ferri, 'cuando el contenedor es un ferri (CM011)');
      if (!ferri && hijo(k, 'RemolquesCCP')) error('CP187', `${k.ruta}/RemolquesCCP`, 'RemolquesCCP solo se registra cuando el contenedor es un ferri (CM011).');
    }
  }

  // ---------- Aéreo (CP188–CP190) ----------
  if (aereo) {
    if (tiene(aereo, 'RFCEmbarcador') && tiene(aereo, 'NumRegIdTribEmbarc')) error('CP188', r(aereo, 'NumRegIdTribEmbarc'), 'Se registra RFCEmbarcador o NumRegIdTribEmbarc, no los dos.');
    if (!tiene(aereo, 'RFCEmbarcador') && !tiene(aereo, 'NumRegIdTribEmbarc')) error('CP189', r(aereo, 'NumRegIdTribEmbarc'), 'Falta NumRegIdTribEmbarc: es obligatorio si no hay RFCEmbarcador.');
    siYSoloSi('CP190', aereo, 'ResidenciaFiscalEmbarc', tiene(aereo, 'NumRegIdTribEmbarc'), 'cuando hay NumRegIdTribEmbarc');
    if (at(aereo, 'ResidenciaFiscalEmbarc') === 'MEX') error('CP190', r(aereo, 'ResidenciaFiscalEmbarc'), 'La residencia fiscal de un embarcador extranjero no puede ser «MEX».');
  }

  // ---------- Ferroviario (CP191–CP192) ----------
  if (ferro) {
    const servicio = at(ferro, 'TipoDeServicio');
    const conContenedor = (fila('c_TipoDeServicio', servicio)?.[1] ?? '') === '1';
    for (const carro of hijos(ferro, 'Carro')) {
      const cont = hijos(carro, 'Contenedor');
      if (cont.length > 0) {
        const t = suma(cont.map((k) => num(k, 'PesoNetoMercancia')).filter(Number.isFinite)) / 1000;
        if (!iguales(num(carro, 'ToneladasNetasCarro'), t)) error('CP191', r(carro, 'ToneladasNetasCarro'), `ToneladasNetasCarro (${fmt(num(carro, 'ToneladasNetasCarro'))}) debe ser la suma del peso neto de sus contenedores en toneladas (${fmt(t)}).`);
      }
      if (conContenedor && cont.length === 0) error('CP192', `${carro.ruta}/Contenedor`, `El servicio ${servicio} (${descripcion('c_TipoDeServicio', servicio)}) es intermodal: cada carro debe registrar sus contenedores.`);
      if (!conContenedor && cont.length > 0) error('CP192', cont[0].ruta, `El servicio ${servicio} (${descripcion('c_TipoDeServicio', servicio)}) no lleva contenedores.`);
    }
  }

  // ---------- Figuras del transporte (CP193–CP204) ----------
  const figuras = camino(cp, 'FiguraTransporte', 'TiposFigura');
  if (auto && !hijo(cp, 'FiguraTransporte')) error('CP193', 'CartaPorte/FiguraTransporte', 'Falta FiguraTransporte: es obligatorio con autotransporte.');
  if (auto && hijo(cp, 'FiguraTransporte') && !figuras.some((f) => at(f, 'TipoFigura') === '01')) error('CP194', 'CartaPorte/FiguraTransporte', 'Con autotransporte debe registrarse al menos una figura de tipo «01» (operador).');
  for (const f of figuras) {
    const tipo = at(f, 'TipoFigura');
    if (tiene(f, 'RFCFigura') && tiene(f, 'NumRegIdTribFigura')) error('CP195', r(f, 'NumRegIdTribFigura'), 'Se registra RFCFigura o NumRegIdTribFigura, no los dos.');
    if (!tiene(f, 'RFCFigura') && !tiene(f, 'NumRegIdTribFigura')) error('CP197', r(f, 'NumRegIdTribFigura'), 'Falta NumRegIdTribFigura: es obligatorio si la figura no tiene RFC.');
    siYSoloSi('CP196', f, 'NumLicencia', tipo === '01', 'para el operador (TipoFigura «01»)');
    siYSoloSi('CP198', f, 'ResidenciaFiscalFigura', tiene(f, 'NumRegIdTribFigura'), 'cuando hay NumRegIdTribFigura');
    if (at(f, 'ResidenciaFiscalFigura') === 'MEX') error('CP198', r(f, 'ResidenciaFiscalFigura'), 'La residencia fiscal de una figura extranjera no puede ser «MEX».');
    const partes = hijos(f, 'PartesTransporte').length > 0;
    if ((tipo === '02' || tipo === '03') && !partes) error('CP199', `${f.ruta}/PartesTransporte`, `Faltan las partes del transporte: son obligatorias para el ${tipo === '02' ? 'propietario' : 'arrendador'}.`);
    if (tipo !== '02' && tipo !== '03' && partes) error('CP199', `${f.ruta}/PartesTransporte`, 'PartesTransporte solo se registra para el propietario (02) o el arrendador (03).');
    const dom = hijo(f, 'Domicilio');
    if (dom) domicilio(dom, { localidad: 'CP201', municipio: 'CP202', estado: 'CP203', cp: 'CP204' }, error);
  }

  return out;
}

/** Reglas de domicilio para México, Estados Unidos y Canadá. */
function domicilio(dom: Nodo, codigos: { localidad: string; municipio: string; estado: string; cp: string }, error: (c: string, r: string, m: string) => void) {
  const pais = at(dom, 'Pais');
  const estado = at(dom, 'Estado');
  if (pais === 'MEX') {
    if (!estadoMexicano(estado)) error(codigos.estado, r(dom, 'Estado'), `«${estado}» no es una clave de estado de México del catálogo c_Estado (p. ej. NLE, JAL, CMX).`);
    else {
      if (tiene(dom, 'Municipio') && !municipioDe(estado, at(dom, 'Municipio'))) error(codigos.municipio, r(dom, 'Municipio'), `El municipio «${at(dom, 'Municipio')}» no existe en el estado ${estado} según el catálogo c_Municipio.`);
      if (tiene(dom, 'Localidad') && !localidadDe(estado, at(dom, 'Localidad'))) error(codigos.localidad, r(dom, 'Localidad'), `La localidad «${at(dom, 'Localidad')}» no existe en el estado ${estado} según el catálogo c_Localidad.`);
    }
    if (tiene(dom, 'CodigoPostal') && !existe('c_CodigoPostal', at(dom, 'CodigoPostal'))) error(codigos.cp, r(dom, 'CodigoPostal'), `El código postal «${at(dom, 'CodigoPostal')}» no está en el catálogo c_CodigoPostal.`);
  } else if ((pais === 'USA' || pais === 'CAN') && !estadoExtranjero(estado)) {
    error(codigos.estado, r(dom, 'Estado'), `«${estado}» no es una clave de estado de ${pais === 'USA' ? 'Estados Unidos' : 'Canadá'} del catálogo c_Estado (p. ej. ${pais === 'USA' ? 'TX, CA' : 'ON, BC'}).`);
  }
}
