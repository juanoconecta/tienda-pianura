// Reglas de la tienda que usan el navegador y el servidor por igual.
// El servidor vuelve a calcular todo antes de guardar un pedido: los precios del navegador nunca se aceptan tal cual.

export type Modo = 'min' | 'may';

export type Producto = {
  codigo: string;
  nombre: string;
  familia: string;
  unidad: 'kg' | 'u';
  orden: number;
  color: string;
  imagen: string;
  descripcion: string;
  precio_mayorista: number;
  paso_mayorista: number;
  envase_mayorista: string;
  precio_kg: number | null;
  precio_medio: number | null;
  precio_cuarto: number | null;
  precio_horma: number | null;
  kg_horma: number | null;
  etiqueta_horma: string;
  precio_unidad: number | null;
  stock: number;
  publicado: boolean;
  /** Solo combos: productos que incluye (kg para quesos, unidades para el resto). */
  componentes?: Componente[] | null;
  stock_minimo?: number | null;
};

export type Componente = { codigo: string; cantidad: number };

export type Config = {
  banco_alias: string;
  banco_cbu: string;
  banco_titular: string;
  banco_cuit: string;
  banco_nombre: string;
  whatsapp: string;
  minimo_mayorista: number;
  descuento_volumen_kg: number;
  descuento_volumen_pct: number;
  envio_gratis_desde: number;
  cierre_dia: number;
  cierre_hora: string;
  entrega_dia: number;
  lista_nombre: string;
};

/** Columnas de config que puede leer el público (mails_dueno queda fuera). */
export const CONFIG_PUBLICA = 'banco_alias,banco_cbu,banco_titular,banco_cuit,banco_nombre,whatsapp,minimo_mayorista,descuento_volumen_kg,descuento_volumen_pct,envio_gratis_desde,cierre_dia,cierre_hora,entrega_dia,lista_nombre';

export type Zona = { localidad: string; costo: number };
export type DiaSinEntrega = { fecha: string; motivo: string; fecha_alternativa: string | null };

export const COMBOS = 'Combos y promos';
/** Hasta qué día (inclusive) se ve el banner de Navidad en la portada. */
export const NAVIDAD_HASTA = '2026-12-31';
export const FAMILIAS = [COMBOS, 'Quesos blandos', 'Pasta hilada', 'Quesos semiduros', 'Quesos duros', 'Ricotta y crema', 'Dulce de leche'];

export const num = (v: unknown) => (v === null || v === undefined ? 0 : Number(v));
/** Color de texto legible sobre un color de fondo. */
export function tinta(hex: string) {
  const v = parseInt(hex.slice(1), 16), r = v >> 16, g = (v >> 8) & 255, b = v & 255;
  return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#2B2725' : '#FFFFFF';
}
export const fmt = (n: number) => '$ ' + Math.round(n).toLocaleString('es-AR');
const r100 = (n: number) => Math.round(n / 100) * 100;

/** Quesos que la fábrica también despacha en octavos de horma. */
export const CON_OCTAVO = ['QHO', 'QRE'];
/** Productos que la fábrica solo despacha por horma entera (la ricotta, desde dic. 2026). */
export const SOLO_ENTERA = ['RIC'];

/**
 * Presentaciones minoristas de un queso. La fábrica despacha por fracción de horma (¼, ½ y entera;
 * Holanda y Reggianito también ⅛), así que los quesos con peso de horma se venden así.
 * Los que todavía no tienen peso de horma cargado siguen por ¼ kg, ½ kg y 1 kg.
 * Con viejas = true se suman las presentaciones por kilo, para recalcular pedidos hechos antes del cambio.
 */
