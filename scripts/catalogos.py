"""
Genera src/datos/ a partir de los archivos oficiales del SAT para Carta Porte 3.1.

Uso:  python scripts/catalogos.py <carpeta con los archivos del SAT>

La carpeta debe tener (ver FUENTES.md para las direcciones de descarga):
  CartaPorte31.xsd, tdCFDI.xsd, catCartaPorte.xsd, catCFDI.xsd, catComExt.xsd
  Catalogos_Carta_Porte31.xls  (cualquier nombre que empiece con «Catalogos_Carta_Porte31»)

Necesita xlrd 2.0.1 para leer el .xls (pip install xlrd==2.0.1).

Qué sale:
  src/datos/esquema.ts     el árbol de nodos y atributos del complemento, con sus tipos
  src/datos/catalogos.ts   los catálogos chicos, con descripción
  src/datos/grandes.ts     los catálogos grandes (productos, fracciones, códigos postales…),
                           comprimidos; la página los carga aparte, al revisar el primer archivo
"""
import glob
import json
import os
import sys
import xml.etree.ElementTree as ET

import xlrd

XS = '{http://www.w3.org/2001/XMLSchema}'

if len(sys.argv) != 2:
    sys.exit(__doc__)
ORIGEN = sys.argv[1]
DESTINO = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'datos')


def xsd(nombre):
    return ET.parse(os.path.join(ORIGEN, nombre)).getroot()


def enumeraciones(raiz):
    out = {}
    for st in raiz.findall(XS + 'simpleType'):
        vals = []
        for e in st.iter(XS + 'enumeration'):
            if e.get('value') not in vals:
                vals.append(e.get('value'))
        out[st.get('name')] = vals
    return out


CAT_CP = enumeraciones(xsd('catCartaPorte.xsd'))
CAT_CFDI = enumeraciones(xsd('catCFDI.xsd'))
CAT_CE = enumeraciones(xsd('catComExt.xsd'))


# ---------- Tipos de tdCFDI ----------

def restriccion(rs):
    t = {'b': rs.get('base', 'xs:string').replace('xs:', '')}
    enum = []
    for c in rs:
        k, v = c.tag.replace(XS, ''), c.get('value')
        if k == 'enumeration':
            enum.append(v)
        elif k == 'pattern':
            t['p'] = v
        elif k == 'minLength':
            t['mn'] = int(v)
        elif k == 'maxLength':
            t['mx'] = int(v)
        elif k == 'length':
            t['l'] = int(v)
        elif k == 'minInclusive':
            t['lo'] = float(v)
        elif k == 'maxInclusive':
            t['hi'] = float(v)
        elif k == 'fractionDigits':
            t['f'] = int(v)
        elif k == 'whiteSpace':
            t['ws'] = v
    if enum:
        t['e'] = enum
    return t


TD = {st.get('name'): restriccion(st.find(XS + 'restriction')) for st in xsd('tdCFDI.xsd').findall(XS + 'simpleType')}


def tipo_de(atributo):
    if atributo.get('fixed') is not None:
        return {'b': 'string', 'fijo': atributo.get('fixed')}
    ref = atributo.get('type')
    if ref:
        pre, nombre = ref.split(':')
        if pre == 'tdCFDI':
            return dict(TD[nombre])
        if pre in ('catCartaPorte', 'catCFDI', 'catComExt'):
            return {'b': 'string', 'c': nombre}
        return {'b': nombre}
    return restriccion(atributo.find(XS + 'simpleType').find(XS + 'restriction'))


# ---------- Árbol del complemento ----------

def elemento(el):
    mx = el.get('maxOccurs', '1')
    nodo = {
        'n': el.get('name'),
        'min': int(el.get('minOccurs', '1')),
        'max': -1 if mx == 'unbounded' else int(mx),
        'a': [],
        'h': [],
    }
    ct = el.find(XS + 'complexType')
    if ct is None:
        return nodo
    for a in ct.findall(XS + 'attribute'):
        nodo['a'].append({'n': a.get('name'), 'r': a.get('use') == 'required', 't': tipo_de(a)})

    def hijos(grupo, opcion):
        for c in grupo:
            if c.tag == XS + 'element':
                h = elemento(c)
                if opcion:
                    h['min'] = 0
                nodo['h'].append(h)
            elif c.tag in (XS + 'sequence', XS + 'choice'):
                hijos(c, opcion or c.tag == XS + 'choice')

    for c in ct:
        if c.tag in (XS + 'sequence', XS + 'choice'):
            hijos(c, c.tag == XS + 'choice')
    return nodo


