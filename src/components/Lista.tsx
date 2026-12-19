import { useMemo, useState } from 'react';
import { errores } from '../core/seccion';
import type { Resultado } from '../core/tipos';

interface Props {
  resultados: Resultado[];
  elegido: number;
  alElegir: (i: number) => void;
}

const estado = (r: Resultado) => (r.falla ? 'falla' : errores(r) ? 'mal' : 'bien');

export function Lista({ resultados, elegido, alElegir }: Props) {
  const [soloErrores, setSoloErrores] = useState(false);
  const [busca, setBusca] = useState('');
  const filas = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return resultados
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => (!soloErrores || estado(r) !== 'bien') && (!q || r.archivo.toLowerCase().includes(q) || r.idCCP.toLowerCase().includes(q)));
  }, [resultados, soloErrores, busca]);

  return (
    <nav className="lista" aria-label="Archivos revisados">
      <div className="lista__filtros">
        <input type="search" placeholder="Buscar archivo o IdCCP" aria-label="Buscar archivo o IdCCP" value={busca} onChange={(e) => setBusca(e.target.value)} />
        <label className="casilla">
          <input type="checkbox" checked={soloErrores} onChange={(e) => setSoloErrores(e.target.checked)} />
          Solo con errores
        </label>
      </div>
      {filas.length === 0 ? (
        <p className="vacio">Ningún archivo coincide.</p>
      ) : (
        <ul className="lista__archivos">
          {filas.map(({ r, i }) => {
            const e = estado(r);
            const n = errores(r);
            return (
              <li key={i}>
                <button type="button" className="archivo" aria-current={i === elegido ? 'true' : undefined} onClick={() => alElegir(i)}>
                  <span className={`punto punto--${e}`} aria-hidden="true" />
                  <span className="archivo__nombre">{r.archivo}</span>
                  <span className={`archivo__estado archivo__estado--${e}`}>{e === 'falla' ? 'No se leyó' : e === 'mal' ? `${n} ${n === 1 ? 'error' : 'errores'}` : 'Sin errores'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}
