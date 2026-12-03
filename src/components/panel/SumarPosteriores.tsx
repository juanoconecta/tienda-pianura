'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabaseNavegador } from '@/lib/supabase/client';
import { fmt, num } from '@/lib/tienda';
import { fechaLarga } from '@/lib/fabrica';
import type { PedidoPosterior } from '@/lib/panel';

/** Hora argentina en que entró el pedido, "jue 03/12 11:31". */
const entro = (iso: string) => {
  const d = new Date(new Date(iso).getTime() - 3 * 3600e3);
  const dd = d.toISOString();
  return `${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getUTCDay()]} ${dd.slice(8, 10)}/${dd.slice(5, 7)} ${dd.slice(11, 16)}`;
};

/** Aviso con los pedidos que quedaron para una entrega posterior, y botón para sumarlos a esta. */
export function SumarPosteriores({ fecha, ps }: { fecha: string; ps: PedidoPosterior[] }) {
  const router = useRouter();
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  if (!ps.length) return null;

  async function sumar(ids: number[]) {
    setOcupado(true);
    const { error } = await supabaseNavegador().from('pedidos')
      .update({ fecha_entrega: fecha, actualizado: new Date().toISOString() }).in('id', ids);
    setOcupado(false);
    if (error) { setMsg('No se pudo cambiar la fecha. Probá de nuevo.'); return; }
    setMsg('Listo: ' + (ids.length === 1 ? `el pedido #${ids[0]} quedó` : 'los pedidos quedaron') + ` para el ${fechaLarga(fecha)}.`);
    router.refresh();
  }

  return (
    <div className="box alerta no-print posteriores">
      <h3>{ps.length === 1 ? 'Hay 1 pedido' : `Hay ${ps.length} pedidos`} para una entrega posterior</h3>
      <p className="hint">Los pedidos que entran después del cierre van solos a la entrega siguiente. Si querés que vayan en esta, sumalos.</p>
      <ul>
        {ps.map((p) => (
          <li key={p.id}>
            <span><b>#{p.id} · {p.cliente?.nombre || 'Sin nombre'}</b> · {fmt(num(p.total))} · entró el {entro(p.creado)} · iba para el {fechaLarga(p.fecha_entrega)}</span>
            <button className="btn sm" type="button" disabled={ocupado} onClick={() => sumar([p.id])}>Sumar a esta entrega</button>
          </li>
        ))}
      </ul>
      {ps.length > 1 && <button className="btn" type="button" disabled={ocupado} onClick={() => sumar(ps.map((p) => p.id))}>Sumar los {ps.length} a esta entrega</button>}
      {msg && <p className="hint" role="status">{msg}</p>}
    </div>
  );
}