export type Presentacion = { k: string; l: string; kg: number; precio: number; aprox?: boolean };
export function presentaciones(p: Producto, viejas = false): Presentacion[] {
  if (p.unidad !== 'kg' || !p.precio_kg) return [];
  const porKg: Presentacion[] = [];
  if (p.precio_cuarto) porKg.push({ k: 'c', l: '¼ kg', kg: 0.25, precio: num(p.precio_cuarto) });
  if (p.precio_medio) porKg.push({ k: 'm', l: '½ kg', kg: 0.5, precio: num(p.precio_medio) });
  porKg.push({ k: 'k', l: '1 kg', kg: 1, precio: num(p.precio_kg) });
  const hkg = num(p.kg_horma);
  if (!p.precio_horma || !hkg) return porKg;
  const a: Presentacion[] = viejas ? [...porKg] : [];
  if (SOLO_ENTERA.includes(p.codigo)) {
    a.push({ k: 'H', l: 'Horma entera', kg: hkg, precio: num(p.precio_horma), aprox: true });
  } else if (p.etiqueta_horma === 'Horma entera') {
    // ⅛ y ¼ de horma: al precio por kg. Media horma: 5 % menos. Horma entera: el precio de la lista (8 % menos).
    if (CON_OCTAVO.includes(p.codigo)) a.push({ k: 'o', l: '⅛ horma', kg: hkg / 8, precio: r100((hkg / 8) * num(p.precio_kg)), aprox: true });
    a.push({ k: 'q', l: '¼ horma', kg: hkg / 4, precio: r100((hkg / 4) * num(p.precio_kg)), aprox: true });
    a.push({ k: 'h', l: '½ horma', kg: hkg / 2, precio: r100((hkg / 2) * num(p.precio_kg) * 0.95), aprox: true });
    a.push({ k: 'H', l: 'Horma entera', kg: hkg, precio: num(p.precio_horma), aprox: true });
  } else {
    a.push({ k: 'H', l: p.etiqueta_horma, kg: hkg, precio: num(p.precio_horma), aprox: true });
  }
  return a;
}

// ---------- Combos ----------
export const esCombo = (p: Producto) => Array.isArray(p.componentes) && p.componentes.length > 0;

/** Cuántos combos se pueden armar con el stock de sus componentes. */
export function stockCombo(p: Producto, idx: Record<string, Producto>) {
  if (!esCombo(p)) return num(p.stock);
  return Math.max(0, Math.min(...p.componentes!.map((c) => {
    const x = idx[c.codigo];
    return x && num(c.cantidad) > 0 ? Math.floor((num(x.stock) + 1e-9) / num(c.cantidad)) : 0;
  })));
}

/** Lo que costarían los componentes comprados por separado (lista minorista). */
export function precioSuelto(p: Producto, idx: Record<string, Producto>) {
  return (p.componentes ?? []).reduce((a, c) => {
    const x = idx[c.codigo];
    if (!x) return a;
    const n = num(c.cantidad);
    if (x.unidad !== 'kg') return a + num(x.precio_unidad) * n;
    // Si coincide con una fracción de horma (±20 %), vale lo que cuesta esa fracción suelta en la tienda.
    const f = presentaciones(x).find((pr) => pr.kg > 0 && Math.abs(pr.kg / n - 1) <= 0.2);
    return a + (f ? f.precio : num(x.precio_kg) * n);
  }, 0);
}

/** Peso aproximado para mostrar: "≈ 900 g", "≈ 1 kg", "≈ 3,5 kg". */
function pesoAprox(kg: number) {
  if (kg < 1) return `≈ ${Math.round((kg * 1000) / 50) * 50} g`;
  return `≈ ${String(Math.round(kg * 10) / 10).replace('.', ',')} kg`;
}

const FRACCIONES: [number, string][] = [[1 / 8, '⅛ horma de'], [1 / 4, '¼ horma de'], [1 / 2, '½ horma de'], [1, 'Horma entera de']];

