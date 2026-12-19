import { errores, frecuentes, rutaCorta } from '../core/seccion';
import type { Resultado } from '../core/tipos';
import { entero } from '../formato';

export function Resumen({ resultados, ignorados }: { resultados: Resultado[]; ignorados: string[] }) {
  const leidos = resultados.filter((r) => !r.falla);
  const conErrores = leidos.filter((r) => errores(r) > 0).length;
  const fallas = resultados.length - leidos.length;
  const top = frecuentes(resultados).filter((f) => f.archivos > 1).slice(0, 8);

  return (
    <>
      <div className="cifras">
        <div className="cifra">
          <p className="cifra__nombre">Archivos revisados</p>
          <p className="cifra__valor">{entero(resultados.length)}</p>
        </div>
        <div className="cifra">
          <p className="cifra__nombre">Sin errores</p>
          <p className="cifra__valor cifra__valor--bien">{entero(leidos.length - conErrores)}</p>
        </div>
        <div className="cifra">
          <p className="cifra__nombre">Con errores</p>
          <p className={`cifra__valor${conErrores ? ' cifra__valor--mal' : ''}`}>{entero(conErrores)}</p>
        </div>
        <div className="cifra">
          <p className="cifra__nombre">No se pudieron leer</p>
          <p className="cifra__valor">{entero(fallas)}</p>
          {ignorados.length > 0 && <p className="cifra__nota">y {entero(ignorados.length)} {ignorados.length === 1 ? 'archivo ignorado' : 'archivos ignorados'} que no son XML ni ZIP</p>}
        </div>
      </div>
      {top.length > 0 && (
        <section className="bloque" aria-labelledby="frecuentes-titulo">
          <h2 id="frecuentes-titulo">Errores que más se repiten</h2>
          <p className="bloque__nota">Si el mismo error sale en muchos archivos, casi siempre viene de la plantilla o la configuración de tu sistema de facturación.</p>
          <ol className="frecuentes">
            {top.map((f) => (
              <li key={`${f.codigo}${f.ejemplo.ruta}`}>
                <span className="hallazgo__codigo">{f.codigo}</span>
                <div>
                  <p className="hallazgo__mensaje">{f.ejemplo.mensaje}</p>
                  <p className="hallazgo__ruta">{rutaCorta(f.ejemplo.ruta)}</p>
                </div>
                <span className="frecuentes__n">{entero(f.archivos)} {f.archivos === 1 ? 'archivo' : 'archivos'}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
    </>
  );
}
