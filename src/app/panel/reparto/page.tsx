import { diaDeEntrega, exigirPersonal, pedidosPosteriores } from '@/lib/panel';
import { SumarPosteriores } from '@/components/panel/SumarPosteriores';
import { supabaseServidor } from '@/lib/supabase/server';
import { fmt, num } from '@/lib/tienda';
import { cargaPorProducto, detalleCarga, fechaLarga as larga, totalCarga, type LineaPedido } from '@/lib/fabrica';
import { Imprimir } from '@/components/panel/Imprimir';

export const metadata = { title: 'Hoja de reparto · Pianura' };

type P = {
  id: number; modo: string; cliente: { nombre?: string; telefono?: string; direccion?: string; localidad?: string };
  items: LineaPedido[]; total: number; entrega: string; fecha_entrega: string; medio_pago: string; estado_pago: string; estado: string; notas: string | null;
};

const MEDIO: Record<string, string> = { mp: 'Mercado Pago', transferencia: 'Transferencia', cuenta: 'Cuenta corriente' };

export default async function Reparto({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  await exigirPersonal();
  const sb = await supabaseServidor();
  const { fecha, fechas } = await diaDeEntrega((await searchParams).fecha);

  const { data } = await sb.from('pedidos').select('id,modo,cliente,items,total,entrega,fecha_entrega,medio_pago,estado_pago,estado,notas').eq('fecha_entrega', fecha).neq('estado', 'Cancelado').order('id');
  const ps = (data ?? []) as P[];
  const posteriores = await pedidosPosteriores(fecha);

  // Para cargar: total por producto y presentación.
  const cargaL = cargaPorProducto(ps);

  // Grupos: reparto y envío por localidad; retiro aparte.
  const grupos: Record<string, P[]> = {};
  for (const p of ps) {
    const g = p.entrega === 'retiro' ? 'Retiran en Vila' : (p.cliente?.localidad || 'Sin localidad');
    (grupos[g] ||= []).push(p);
  }
  const orden = Object.keys(grupos).sort((a, b) => (a === 'Retiran en Vila' ? 1 : b === 'Retiran en Vila' ? -1 : a.localeCompare(b)));
  const cobrar = ps.filter((p) => p.estado_pago !== 'pagado' && p.medio_pago !== 'cuenta').reduce((a, p) => a + num(p.total), 0);

  return (
    <div className="reparto">
      <div className="h1 no-print">
        <div><div className="eyebrow">Hoja de reparto</div><h1>Entrega del {larga(fecha)}</h1></div>
        <Imprimir />
      </div>
      <form className="tools no-print" method="get">
        <div className="field"><label htmlFor="fecha">Día de entrega</label>
          <select id="fecha" name="fecha" defaultValue={fecha}>{fechas.map((f) => <option key={f} value={f}>{larga(f)}</option>)}</select>
        </div>
        <button className="btn" type="submit">Ver</button>
      </form>
      <SumarPosteriores fecha={fecha} ps={posteriores} />
      <div className="print-only"><h1>Pianura · Reparto del {larga(fecha)}</h1></div>
      <div className="kpis">
        <div className="kpi"><div className="l">Pedidos</div><div className="v">{ps.length}</div></div>
        <div className="kpi"><div className="l">Localidades</div><div className="v">{orden.filter((g) => g !== 'Retiran en Vila').length}</div></div>
        <div className="kpi"><div className="l">A cobrar en la entrega</div><div className="v">{fmt(cobrar)}</div></div>
      </div>
      {!ps.length && <div className="box"><b>No hay pedidos para ese día.</b></div>}
      {ps.length > 0 && (
        <div className="box">
          <h3>Para cargar</h3>
          <table className="hoja">
            <thead><tr><th>Producto</th><th>Detalle</th><th className="num">Total</th><th className="chk">✓</th></tr></thead>
            <tbody>{cargaL.map((c) => (
              <tr key={c.codigo}><td><b>{c.nombre}</b></td><td>{detalleCarga(c)}</td><td className="num">{totalCarga(c)}</td><td className="chk">☐</td></tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {orden.map((g) => (
        <div className="box grupo" key={g}>
          <h3>{g} <small>{grupos[g].length} pedido{grupos[g].length > 1 ? 's' : ''}</small></h3>
          {grupos[g].map((p) => (
            <div className="parada" key={p.id}>
              <div className="r1"><b>#{p.id} · {p.cliente?.nombre}</b><span>{p.estado_pago === 'pagado' ? 'Pagado' : p.medio_pago === 'cuenta' ? 'A cuenta corriente' : `Cobrar ${fmt(num(p.total))}`}</span></div>
              <div className="meta">{[p.cliente?.direccion, p.cliente?.telefono, p.modo === 'may' ? 'Mayorista' : null, MEDIO[p.medio_pago]].filter(Boolean).join(' · ')}</div>
              <div>{(p.items || []).map((l) => `${l.nombre} (${l.detalle})`).join(' · ')}</div>
              {p.notas && <div className="meta">Nota: {p.notas}</div>}
              <div className="firma">Entregado ☐ &nbsp; Firma: ____________________</div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