raiz = xsd('CartaPorte31.xsd').find(XS + 'element')
ARBOL = elemento(raiz)

# ---------- Catálogos del Excel (descripciones y columnas extra) ----------

libro = xlrd.open_workbook(glob.glob(os.path.join(ORIGEN, 'Catalogos_Carta_Porte31*.xls'))[0], on_demand=True)
HOJAS = {n.strip(): n for n in libro.sheet_names()}


def celda(v):
    if isinstance(v, float):
        return str(int(v)) if v == int(v) else str(v)
    return ' '.join(str(v).split())


def hoja(nombre, encabezado=4):
    sh = libro.sheet_by_name(HOJAS[nombre])
    filas = []
    for i in range(encabezado + 1, sh.nrows):
        v = [celda(x) for x in sh.row_values(i)]
        if v and v[0]:
            filas.append(v)
    libro.unload_sheet(HOJAS[nombre])
    return filas


def con_descripcion(nombre, col=1, extra=None):
    """{clave: [descripción, extra…]} solo con las claves que acepta el XSD."""
    validas = set(CAT_CP[nombre])
    out = {}
    for f in hoja(nombre):
        clave = f[0]
        if clave not in validas and clave.isdigit():
            clave = next((clave.zfill(k) for k in (2, 3, 4) if clave.zfill(k) in validas), clave)
        if clave in validas and clave not in out:
            out[clave] = [f[col]] + ([f[i] for i in extra] if extra else [])
    for c in CAT_CP[nombre]:
        out.setdefault(c, [''] + ([''] * len(extra) if extra else []))
    return out


CHICOS = {
    'c_RegimenAduanero': con_descripcion('c_RegimenAduanero', 1, [2]),
    'c_CveTransporte': con_descripcion('c_CveTransporte'),
    'c_TipoEstacion': con_descripcion('c_TipoEstacion'),
    'c_ClaveUnidadPeso': con_descripcion('c_ClaveUnidadPeso'),
    'c_TipoEmbalaje': con_descripcion('c_TipoEmbalaje'),
    'c_TipoPermiso': con_descripcion('c_TipoPermiso', 1, [2]),
    'c_SectorCOFEPRIS': con_descripcion('c_SectorCOFEPRIS'),
    'c_FormaFarmaceutica': con_descripcion('c_FormaFarmaceutica'),
    'c_CondicionesEspeciales': con_descripcion('c_CondicionesEspeciales'),
    'c_TipoMateria': con_descripcion('c_TipoMateria'),
    'c_DocumentoAduanero': con_descripcion('c_DocumentoAduanero'),
    'c_ParteTransporte': con_descripcion('c_ParteTransporte'),
    'c_FiguraTransporte': con_descripcion('c_FiguraTransporte'),
    'c_ConfigAutotransporte': con_descripcion('c_ConfigAutotransporte', 1, [4]),
    'c_SubTipoRem': con_descripcion('c_SubTipoRem'),
    'c_RegistroISTMO': con_descripcion('c_RegistroISTMO'),
    'c_ConfigMaritima': con_descripcion('c_ConfigMaritima'),
    'c_ClaveTipoCarga': con_descripcion('c_ClaveTipoCarga'),
    'c_ContenedorMaritimo': con_descripcion('c_ContenedorMaritimo'),
    'c_CodigoTransporteAereo': con_descripcion('c_CodigoTransporteAereo', 2),
    'c_TipoDeServicio': con_descripcion('c_TipoDeServicio', 1, [2]),
    'c_DerechosDePaso': con_descripcion('c_DerechosDePaso'),
    'c_TipoCarro': con_descripcion('c_TipoCarro'),
    'c_Contenedor': con_descripcion('c_Contenedor', 2),
    'c_TipoDeTrafico': con_descripcion('c_TipoDeTrafico'),
}
CHICOS['c_NumAutorizacionNaviero'] = {c: [''] for c in CAT_CP['c_NumAutorizacionNaviero']}
CHICOS['c_Pais'] = {c: [''] for c in CAT_CFDI['c_Pais']}
CHICOS['c_Moneda'] = {c: [''] for c in CAT_CFDI['c_Moneda']}
CHICOS['c_Estado'] = {c: [''] for c in CAT_CFDI['c_Estado']}
CHICOS['c_ObjetoImp'] = {c: [''] for c in CAT_CFDI['c_ObjetoImp']}

