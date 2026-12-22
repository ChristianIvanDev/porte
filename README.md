<img src="public/favicon.svg" width="72" height="72" alt="">

# Porte

**Encuentra los errores de tu carta porte antes que el PAC.** Porte revisa CFDI con complemento Carta Porte 3.1. Usa el esquema, los catálogos y la matriz de errores que publica el SAT, y te dice qué falla, en qué nodo y con qué código de regla.

Sueltas los XML o un ZIP y todo pasa en tu navegador: los archivos no se suben a ningún lado.

**Pruébalo:** https://christianivandev.github.io/porte/

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/principal-oscuro.png">
  <img alt="Porte con tres cartas porte revisadas: dos sin errores y un flete con diez errores, su recorrido de Nuevo Laredo a Monterrey y los primeros hallazgos con su código de la matriz del SAT" src="docs/principal-claro.png">
</picture>

## Qué revisa

- **El esquema (XSD) del complemento:**
  - nodos permitidos, su orden y cuántas veces aparecen;
  - atributos obligatorios y atributos que no existen;
  - patrones (IdCCP, RFC, placas, pedimento, fechas), longitudes, decimales, mínimos y máximos;
  - claves de catálogo en cada atributo que lo usa.
- **La matriz de errores del SAT (CP101 a CP204).** Cada hallazgo trae su código para buscarlo en el documento oficial. Por ejemplo:
  - que `TotalDistRec` sea la suma de las distancias a cada destino, y que el origen no lleve distancia;
  - que el peso bruto total cuadre con las mercancías (o con su detalle, en marítimo);
  - que `NumTotalMercancias` cuente bien;
  - que la configuración vehicular admita, exija o prohíba remolque;
  - material peligroso según la clave de producto, con su embalaje y su seguro ambiental;
  - campos de COFEPRIS por sector;
  - transporte internacional: régimen aduanero de entrada o salida, país, vía, tipo de materia, documentación aduanera, formato y año del pedimento;
  - estaciones del medio de transporte correcto y con el nombre del catálogo;
  - figuras: operador con licencia, RFC o identificación fiscal extranjera, partes del transporte del propietario o arrendador;
  - estado, municipio, localidad y código postal de México, y estados de Estados Unidos y Canadá;
  - las reglas del comprobante: traslado en cero con moneda `XXX` y uso `S01`, claves de servicio en un ingreso, complementos que pueden ir juntos.
- **Muchos archivos a la vez.** Lees un ZIP completo y ves qué errores se repiten en varios archivos, que casi siempre vienen de la plantilla del sistema de facturación. El reporte se descarga en CSV.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/hallazgos-oscuro.png">
  <img alt="Detalle de un flete con errores agrupados por sección: datos generales, ubicaciones, mercancías, autotransporte y figuras, cada uno con su código CP y la ruta del atributo" src="docs/hallazgos-claro.png">
</picture>

## Qué no revisa

- Que los RFC estén en la lista de contribuyentes inscritos no cancelados del SAT. Solo revisa su formato.
- La colonia contra el catálogo `c_Colonia`, ni que el código postal corresponda al municipio.
- Que la aduana, la patente y el consecutivo del pedimento existan.
- El sello, el timbre ni el resto del CFDI 4.0 fuera de lo que pide la matriz de Carta Porte. Para el sello y las cuentas de la factura está [Folio](https://github.com/ChristianIvanDev/folio).
- Versiones anteriores del complemento (2.0, 3.0): avisa y no las revisa.

## Datos

Los catálogos son los del SAT publicados el 15 de diciembre de 2026. Los catálogos grandes (productos, fracciones, estaciones, códigos postales) se cargan aparte, la primera vez que se revisa un archivo.

`scripts/catalogos.py` convierte los archivos oficiales en los datos de `src/datos/`. Las direcciones de descarga están en [FUENTES.md](FUENTES.md). Para actualizar:

```sh
pip install xlrd==2.0.1
python scripts/catalogos.py <carpeta con los archivos del SAT>
```

## Descargo de responsabilidad

Al abrir Porte por primera vez hay que aceptar un descargo. Que Porte no encuentre errores no garantiza que el proveedor de certificación timbre el comprobante. Confirma siempre con la documentación del SAT, tu PAC o tu contador.

## Desarrollo

```sh
npm install
npm run dev        # http://localhost:5173
npm test
npm run build
npm run capturas   # con el servidor de desarrollo abierto
```

React, TypeScript y Vite. Los ZIP se abren con [fflate](https://github.com/101arrowz/fflate).

## Licencia

MIT
