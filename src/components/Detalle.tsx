import { NOMBRE_MODALIDAD, NO_REVISADO } from '../core/reglas';
import { avisos, errores, porSeccion, rutaCorta } from '../core/seccion';
import type { Resultado } from '../core/tipos';
import { fecha, numero, plural } from '../formato';

const TIPO: Record<string, string> = { I: 'Ingreso', T: 'Traslado' };

export function Detalle({ r }: { r: Resultado }) {
  if (r.falla) {
    return (
      <article className="detalle" aria-labelledby="detalle-titulo">
        <h2 id="detalle-titulo" className="detalle__archivo">{r.archivo}</h2>
        <div className="estado estado--mal" role="status">
          <strong>No se pudo revisar</strong>
          <span>{r.falla}</span>
        </div>
      </article>
    );
  }
  const e = errores(r);
  const a = avisos(r);
  const grupos = porSeccion(r.hallazgos);

  return (
    <article className="detalle" aria-labelledby="detalle-titulo">
      <header className="detalle__cabeza">
        <h2 id="detalle-titulo" className="detalle__archivo">{r.archivo}</h2>
        <p className="detalle__id">{r.idCCP || 'Sin IdCCP'}</p>
        <ul className="fichas" aria-label="Datos del comprobante">
          <li>{TIPO[r.tipoComprobante] ?? 'Complemento suelto'}</li>
          {r.modalidades.map((m) => <li key={m}>{NOMBRE_MODALIDAD[m][0].toUpperCase() + NOMBRE_MODALIDAD[m].slice(1)}</li>)}
          <li>{r.internacional ? 'Internacional' : 'Nacional'}</li>
          {r.fecha && <li>{fecha(r.fecha)}</li>}
        </ul>
      </header>

      <div className={`estado ${e ? 'estado--mal' : 'estado--bien'}`} role="status">
        <strong>{e ? plural(e, 'error', 'errores') : 'Sin errores'}</strong>
        <span>
          {e
            ? 'El proveedor de certificación rechazaría este comprobante. Corrige cada punto y vuelve a revisarlo.'
            : 'Cumple el esquema, los catálogos y las reglas de la matriz que Porte revisa.'}
          {a > 0 && ` ${plural(a, 'aviso', 'avisos')} para revisar a mano.`}
        </span>
      </div>

      {r.paradas.length > 0 && (
        <section className="bloque" aria-labelledby="ruta-titulo">
          <h3 id="ruta-titulo">Recorrido</h3>
          <ol className="recorrido">
            {r.paradas.map((p, i) => (
              <li key={i} className={`parada parada--${p.tipo === 'Origen' ? 'origen' : 'destino'}`}>
                <span className="parada__tipo">{p.tipo}{p.id && <span className="parada__id"> · {p.id}</span>}</span>
                <span className="parada__lugar">{p.lugar || 'Sin domicilio'}</span>
                <span className="parada__extra">
                  {[p.nombre || p.rfc, p.fecha && fecha(p.fecha), p.distancia !== null && `${numero(p.distancia)} km`].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ol>
          <dl className="datos">
            <div><dt>Distancia total</dt><dd>{r.distancia !== null ? `${numero(r.distancia)} km` : '—'}</dd></div>
            <div><dt>Peso bruto</dt><dd>{r.peso !== null ? `${numero(r.peso)} ${r.unidadPeso.split(' ')[0]}` : '—'}</dd></div>
            <div><dt>Mercancías</dt><dd>{r.mercancias}</dd></div>
          </dl>
        </section>
      )}

      {grupos.map(([s, hs]) => (
        <section key={s} className="bloque" aria-labelledby={`sec-${s}`}>
          <h3 id={`sec-${s}`}>{s} <span className="cuenta">{hs.length}</span></h3>
          <ul className="hallazgos">
            {hs.map((h, i) => (
              <li key={i} className={`hallazgo hallazgo--${h.nivel}`}>
                <span className="hallazgo__codigo">{h.codigo}</span>
                <div>
                  <p className="hallazgo__mensaje">{h.mensaje}</p>
                  <p className="hallazgo__ruta">{rutaCorta(h.ruta)}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <details className="bloque no-revisa">
        <summary>Lo que Porte no puede revisar</summary>
        <ul>
          {NO_REVISADO.map((x) => (
            <li key={x.codigos}><span className="hallazgo__codigo">{x.codigos}</span> {x.texto}</li>
          ))}
        </ul>
      </details>
    </article>
  );
}
