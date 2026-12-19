# Fuentes

Porte usa solo documentos oficiales del SAT. Están en la página del complemento Carta Porte, en la pestaña «Información especializada»: https://www.sat.gob.mx/portal/public/tramites/complemento-carta-porte

## Esquema y catálogos

- [CartaPorte31.xsd](https://www.sat.gob.mx/sitio_internet/cfd/CartaPorte/CartaPorte31.xsd), del 17 de junio de 2024: los nodos, atributos, patrones y límites del complemento.
- [catCartaPorte.xsd](https://www.sat.gob.mx/sitio_internet/cfd/catalogos/CartaPorte/catCartaPorte.xsd), del 15 de diciembre de 2026: las claves válidas de cada catálogo del complemento.
- [catCFDI.xsd](https://www.sat.gob.mx/sitio_internet/cfd/catalogos/catCFDI.xsd): países, monedas, unidades, estados, códigos postales y objeto de impuesto.
- [catComExt.xsd](https://www.sat.gob.mx/sitio_internet/cfd/catalogos/ComExt/catComExt.xsd): fracciones arancelarias.
- [tdCFDI.xsd](https://www.sat.gob.mx/sitio_internet/cfd/tipoDatos/tdCFDI/tdCFDI.xsd): los tipos comunes (RFC, fechas, importes, textos).
- [Catálogos del complemento (XLS)](https://ampocdevbuk01a.s3.us-east-1.amazonaws.com/Catalogos_Carta_Porte31_ccb58663f4.xls), del 15 de diciembre de 2026. De aquí salen las descripciones y las columnas que usan las reglas:
  - el sentido de cada régimen aduanero;
  - si una configuración vehicular lleva remolque;
  - si una clave de producto es material peligroso;
  - el medio de transporte y el nombre de cada estación;
  - si un tipo de servicio ferroviario lleva contenedor;
  - los municipios y localidades de cada estado.

Cuando el XSD y el Excel no coinciden, Porte acepta las claves del XSD, que es lo que valida el proveedor de certificación, y usa el Excel solo para las columnas extra.

## Reglas

- [Matriz de errores (XLS)](https://ampocdevbuk01a.s3.us-east-1.amazonaws.com/Matriz_Errores_CCP_V31_15d77ee8eb.xls), del 17 de junio de 2024: las reglas CP101 a CP204 que aplica el proveedor de certificación. Porte usa sus códigos en cada hallazgo.
- [Instructivo de llenado para autotransporte](https://ampocdevbuk01a.s3.us-east-1.amazonaws.com/Instructivo_Complemento_Carta_Porte_Autotransporte_31_20250430_993c8b3059.pdf), del 30 de abril de 2025. Hay también instructivos para marítimo, aéreo y ferroviario en la misma página.

## Decisiones propias

- **CP129.** La matriz pide al menos cinco ubicaciones de destino cuando hay transporte ferroviario. Porte lo marca como aviso y no como error, para que lo confirmes con tu proveedor de certificación.
- **CP174.** Del pedimento se revisa el formato y que el año no sea futuro. Los catálogos de aduanas, patentes y consecutivos no se incluyen.
- **CP149 a CP152, CP126 y CP191.** Las sumas se comparan a la milésima.
