import { useState } from 'react';

interface Props {
  alElegir: (f: File[]) => void;
  alEjemplos: () => void;
  alPegar: (texto: string) => void;
}

export function Cargar({ alElegir, alEjemplos, alPegar }: Props) {
  const [pegando, setPegando] = useState(false);
  const [texto, setTexto] = useState('');

  return (
    <main className="inicio">
      <section className="inicio__texto">
        <p className="etiqueta">Complemento Carta Porte 3.1</p>
        <h1>Encuentra los errores de tu carta porte antes que el PAC.</h1>
        <p className="inicio__lead">
          Suelta los XML o un ZIP. Porte revisa cada CFDI con complemento Carta Porte contra el esquema, los catálogos y la matriz de errores del
          SAT, y te dice qué falla, en qué nodo y con el código de la regla para buscarlo.
        </p>
        <div className="inicio__acciones">
          <label className="boton boton--principal boton--grande">
            Elegir archivos
            <input type="file" multiple accept=".xml,.zip" hidden onChange={(e) => { if (e.target.files) alElegir([...e.target.files]); e.target.value = ''; }} />
          </label>
          <button type="button" className="boton boton--grande" onClick={alEjemplos}>Probar con ejemplos</button>
          <button type="button" className="boton boton--grande boton--quieto" aria-expanded={pegando} onClick={() => setPegando((x) => !x)}>Pegar el XML</button>
        </div>
        {pegando && (
          <form
            className="pegar"
            onSubmit={(e) => {
              e.preventDefault();
              if (texto.trim()) alPegar(texto);
            }}
          >
            <label htmlFor="xml-pegado">XML del comprobante o solo el nodo CartaPorte</label>
            <textarea id="xml-pegado" value={texto} onChange={(e) => setTexto(e.target.value)} rows={8} spellCheck={false} placeholder='<cfdi:Comprobante … ><cfdi:Complemento><cartaporte31:CartaPorte Version="3.1" …' />
            <button type="submit" className="boton boton--principal" disabled={!texto.trim()}>Revisar</button>
          </form>
        )}
        <p className="nota">Todo pasa en este navegador: los archivos no se suben a ningún servidor. Sirve para revisar antes de timbrar o para auditar lo que ya se timbró.</p>
      </section>

      <ul className="inicio__puntos">
        <li>
          <h2>La matriz del SAT, regla por regla</h2>
          <p>Distancias que no suman, pesos que no cuadran, remolques que la configuración no admite, figuras sin licencia, pedimentos mal escritos. Cada hallazgo trae su código CP.</p>
        </li>
        <li>
          <h2>Esquema y catálogos oficiales</h2>
          <p>Nodos, orden, atributos obligatorios, patrones y decimales del XSD, y las claves de productos, estaciones, configuraciones, municipios y códigos postales del SAT.</p>
        </li>
        <li>
          <h2>Cientos a la vez</h2>
          <p>Revisa un ZIP completo y mira qué errores se repiten más, para corregir la plantilla de tu sistema y no factura por factura. El reporte sale en CSV.</p>
        </li>
      </ul>
    </main>
  );
}