# Municipios y localidades de México, por estado: «estado|clave»
MUNICIPIOS = {f'{f[1]}|{f[0].zfill(3)}': f[2] for f in sorted(hoja('c_Municipio'), key=lambda f: (f[1], f[0].zfill(3)))}
LOCALIDADES = sorted({f'{f[1]}|{f[0].zfill(2)}' for f in hoja('c_Localidad')})
ESTADOS_MEX = sorted({x.split('|')[0] for x in MUNICIPIOS})

# ---------- Catálogos grandes ----------

def deltas(numeros):
    """Lista ordenada de enteros → diferencias en base 36 separadas por coma."""
    out, previo = [], 0
    for n in sorted(set(numeros)):
        out.append(base36(n - previo))
        previo = n
    return ','.join(out)


def base36(n):
    d = '0123456789abcdefghijklmnopqrstuvwxyz'
    s = ''
    while True:
        n, r = divmod(n, 36)
        s = d[r] + s
        if n == 0:
            return s


prod = hoja('c_ClaveProdServCP')
peligro_si, peligro_opc = [], []
for f in prod:
    clave = f[0].zfill(8)
    marca = f[3].replace(' ', '')
    if marca == '1':
        peligro_si.append(clave)
    elif marca == '0,1':
        peligro_opc.append(clave)
assert all(c.isdigit() and len(c) == 8 for c in CAT_CP['c_ClaveProdServCP'])

estaciones = {}
for f in hoja('c_Estaciones'):
    if f[0] in set(CAT_CP['c_Estaciones']) and f[0] not in estaciones:
        estaciones[f[0]] = [f[2], f[1], f[3]]  # transporte, nombre, nacionalidad

GRANDES = {
    'prodServ': deltas(int(c) for c in CAT_CP['c_ClaveProdServCP']),
    'peligroSi': ' '.join(sorted(peligro_si)),
    'peligroOpcional': ' '.join(sorted(peligro_opc)),
    'materialPeligroso': ' '.join(CAT_CP['c_MaterialPeligroso']),
    'estaciones': ' '.join(CAT_CP['c_Estaciones']),
    'estacionesDatos': estaciones,
    'claveUnidad': ' '.join(CAT_CFDI['c_ClaveUnidad']),
    'fracciones': deltas(int(c) for c in CAT_CE['c_FraccionArancelaria'] if c.isdigit()),
    'fraccionesOtras': ' '.join(c for c in CAT_CE['c_FraccionArancelaria'] if not c.isdigit()),
    'codigosPostales': deltas(int(c) for c in CAT_CFDI['c_CodigoPostal']),
}

# ---------- Escribir ----------

AVISO = '// Sale de scripts/catalogos.py con los archivos oficiales del SAT. No editar a mano.\n'


def escribir(nombre, cuerpo):
    with open(os.path.join(DESTINO, nombre), 'w', encoding='utf-8', newline='\n') as f:
        f.write(AVISO + cuerpo)


def js(x):
    return json.dumps(x, ensure_ascii=False, separators=(',', ':'))


escribir('esquema.ts', "import type { Elemento } from '../core/tipos';\n\nexport const ESQUEMA: Elemento = " + js(ARBOL) + ';\n')
escribir(
    'catalogos.ts',
    '/** Catálogo → clave → [descripción, columnas extra…]. */\n'
    'export const CATALOGOS: Record<string, Record<string, string[]>> = ' + js(CHICOS) + ';\n\n'
    '/** «estado|clave» → nombre de los municipios de México. */\n'
    'export const MUNICIPIOS: Record<string, string> = ' + js(MUNICIPIOS) + ';\n\n'
    '/** «estado|clave» de las localidades de México. */\n'
    'export const LOCALIDADES: string[] = ' + js(LOCALIDADES) + ';\n\n'
    'export const ESTADOS_MEX: string[] = ' + js(ESTADOS_MEX) + ';\n',
)
escribir('grandes.ts', 'export const GRANDES = ' + js(GRANDES) + ';\n')

for n in ('esquema.ts', 'catalogos.ts', 'grandes.ts'):
    print(n, os.path.getsize(os.path.join(DESTINO, n)), 'bytes')
