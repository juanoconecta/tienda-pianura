import { diaDeEntrega, exigirPersonal } from '@/lib/panel';
import { supabaseServidor } from '@/lib/supabase/server';
import { VistaFabrica, type PedidoFabrica } from '@/components/panel/VistaFabrica';

export const metadata = { title: 'Pasar a fábrica · Pianura' };

export default async function Fabrica({ searchParams }: { searchParams: Promise<{ fecha?: string }> }) {
  await exigirPersonal(true);
  const sb = await supabaseServidor();
  const { fecha, fechas } = await diaDeEntrega((await searchParams).fecha);
  const { data } = await sb.from('pedidos').select('id,modo,cliente,items,total,entrega,medio_pago,estado_pago,estado,notas').eq('fecha_entrega', fecha).neq('estado', 'Cancelado').order('id');
  return <VistaFabrica fecha={fecha} fechas={fechas} ps={(data ?? []) as PedidoFabrica[]} />;
}