/** Lo que trae un combo, una línea por producto: "¼ horma de Queso Port Salut (≈ 900 g)", "2 × Crema…". */
export function itemsCombo(p: Producto, idx: Record<string, Producto>) {
  return (p.componentes ?? []).map((c) => {
    const x = idx[c.codigo];
    const n = num(c.cantidad);
    const nombre = x?.nombre ?? c.codigo;
    if (x?.unidad !== 'kg') return n === 1 ? nombre : `${n} × ${nombre}`;
    const hkg = num(x.kg_horma);
    // Si la cantidad coincide (±20 %) con una fracción de horma, se muestra como la despacha la fábrica.
    const f = hkg > 0 ? FRACCIONES.find(([fr]) => Math.abs(n / hkg / fr - 1) <= 0.2) : undefined;
    return f ? `${f[1]} ${nombre} (${pesoAprox(n)})` : `${nombre} (${pesoAprox(n)})`;
  });
}

export function detalleCombo(p: Producto, idx: Record<string, Producto>) {
  return itemsCombo(p, idx).join(' + ');
}

/** Combos con su stock calculado desde los componentes. */
export function conStockCombos(ps: Producto[]) {
  const idx = Object.fromEntries(ps.map((p) => [p.codigo, p]));
  return ps.map((p) => (esCombo(p) ? { ...p, stock: stockCombo(p, idx) } : p));
}

/** Kg o unidades que consume una línea, repartidos por producto real (abre los combos). */
export function consumo(lineas: { codigo: string; kg: number; cantidad: number }[], idx: Record<string, Producto>) {
  const u: Record<string, number> = {};
  for (const l of lineas) {
    const p = idx[l.codigo];
    if (p && esCombo(p)) for (const c of p.componentes!) u[c.codigo] = (u[c.codigo] || 0) + num(c.cantidad) * l.cantidad;
    else u[l.codigo] = (u[l.codigo] || 0) + (l.kg || l.cantidad);
  }
  return u;
}

/** Venta por encargo: false = no se limita por stock (se junta lo pedido y se busca en fábrica). true = se controla y descuenta stock. */
export const CONTROLAR_STOCK = false;

/** Debajo de este stock se avisa (si no se cargó, 10 kg o 12 unidades). */
export const minimoDe = (p: Pick<Producto, 'unidad' | 'stock_minimo'>) => (p.stock_minimo === null || p.stock_minimo === undefined ? (p.unidad === 'kg' ? 10 : 12) : num(p.stock_minimo));

export const precioMinorista = (p: Producto) => (p.unidad === 'u' ? num(p.precio_unidad) : num(p.precio_kg));
export const visibleEn = (p: Producto, modo: Modo) =>
  p.publicado && (modo === 'may' ? num(p.precio_mayorista) > 0 : precioMinorista(p) > 0);

/** Clave de carrito: mayorista "QCR" (cantidad en kg o unidades); minorista "QCR|m" (cantidad = cuántas) o "C20". */
export type Carrito = Record<string, number>;

export type Linea = { clave: string; codigo: string; nombre: string; detalle: string; cantidad: number; precio: number; kg: number; subtotal: number; aprox: boolean };

