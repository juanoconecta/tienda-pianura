'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseNavegador } from '@/lib/supabase/client';

/** Imprime solo una parte de la página ("pedido" o "rotulos"). */
function imprimir(que?: 'pedido' | 'rotulos') {
  if (que) document.body.dataset.imprimir = que;
  window.print();
}

export function ImprimirSolo({ que, texto }: { que: 'pedido' | 'rotulos'; texto: string }) {
  return <button className="btn sm" type="button" onClick={() => imprimir(que)}>{texto}</button>;
}

/** Teléfono y cobro van ocultos por defecto: la hoja va a la fábrica y eso no les hace falta. */
export function MostrarPrivado() {
  const [ver, setVer] = useState(false);
  useEffect(() => { document.body.classList.toggle('ver-privado', ver); }, [ver]);
  return (
    <label className="check no-print"><input type="checkbox" checked={ver} onChange={(e) => setVer(e.target.checked)} /> Mostrar teléfono y cobro en los rótulos (para el reparto)</label>
  );
}

export function AccionesFabrica({ texto, nuevos }: { texto: string; nuevos: number[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [marcando, setMarcando] = useState(false);

  useEffect(() => {
    const limpiar = () => { delete document.body.dataset.imprimir; };
    window.addEventListener('afterprint', limpiar);
    return () => window.removeEventListener('afterprint', limpiar);
  }, []);

  async function copiar() {
    try { await navigator.clipboard.writeText(texto); setMsg('Pedidos copiados. Pegalo donde quieras.'); }
    catch { setMsg('No se pudo copiar. Usá el botón de WhatsApp.'); }
  }

  async function marcar() {
    if (!confirm(`¿Pasar ${nuevos.length} pedido${nuevos.length === 1 ? '' : 's'} de "Nuevo" a "Confirmado"? El cliente lo ve en el seguimiento de su pedido.`)) return;
    setMarcando(true);
    const { error } = await supabaseNavegador().from('pedidos')
      .update({ estado: 'Confirmado', actualizado: new Date().toISOString() })
      .in('id', nuevos).eq('estado', 'Nuevo');
    setMarcando(false);
    if (error) { setMsg('No se pudieron marcar los pedidos. Probá de nuevo.'); return; }
    setMsg('Listo: los pedidos quedaron en Confirmado.');
    router.refresh();
  }

  return (
    <div className="box acciones-fabrica no-print">
      <div className="botones">
        <a className="btn btn-p" href={`https://wa.me/?text=${encodeURIComponent(texto)}`} target="_blank" rel="noopener">Mandar pedidos por WhatsApp</a>
        <button className="btn" type="button" onClick={copiar}>Copiar pedidos</button>
        <button className="btn" type="button" onClick={() => imprimir()}>Imprimir todo o guardar PDF</button>
        {nuevos.length > 0 && (
          <button className="btn" type="button" disabled={marcando} onClick={marcar}>
            {marcando ? 'Marcando…' : `Marcar ${nuevos.length} como pedido${nuevos.length === 1 ? '' : 's'} a fábrica`}
          </button>
        )}
      </div>
      {nuevos.length > 0 && <p className="hint">“Marcar como pedido a fábrica” pasa los pedidos que siguen en Nuevo a Confirmado, así sabés cuáles ya pediste.</p>}
      {msg && <p className="hint" role="status">{msg}</p>}
    </div>
  );
}
