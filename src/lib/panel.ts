import 'server-only';
import { redirect } from 'next/navigation';
import { perfilActual, STAFF, ADMIN, type Perfil } from './datos';
import { supabaseServidor } from './supabase/server';
import { proximaEntrega, type Config, type DiaSinEntrega } from './tienda';

/** Solo personal de Pianura. Con admin=true, solo dueño o admin. */
export async function exigirPersonal(admin = false): Promise<Perfil> {
  const p = await perfilActual();
  if (!p) redirect('/cuenta');
  if (!STAFF.includes(p.rol) || (admin && !ADMIN.includes(p.rol))) redirect('/');
  return p;
}

/**
 * Día de entrega a mostrar en Hoja de reparto y Pasar a fábrica, y la lista de días para elegir
 * (los que tienen pedidos en las últimas 2 semanas y los próximos).
 * Por defecto: el próximo día con pedidos sin entregar; si no hay, la próxima entrega.
 */
export async function diaDeEntrega(q: string | undefined): Promise<{ fecha: string; fechas: string[] }> {
  const sb = await supabaseServidor();
  const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  const hace14 = new Date(Date.now() - 3 * 3600e3 - 14 * 864e5).toISOString().slice(0, 10);
  const [{ data: conPedidos }, { data: cfg }, { data: dias }] = await Promise.all([
    sb.from('pedidos').select('fecha_entrega,estado').gte('fecha_entrega', hace14).neq('estado', 'Cancelado').order('fecha_entrega'),
    sb.from('config').select('cierre_dia,cierre_hora,entrega_dia').eq('id', 1).single(),
    sb.from('dias_sin_entrega').select('*'),
  ]);
  const fechas = [...new Set((conPedidos ?? []).map((x) => x.fecha_entrega as string).filter(Boolean))];
  const abierta = (conPedidos ?? []).find((x) => x.fecha_entrega >= hoy && x.estado !== 'Entregado')?.fecha_entrega as string | undefined;
  const proxima = cfg ? proximaEntrega(cfg as Pick<Config, 'cierre_dia' | 'cierre_hora' | 'entrega_dia'>, (dias ?? []) as DiaSinEntrega[]).iso : hoy;
  const fecha = q && /^\d{4}-\d{2}-\d{2}$/.test(q) ? q : abierta || proxima;
  if (!fechas.includes(fecha)) fechas.push(fecha);
  fechas.sort();
  return { fecha, fechas };
}

export type PedidoPosterior = { id: number; cliente: { nombre?: string } | null; total: number; fecha_entrega: string; creado: string };

/**
 * Pedidos sin entregar que quedaron para una entrega posterior a `fecha`.
 * Suele pasar con los que entran después del cierre (jueves 10:30): la tienda los manda a la semana
 * siguiente, pero el dueño puede querer sumarlos a esta.
 */
export async function pedidosPosteriores(fecha: string): Promise<PedidoPosterior[]> {
  const hoy = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
  if (fecha < hoy) return [];
  const sb = await supabaseServidor();
  const { data } = await sb.from('pedidos').select('id,cliente,total,fecha_entrega,creado')
    .gt('fecha_entrega', fecha).in('estado', ['Nuevo', 'Confirmado', 'Armando']).order('id');
  return (data ?? []) as PedidoPosterior[];
}
