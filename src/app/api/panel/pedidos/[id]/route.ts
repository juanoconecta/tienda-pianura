import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { perfilActual, ADMIN } from '@/lib/datos';
import { CONTROLAR_STOCK, calcular, consumo, conMarcaPago, conStockCombos, fmt, num, pagadoAntes, type Carrito, type Config, type Cupon, type Modo, type Producto, type Zona } from '@/lib/tienda';

export const dynamic = 'force-dynamic';

const err = (error: string, status = 400) => NextResponse.json({ error }, { status });
type Item = { clave: string; codigo: string; precio: number };

/**
 * El dueño (o admin) cambia los productos de un pedido en cualquier estado menos Cancelado.
 * Body: { carrito: { clave: cantidad }, simular?: true }. Con simular solo devuelve cómo quedaría.
 * Lo que ya estaba en el pedido conserva su precio; lo nuevo va a precio de lista de hoy.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const perfil = await perfilActual();
  if (!perfil || !ADMIN.includes(perfil.rol)) return err('Solo el dueño puede editar pedidos.', 403);
  const id = Number((await params).id);
  const body = await req.json().catch(() => null);
  if (!Number.isInteger(id) || !body || typeof body.carrito !== 'object' || !body.carrito) return err('Pedido inválido.');

  const carrito: Carrito = {};
  for (const [k, q] of Object.entries(body.carrito as Record<string, unknown>).slice(0, 80)) {
    const n = Number(q);
    if (typeof k === 'string' && k.length <= 20 && Number.isFinite(n) && n > 0 && n < 10000) carrito[k] = n;
  }
  if (!Object.keys(carrito).length) return err('El pedido no puede quedar vacío. Si no lo quiere más, cancelalo.');

  const sb = supabaseAdmin();
  const { data: ped } = await sb.from('pedidos').select('*').eq('id', id).maybeSingle();
  if (!ped) return err('No encontramos ese pedido.', 404);
  if (ped.estado === 'Cancelado') return err('El pedido está cancelado. Volvelo a una columna antes de editarlo.');

  const [pr, cf, cu, zn] = await Promise.all([
    sb.from('productos').select('*'),
    sb.from('config').select('*').eq('id', 1).single(),
    ped.cupon ? sb.from('cupones').select('*').eq('codigo', ped.cupon).maybeSingle() : Promise.resolve({ data: null }),
    ped.entrega === 'envio' ? sb.from('zonas_envio').select('localidad,costo').eq('localidad', ped.cliente?.localidad ?? '').maybeSingle() : Promise.resolve({ data: null }),
  ]);
  if (pr.error || cf.error) return err('No pudimos leer la lista de precios. Probá de nuevo.', 500);
  const todos = pr.data as Producto[];
  const productos = Object.fromEntries(conStockCombos(todos).map((p) => [p.codigo, p]));
  const reales = Object.fromEntries(todos.map((p) => [p.codigo, p]));
  const viejos = (ped.items ?? []) as Item[];
  const precios = Object.fromEntries(viejos.filter((l) => l.clave).map((l) => [l.clave, num(l.precio)]));
  // Si el envío ya no está en la lista de zonas, se mantiene el costo que se cobró.
  const zona = ped.entrega === 'envio' ? ((zn.data as Zona | null) ?? { localidad: ped.cliente?.localidad ?? '', costo: num(ped.envio) }) : null;

  const t = calcular(carrito, productos, ped.modo as Modo, cf.data as Config, { cupon: cu.data as Cupon | null, entrega: ped.entrega, zona, precios, viejas: true });
  if (!t.lineas.length) return err('Ninguno de esos productos tiene precio cargado.');

  const totalViejo = num(ped.total);
  const diferencia = t.total - totalViejo;
  const items = t.lineas.map((l) => ({ clave: l.clave, codigo: l.codigo, nombre: l.nombre, detalle: l.detalle, cantidad: l.cantidad, precio: l.precio, kg: l.kg, subtotal: l.subtotal }));

  // Cobro: si ya estaba pagado y ahora sale más, queda pendiente la diferencia.
  const yaPago = ped.estado_pago === 'pagado' ? totalViejo : pagadoAntes(ped.notas);
  const resumen = { items, subtotal: t.subtotal, descuento: t.descuentoVolumen + t.descuentoCupon, iva: t.iva, envio: t.envio, total: t.total, diferencia, yaPago, falta: Math.max(0, t.total - yaPago), devolver: Math.max(0, yaPago - t.total) };
  if (body.simular) return NextResponse.json(resumen);

  const cambios: Record<string, unknown> = {
    items, subtotal: t.subtotal, descuento: resumen.descuento, iva: t.iva, envio: t.envio, total: t.total,
    stock_usado: consumo(t.lineas, reales), actualizado: new Date().toISOString(),
  };
  if (ped.estado_pago === 'pagado' && t.total > totalViejo + 0.5) {
    cambios.estado_pago = 'pendiente';
    cambios.notas = conMarcaPago(ped.notas, totalViejo);
  }
  const { error } = await sb.from('pedidos').update(cambios).eq('id', id);
  if (error) return err('No se pudo guardar el cambio. Probá de nuevo.', 500);

  // Cuenta corriente y stock acompañan la diferencia.
  const usadoViejo = (ped.stock_usado ?? {}) as Record<string, number>;
  const usadoNuevo = cambios.stock_usado as Record<string, number>;
  await Promise.all([
    ped.medio_pago === 'cuenta' && ped.usuario && diferencia ? sb.rpc('cargar_cuenta', { p_usuario: ped.usuario, p_monto: diferencia }) : null,
    ...(CONTROLAR_STOCK ? [...new Set([...Object.keys(usadoViejo), ...Object.keys(usadoNuevo)])] : [])
      .map((c) => ({ c, d: num(usadoNuevo[c]) - num(usadoViejo[c]) }))
      .filter((x) => Math.abs(x.d) > 1e-9)
      .map((x) => sb.rpc('descontar_stock', { p_codigo: x.c, p_cantidad: x.d })),
  ]);

  return NextResponse.json({ ...resumen, aviso: resumen.falta > 0 && yaPago > 0 ? `Ya había pagado ${fmt(yaPago)}. Falta cobrar ${fmt(resumen.falta)}.` : resumen.devolver > 0 ? `Ya había pagado ${fmt(yaPago)}. Hay que devolverle ${fmt(resumen.devolver)}.` : '' });
}
