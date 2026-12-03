import { faltaCobrar, fmt, num, pagadoAntes, sinMarcaPago } from '@/lib/tienda';
import { cargaPorProducto, detalleCarga, fechaLarga, totalCarga, type LineaPedido } from '@/lib/fabrica';
import { AccionesFabrica, ImprimirSolo, MostrarPrivado } from './AccionesFabrica';
import { SumarPosteriores } from './SumarPosteriores';
import type { PedidoPosterior } from '@/lib/panel';

export type PedidoFabrica = {
  id: number; modo: string; cliente: { nombre?: string; telefono?: string; direccion?: string; localidad?: string };
  items: LineaPedido[]; total: number; entrega: string; medio_pago: string; estado_pago: string; estado: string; notas: string | null;
};

const ENTREGA: Record<string, string> = { retiro: 'Retira en Vila', envio: 'Envío', reparto: 'Reparto' };

/** Qué dice el rótulo sobre la plata: pagado, a cuenta corriente o cuánto cobrar. */
function cobro(p: PedidoFabrica) {
  if (p.estado_pago === 'pagado') return { t: 'PAGADO', c: 'ok' };
  if (p.medio_pago === 'cuenta') return { t: 'Cuenta corriente', c: 'ok' };
  const antes = pagadoAntes(p.notas);
  return { t: `COBRAR ${fmt(faltaCobrar(p))}${antes ? ` (ya pagó ${fmt(antes)})` : ''}`, c: 'cobrar' };
}

export function VistaFabrica({ fecha, fechas, ps, posteriores = [] }: { fecha: string; fechas: string[]; ps: PedidoFabrica[]; posteriores?: PedidoPosterior[] }) {
  const carga = cargaPorProducto(ps);
  const kg = carga.reduce((a, c) => a + c.kg, 0);
  const nuevos = ps.filter((p) => p.estado === 'Nuevo').map((p) => p.id);

  // Texto para mandar a la fábrica por WhatsApp o copiar: pedido por pedido, con el total al final.
  const kgTxt = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
  const texto = [
    `Pedidos Tienda Pianura · entrega del ${fechaLarga(fecha)}`,
    `Son ${ps.length} pedido${ps.length === 1 ? '' : 's'}. Por favor armar cada uno por separado y rotular con el número y el nombre.`,
    ...ps.flatMap((p, i) => [
      '',
      `*${i + 1}) Pedido #${p.id} · ${p.cliente?.nombre || 'Sin nombre'}*${p.cliente?.localidad && p.entrega !== 'retiro' ? ` (${p.cliente.localidad})` : ''}`,
      ...(p.items || []).map((l) => `- ${l.nombre}: ${l.detalle}${num(l.kg) > 0 && !/kg/.test(l.detalle) ? ` (${kgTxt(num(l.kg))} kg)` : ''}`),
    ]),
    '',
    '*Total de todos los pedidos*',
    ...carga.map((c) => `- ${c.nombre}: ${totalCarga(c)}`),
    '',
    '¡Gracias!',
  ].join('\n');

  return (
    <div className="fabrica">
      <div className="h1 no-print">
        <div><div className="eyebrow">Pasar a fábrica</div><h1>Pedido de la entrega del {fechaLarga(fecha)}</h1></div>
      </div>
      <p className="hint no-print">Arma los pedidos de ese día uno por uno, con el rótulo de quién es cada uno, para mandar a la fábrica y que la proveeduría los prepare por separado. Abajo está el total por producto. Los pedidos cancelados no entran.</p>
      <form className="tools no-print" method="get">
        <div className="field"><label htmlFor="fecha">Día de entrega</label>
          <select id="fecha" name="fecha" defaultValue={fecha}>{fechas.map((f) => <option key={f} value={f}>{fechaLarga(f)}</option>)}</select>
        </div>
        <button className="btn" type="submit">Ver</button>
      </form>
      <SumarPosteriores fecha={fecha} ps={posteriores} />

      {!ps.length && <div className="box"><b>No hay pedidos para ese día.</b></div>}
      {ps.length > 0 && (
        <>
          <div className="kpis no-print">
            <div className="kpi"><div className="l">Pedidos</div><div className="v">{ps.length}</div></div>
            <div className="kpi"><div className="l">Kilos de queso y ricotta</div><div className="v">{kg.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg</div></div>
            <div className="kpi"><div className="l">Sin pasar a fábrica (Nuevo)</div><div className="v">{nuevos.length}</div></div>
          </div>

          <AccionesFabrica texto={texto} nuevos={nuevos} />

          <div className="box parte-rotulos">
            <div className="cab no-print"><h3>Pedidos para armar, uno por cliente</h3><ImprimirSolo que="rotulos" texto="Imprimir pedidos" /></div>
            <p className="hint no-print">Cada recuadro es un pedido: la proveeduría lo arma por separado, tilda cada producto y pega el recuadro (cortado por la línea punteada) en la bolsa o caja, así se sabe de quién es.</p>
            <div className="print-only"><h1>Pianura · Pedidos para armar · entrega del {fechaLarga(fecha)}</h1></div>
            <MostrarPrivado />
            <div className="rotulos">
              {ps.map((p, i) => {
                const $ = cobro(p);
                const nota = sinMarcaPago(p.notas);
                return (
                  <div className="rotulo" key={p.id}>
                    <div className="r-top"><span className="r-num">#{p.id}</span><span className="r-de">Pedido {i + 1} de {ps.length}</span><span className="r-ent">{ENTREGA[p.entrega] || p.entrega} · {fechaLarga(fecha)}</span></div>
                    <div className="r-nom">{p.cliente?.nombre || 'Sin nombre'}{p.modo === 'may' ? <small> · Mayorista</small> : null}</div>
                    {p.entrega !== 'retiro' && <div className="r-dir">{[p.cliente?.direccion, p.cliente?.localidad].filter(Boolean).join(', ') || 'Sin dirección'}</div>}
                    {p.cliente?.telefono && <div className="r-tel privado">Tel. {p.cliente.telefono}</div>}
                    <ul className="r-items">{(p.items || []).map((l, i) => <li key={i}>☐ {l.nombre} <span>({l.detalle})</span></li>)}</ul>
                    {nota && <div className="r-nota">Nota: {nota}</div>}
                    <div className="r-pie privado"><span>Total {fmt(num(p.total))}</span><b className={$.c}>{$.t}</b></div>
                  </div>
                );
              })}
            </div>
          </div>
          <div className="box parte-pedido">
            <div className="print-only"><h1>Pianura · Total de pedidos · entrega del {fechaLarga(fecha)}</h1></div>
            <div className="cab no-print"><h3>Total de todos los pedidos</h3><ImprimirSolo que="pedido" texto="Imprimir total" /></div>
            <table className="hoja">
              <thead><tr><th>Producto</th><th>Detalle</th><th className="num">Total</th><th className="chk">✓</th></tr></thead>
              <tbody>{carga.map((c) => (
                <tr key={c.codigo}><td><b>{c.nombre}</b></td><td>{detalleCarga(c)}</td><td className="num">{totalCarga(c)}</td><td className="chk">☐</td></tr>
              ))}</tbody>
            </table>
            <p className="hint">{ps.length} pedido{ps.length === 1 ? '' : 's'}: {ps.map((p) => `#${p.id}`).join(', ')}</p>
          </div>

        </>
      )}
    </div>
  );
}
