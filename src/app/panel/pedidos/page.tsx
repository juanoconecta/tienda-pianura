import { supabaseServidor } from '@/lib/supabase/server';
import { perfilActual, ADMIN } from '@/lib/datos';
import { Kanban, type PedidoK } from '@/components/panel/Kanban';
import type { Producto } from '@/lib/tienda';

export default async function Pedidos() {
  const sb = await supabaseServidor();
  const desde = new Date(Date.now() - 30 * 864e5).toISOString();
  const perfil = await perfilActual();
  const puedeEditar = !!perfil && ADMIN.includes(perfil.rol);
  const [{ data }, { data: prods }] = await Promise.all([
    sb.from('pedidos').select('id,codigo,modo,cliente,items,total,entrega,fecha_entrega,medio_pago,estado_pago,estado,comprobante,notas,creado').or(`estado.neq.Entregado,creado.gte.${desde}`).order('creado', { ascending: false }).limit(300),
    puedeEditar ? sb.from('productos').select('*').eq('publicado', true).order('orden') : Promise.resolve({ data: [] }),
  ]);
  return (
    <>
      <div className="h1"><div><div className="eyebrow">Pedidos</div><h1>Pedidos de la semana</h1></div>{puedeEditar && <a className="btn btn-p" href="/panel/fabrica">Pasar a fábrica</a>}</div>
      <p className="hint">Los pedidos nuevos aparecen solos. Avanzá cada uno de columna a medida que se arma y se entrega. El cliente ve el mismo estado en su link.{puedeEditar ? ' Con “Editar productos” podés agregar o sacar cosas de un pedido en cualquier columna.' : ''}</p>
      <Kanban inicial={(data ?? []) as PedidoK[]} productos={(prods ?? []) as Producto[]} puedeEditar={puedeEditar} />
    </>
  );
}