export function linea(clave: string, cantidad: number, prod: Producto | undefined, modo: Modo, viejas = false): Linea | null {
  if (!prod || !(cantidad > 0)) return null;
  const [, pres] = clave.split('|');
  if (modo === 'may') {
    if (pres || num(prod.precio_mayorista) <= 0) return null;
    const paso = num(prod.paso_mayorista) || 1;
    const q = Math.round(cantidad / paso) * paso;
    if (q <= 0) return null;
    const unidades = q / paso;
    const detalle = prod.unidad === 'kg'
      ? `${unidades} ${unidades === 1 ? 'horma' : 'hormas'} · ${q.toLocaleString('es-AR')} kg aprox.`
      : paso === 1 ? `${q} u` : `${unidades} × ${prod.envase_mayorista || 'caja'}`;
    const precio = num(prod.precio_mayorista);
    return { clave, codigo: prod.codigo, nombre: prod.nombre, detalle, cantidad: q, precio, kg: prod.unidad === 'kg' ? q : 0, subtotal: precio * q, aprox: prod.unidad === 'kg' };
  }
  const n = Math.floor(cantidad);
  if (n <= 0) return null;
  if (pres) {
    const ps = presentaciones(prod, viejas).find((x) => x.k === pres);
    if (!ps) return null;
    return { clave, codigo: prod.codigo, nombre: prod.nombre, detalle: `${n} × ${ps.l}`, cantidad: n, precio: ps.precio, kg: ps.kg * n, subtotal: ps.precio * n, aprox: !!ps.aprox };
  }
  if (prod.unidad !== 'u') return null;
  const precio = num(prod.precio_unidad);
  if (!precio) return null;
  return { clave, codigo: prod.codigo, nombre: prod.nombre, detalle: `${n} u`, cantidad: n, precio, kg: 0, subtotal: precio * n, aprox: false };
}

/** Kg de un queso que ya hay en el carrito, sumando todas sus presentaciones. */
export function kgEnCarrito(carrito: Carrito, p: Producto, modo: Modo) {
  return Object.entries(carrito).reduce((a, [k, q]) => {
    if (k.split('|')[0] !== p.codigo) return a;
    const l = linea(k, q, p, modo);
    return a + (l ? l.kg : 0);
  }, 0);
}

export type Cupon = { codigo: string; porcentaje: number | null; envio_gratis: boolean; solo: Modo | null };

export type Totales = {
  lineas: Linea[];
  subtotal: number;
  descuentoVolumen: number;
  descuentoCupon: number;
  neto: number;
  iva: number;
  envio: number;
  total: number;
  kg: number;
  faltaMinimo: number;
};

export function calcular(carrito: Carrito, productos: Record<string, Producto>, modo: Modo, cfg: Config, opts: { cupon?: Cupon | null; entrega?: 'retiro' | 'envio' | 'reparto'; zona?: Zona | null; precios?: Record<string, number>; viejas?: boolean }): Totales {
  const lineas = Object.entries(carrito)
    .map(([k, q]) => linea(k, q, productos[k.split('|')[0]], modo, opts.viejas))
    .filter((l): l is Linea => !!l)
    // Al editar un pedido, lo que ya estaba conserva el precio con que se pidió.
    .map((l) => (opts.precios && opts.precios[l.clave] !== undefined ? { ...l, precio: opts.precios[l.clave], subtotal: opts.precios[l.clave] * l.cantidad } : l));
  const subtotal = lineas.reduce((a, l) => a + l.subtotal, 0);
  const kg = lineas.reduce((a, l) => a + l.kg, 0);
  const cupon = opts.cupon && (!opts.cupon.solo || opts.cupon.solo === modo) ? opts.cupon : null;
  if (modo === 'may') {
    const descuentoVolumen = kg >= num(cfg.descuento_volumen_kg) ? subtotal * num(cfg.descuento_volumen_pct) / 100 : 0;
    const descuentoCupon = cupon?.porcentaje ? (subtotal - descuentoVolumen) * num(cupon.porcentaje) / 100 : 0;
    const neto = subtotal - descuentoVolumen - descuentoCupon;
    const iva = neto * 0.21;
    return { lineas, subtotal, descuentoVolumen, descuentoCupon, neto, iva, envio: 0, total: Math.round(neto + iva), kg, faltaMinimo: Math.max(0, num(cfg.minimo_mayorista) - (subtotal - descuentoVolumen)) };
  }
  const descuentoCupon = cupon?.porcentaje ? subtotal * num(cupon.porcentaje) / 100 : 0;
  const envioBase = opts.entrega === 'envio' && opts.zona ? num(opts.zona.costo) : 0;
  const envio = subtotal >= num(cfg.envio_gratis_desde) || cupon?.envio_gratis ? 0 : envioBase;
  const neto = subtotal - descuentoCupon;
  return { lineas, subtotal, descuentoVolumen: 0, descuentoCupon, neto, iva: 0, envio, total: Math.round(neto + envio), kg, faltaMinimo: 0 };
}

