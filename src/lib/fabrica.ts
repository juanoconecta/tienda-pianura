import { num } from './tienda';

/** Línea de un pedido, tal como se guarda en pedidos.items. */
export type LineaPedido = { codigo: string; nombre: string; detalle: string; cantidad: number; kg: number };

export type Carga = { codigo: string; nombre: string; kg: number; u: number; det: Record<string, number>; hormas: number; kgSueltos: number };

/** Fracción de horma de cada presentación (la fábrica despacha ⅛, ¼, ½ y horma entera). */
const FRACCION: Record<string, number> = { '⅛ horma': 1 / 8, '¼ horma': 1 / 4, '½ horma': 1 / 2, 'horma entera': 1, horma: 1 };
export const fraccionDe = (pres: string) => FRACCION[pres.trim().toLowerCase().replace(/^hormas$/, 'horma')];

/** 1,75 → "1 ¾ hormas"; 0,5 → "½ horma". Redondea a octavos. */
const OCTAVOS = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'];
export function hormasTxt(n: number) {
  const o = Math.round(n * 8);
  const e = Math.floor(o / 8), f = OCTAVOS[o % 8];
  const num = [e ? String(e) : '', f].filter(Boolean).join(' ') || '0';
  return `${num} ${o > 8 ? 'hormas' : 'horma'}`;
}

/** Suma los productos de varios pedidos: total por producto (kg y unidades) y por presentación (horma, caja…). */
export function cargaPorProducto(pedidos: { items: LineaPedido[] | null }[]): Carga[] {
  const carga: Record<string, Carga> = {};
  for (const p of pedidos) for (const l of p.items || []) {
    const c = (carga[l.codigo] ||= { codigo: l.codigo, nombre: l.nombre, kg: 0, u: 0, det: {}, hormas: 0, kgSueltos: 0 });
    if (num(l.kg) > 0) c.kg += num(l.kg); else c.u += num(l.cantidad);
    const m = String(l.detalle || '').match(/^(\d+(?:[.,]\d+)?)\s*(?:×\s*)?(.*?)(?: · .*)?$/);
    const n = m ? Number(m[1].replace(',', '.')) : num(l.cantidad);
    const pres = (m?.[2] || 'u').replace(/^hormas$/, 'horma').replace(/^cajas?/, 'caja');
    c.det[pres] = (c.det[pres] || 0) + n;
    const fr = fraccionDe(pres);
    if (fr) c.hormas += n * fr; else if (num(l.kg) > 0) c.kgSueltos += num(l.kg);
  }
  return Object.values(carga).sort((a, b) => a.nombre.localeCompare(b.nombre));
}

export const detalleCarga = (c: Carga) => Object.entries(c.det).map(([k, v]) => `${v} × ${k}`).join(' · ');
/** Total para la fábrica: en hormas; lo pedido por kilo (pedidos de antes del cambio) va aparte en kg. */
export const totalHormas = (c: Carga) =>
  [c.hormas > 0 ? hormasTxt(c.hormas) : '', c.kgSueltos > 0 ? `${c.kgSueltos.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg en trozos` : '', c.u > 0 ? `${c.u} u` : ''].filter(Boolean).join(' + ');
export const totalCarga = (c: Carga) =>
  `${c.kg > 0 ? `${c.kg.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg` : ''}${c.kg > 0 && c.u > 0 ? ' + ' : ''}${c.u > 0 ? `${c.u} u` : ''}`;

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** "viernes 05/12" a partir de "2026-12-05". */
export const fechaLarga = (iso: string) => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()]} ${iso.slice(8)}/${iso.slice(5, 7)}`; };
