import { useCallback, useEffect, useRef, useState } from 'react';
import { leerArchivos, type Entrada } from './core/archivos';
import { revisarLote } from './core/revisar';
import { csv } from './core/exportar';
import type { Resultado } from './core/tipos';
import { descargar, plural } from './formato';
import { Cargar } from './components/Cargar';
import { Resumen } from './components/Resumen';
import { Lista } from './components/Lista';
import { Detalle } from './components/Detalle';
import { Aviso, abrirDescargo } from './components/Aviso';

export function App() {
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [ignorados, setIgnorados] = useState<string[]>([]);
  const [elegido, setElegido] = useState(0);
  const [avance, setAvance] = useState<{ hechas: number; total: number } | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const detalle = useRef<HTMLDivElement>(null);
  const cuantos = useRef(0);

  const procesar = useCallback(async (entradas: Entrada[], extra: string[] = []) => {
    if (entradas.length === 0 && extra.length === 0) return;
    setAvance({ hechas: 0, total: entradas.length });
    try {
      const nuevos = await revisarLote(entradas, new DOMParser(), (hechas, total) => setAvance({ hechas, total }));
      const inicio = cuantos.current;
      cuantos.current += nuevos.length;
      setResultados((prev) => [...prev, ...nuevos]);
      // Se abre el primero con errores: es el que más conviene ver.
      const i = nuevos.findIndex((r) => r.falla || r.hallazgos.some((h) => h.nivel === 'error'));
      setElegido(inicio + Math.max(i, 0));
      setIgnorados((prev) => [...prev, ...extra]);
    } finally {
      setAvance(null);
    }
  }, []);

  const cargarArchivos = useCallback(async (lista: File[]) => {
    const { entradas, ignorados: ign } = await leerArchivos(lista);
    await procesar(entradas, ign);
  }, [procesar]);

  const cargarEjemplos = useCallback(async () => {
    const base = import.meta.env.BASE_URL;
    const nombres: string[] = await (await fetch(`${base}ejemplos/indice.json`)).json();
    const entradas = await Promise.all(nombres.map(async (n) => ({ nombre: n, texto: await (await fetch(`${base}ejemplos/${encodeURIComponent(n)}`)).text() })));
    await procesar(entradas);
  }, [procesar]);

  // Soltar archivos en cualquier parte de la página
  useEffect(() => {
    const sobre = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      setArrastrando(true);
    };
    const fuera = (e: DragEvent) => { if (!e.relatedTarget) setArrastrando(false); };
    const soltar = (e: DragEvent) => {
      e.preventDefault();
      setArrastrando(false);
      if (e.dataTransfer?.files.length) void cargarArchivos([...e.dataTransfer.files]);
    };
    window.addEventListener('dragover', sobre);
    window.addEventListener('dragleave', fuera);
    window.addEventListener('drop', soltar);
    return () => {
      window.removeEventListener('dragover', sobre);
      window.removeEventListener('dragleave', fuera);
      window.removeEventListener('drop', soltar);
    };
  }, [cargarArchivos]);

  const elegir = (i: number) => {
    setElegido(i);
    // En pantallas angostas el detalle queda abajo de la lista.
    if (window.matchMedia('(max-width: 979px)').matches) detalle.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const reiniciar = () => {
    cuantos.current = 0;
    setResultados([]); setIgnorados([]); setElegido(0);
  };

  const vacio = resultados.length === 0;
  const actual = resultados[elegido];

  return (
    <div className="app">
      <header className="cabecera">
        <a className="marca" href="./" onClick={(e) => { e.preventDefault(); reiniciar(); }}>
          <img className="marca__logo" src="favicon.svg" alt="" width="34" height="34" />
          <span>Porte</span>
        </a>
        {!vacio && (
          <div className="cabecera__acciones">
            <label className="boton">
              Agregar archivos
              <input type="file" multiple accept=".xml,.zip" hidden onChange={(e) => { if (e.target.files) void cargarArchivos([...e.target.files]); e.target.value = ''; }} />
            </label>
            <button type="button" className="boton boton--principal" onClick={() => descargar('porte-revision.csv', csv(resultados), 'text/csv;charset=utf-8')}>Descargar reporte CSV</button>
            <button type="button" className="boton boton--quieto" onClick={reiniciar}>Empezar de nuevo</button>
          </div>
        )}
      </header>

      {avance && (
        <div className="avance" role="status">
          Revisando {plural(avance.total, 'archivo', 'archivos')}… {avance.hechas} de {avance.total}
          <progress max={avance.total} value={avance.hechas} />
        </div>
      )}

      {vacio ? (
        !avance && <Cargar alElegir={cargarArchivos} alEjemplos={cargarEjemplos} alPegar={(t) => void procesar([{ nombre: 'XML pegado', texto: t }])} />
      ) : (
        <main className="contenido">
          <Resumen resultados={resultados} ignorados={ignorados} />
          <div className={resultados.length > 1 ? 'revision' : 'revision revision--uno'}>
            {resultados.length > 1 && <Lista resultados={resultados} elegido={elegido} alElegir={elegir} />}
            <div ref={detalle} className="revision__detalle">{actual && <Detalle key={elegido} r={actual} />}</div>
          </div>
        </main>
      )}

      <Aviso
        clave="porte:descargo:v1"
        nombre="Porte"
        fuenteOficial="el SAT (la documentación técnica del complemento Carta Porte y su matriz de errores), tu proveedor de certificación o tu contador"
        especificos={[
          <><strong>Que Porte no encuentre errores no garantiza que el PAC timbre el comprobante.</strong> Revisa lo que publica el SAT, no todo: no consulta la lista de RFC inscritos ni el catálogo de colonias, y no verifica el sello ni el resto del CFDI 4.0.</>,
          <><strong>Los catálogos y reglas son los del 15 de diciembre de 2026.</strong> El SAT los actualiza seguido; si cambian, Porte puede quedarse atrás hasta su siguiente versión.</>,
        ]}
      />
      {arrastrando && <div className="soltar" aria-hidden="true"><p>Suelta aquí tus XML o ZIP</p></div>}

      <footer className="pie">
        <p>Porte revisa tus archivos en este navegador: no se suben a ningún servidor y siguen aquí solo mientras la página esté abierta.</p>
        <p>Usa el esquema, los catálogos y la matriz de errores que publica el SAT para Carta Porte 3.1. Los resultados pueden tener errores: <button type="button" className="enlace-descargo" onClick={abrirDescargo}>descargo de responsabilidad</button>. <a href="https://github.com/ChristianIvanDev/porte" rel="noopener" target="_blank">Código en GitHub</a></p>
      </footer>
    </div>
  );
}
