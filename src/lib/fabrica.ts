import { num } from './tienda';

/** Línea de un pedido, tal como se guarda en pedidos.items. */
export type LineaPedido = { codigo: string; nombre: string; detalle: string; cantidad: number; kg: number };

export type Carga = { codigo: string; nombre: string; kg: number; u: number; det: Record<string, number> };

/** Suma los productos de varios pedidos: total por producto (kg y unidades) y por presentación (horma, caja…). */
export function cargaPorProducto(pedidos: { items: LineaPedido[] | null }[]): Carga[] {
  const carga: Record<string, Carga> = {};
  for (const p of pedidos) for (const l of p.items || []) {
    const c = (carga[l.codigo] ||= { codigo: l.codigo, nombre: l.nombre, kg: 0, u: 0, det: {} });
    if (num(l.kg) > 0) c.kg += num(l.kg); else c.u += num(l.cantidad);
    const m = String(l.detalle || '').match(/^(\d+(?:[.,]\d+)?)\s*(?:×\s*)?(.*?)(?: · .*)?$/);
    const n = m ? Number(m[1].replace(',', '.')) : num(l.cantidad);
    const pres = (m?.[2] || 'u').replace(/^hormas$/, 'horma').replace(/^cajas?/, 'caja');
    c.det[pres] = (c.det[pres] || 0) + n;
  }
  return Object.values(carga).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export const detalleCarga = (c: Carga) => Object.entries(c.det).map(([k, v]) => `${v} × ${k}`).join(' · ');
export const totalCarga = (c: Carga) =>
  `${c.kg > 0 ? `${c.kg.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg` : ''}${c.kg > 0 && c.u > 0 ? ' + ' : ''}${c.u > 0 ? `${c.u} u` : ''}`;

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** "viernes 05/12" a partir de "2026-12-05". */
export const fechaLarga = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()]} ${iso.slice(8)}/${iso.slice(5, 7)}`; };