// ---------- Fecha de entrega ----------
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const ddmm = (d: Date) => String(d.getUTCDate()).padStart(2, '0') + '/' + String(d.getUTCMonth() + 1).padStart(2, '0');

/** Próxima entrega en hora de Argentina (UTC-3): hasta el día y hora de cierre entra en la entrega de esa semana. */
export function proximaEntrega(cfg: Pick<Config, 'cierre_dia' | 'cierre_hora' | 'entrega_dia'>, dias: DiaSinEntrega[], ahora = Date.now()) {
  const ar = new Date(ahora - 3 * 3600e3);
  const [hh, mm] = (cfg.cierre_hora || '10:30').split(':').map(Number);
  const minutos = ar.getUTCHours() * 60 + ar.getUTCMinutes();
  let hastaCierre = (cfg.cierre_dia - ar.getUTCDay() + 7) % 7;
  if (hastaCierre === 0 && minutos >= hh * 60 + mm) hastaCierre = 7;
  const delta = (cfg.entrega_dia - cfg.cierre_dia + 7) % 7 || 7;
  let f = new Date(Date.UTC(ar.getUTCFullYear(), ar.getUTCMonth(), ar.getUTCDate() + hastaCierre + delta, 12));
  let salto: DiaSinEntrega | null = null;
  for (let i = 0; i < 8; i++) {
    const iso = f.toISOString().slice(0, 10);
    const d = dias.find((x) => x.fecha === iso);
    if (!d) break;
    salto = salto || d;
    if (d.fecha_alternativa) { f = new Date(d.fecha_alternativa + 'T12:00:00Z'); break; }
    f = new Date(f.getTime() + 7 * 864e5);
  }
  return { iso: f.toISOString().slice(0, 10), dia: DIAS[f.getUTCDay()], fecha: ddmm(f), salto, cierre: `${DIAS[cfg.cierre_dia]} ${cfg.cierre_hora} h` };
}

export const ESTADOS = ['Nuevo', 'Confirmado', 'Armando', 'En camino', 'Entregado'] as const;

/** Cuando el dueño agranda un pedido ya pagado, en las notas queda "[Ya pagó: $ 10.000]" y el pedido vuelve a pendiente. */
const MARCA_PAGO = /\s*\[Ya pagó: \$ ([\d.]+)\]/;
export function pagadoAntes(notas: string | null | undefined) {
  const m = MARCA_PAGO.exec(notas || '');
  return m ? Number(m[1].replace(/\./g, '')) : 0;
}
export const sinMarcaPago = (notas: string | null | undefined) => (notas || '').replace(MARCA_PAGO, '').trim() || null;
export const conMarcaPago = (notas: string | null | undefined, monto: number) => `${sinMarcaPago(notas) ?? ''} [Ya pagó: ${fmt(monto)}]`.trim();
/** Lo que falta cobrar de un pedido (total menos lo que ya pagó antes de un cambio). */
export const faltaCobrar = (p: { total: number; estado_pago: string; notas?: string | null }) => (p.estado_pago === 'pagado' ? 0 : Math.max(0, Number(p.total) - pagadoAntes(p.notas)));

/** Celular argentino a formato de WhatsApp (549 + área + número, sin 0 ni 15). */
export function waNumero(tel: string) {
  let d = String(tel || '').replace(/\D/g, '');
  if (d.startsWith('549')) return d;
  if (d.startsWith('54')) d = d.slice(2);
  d = d.replace(/^0/, '');
  if (d.length === 12) {
    for (const area of [2, 3, 4]) if (d.slice(area, area + 2) === '15') { d = d.slice(0, area) + d.slice(area + 2); break; }
  }
  return '549' + d;
}

