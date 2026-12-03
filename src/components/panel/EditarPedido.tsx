'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { fmt, num, presentaciones, type Carrito, type Producto } from '@/lib/tienda';
import type { PedidoK } from './Kanban';

type Resumen = {
  items: { clave: string; nombre: string; detalle: string; subtotal: number }[];
  subtotal: number; descuento: number; iva: number; envio: number; total: number;
  diferencia: number; yaPago: number; falta: number; devolver: number; aviso?: string; error?: string;
};

/** Opciones para agregar un producto: presentaciones minoristas, unidades o mayorista por kg/caja. */
function opciones(p: Producto, modo: string) {
  if (modo === 'may') return num(p.precio_mayorista) > 0 ? [{ k: p.codigo, l: p.unidad === 'kg' ? 'horma' : p.envase_mayorista || 'unidad', paso: num(p.paso_mayorista) || 1 }] : [];
  if (p.unidad === 'u') return num(p.precio_unidad) > 0 ? [{ k: p.codigo, l: 'unidad', paso: 1 }] : [];
  return presentaciones(p).map((x) => ({ k: `${p.codigo}|${x.k}`, l: x.l, paso: 1 }));
}

/** Ventana para que el dueño agregue o saque productos de un pedido, en cualquier estado. */
export function EditarPedido({ pedido, productos, onClose }: { pedido: PedidoK; productos: Producto[]; onClose: (aviso?: string) => void }) {
  const [carrito, setCarrito] = useState<Carrito>(() => Object.fromEntries((pedido.items || []).map((l) => [l.clave || l.codigo, num(l.cantidad)])));
  const [res, setRes] = useState<Resumen | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [nuevoProd, setNuevoProd] = useState('');
  const [nuevaOpc, setNuevaOpc] = useState('');
  const pedidoN = useRef(0);

  const idx = useMemo(() => Object.fromEntries(productos.map((p) => [p.codigo, p])), [productos]);
  const lista = useMemo(() => productos.filter((p) => p.publicado && opciones(p, pedido.modo).length).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')), [productos, pedido.modo]);
  const opcs = nuevoProd && idx[nuevoProd] ? opciones(idx[nuevoProd], pedido.modo) : [];
  const paso = (clave: string) => (pedido.modo === 'may' ? num(idx[clave.split('|')[0]]?.paso_mayorista) || 1 : 1);

  async function pedir(c: Carrito, simular: boolean) {
    const r = await fetch(`/api/panel/pedidos/${pedido.id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ carrito: c, simular }) });
    return (await r.json().catch(() => ({ error: 'No se pudo conectar. Probá de nuevo.' }))) as Resumen;
  }

  useEffect(() => {
    const n = ++pedidoN.current;
    if (!Object.keys(carrito).length) { setRes(null); setError('El pedido no puede quedar vacío. Si no lo quiere más, cancelalo.'); return; }
    pedir(carrito, true).then((r) => {
      if (n !== pedidoN.current) return;
      if (r.error) { setError(r.error); return; }
      setError(''); setRes(r);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [carrito]);

  function sumar(clave: string, d: number) {
    setCarrito((c) => {
      const q = Math.round(((c[clave] || 0) + d) * 1000) / 1000;
      const n = { ...c };
      if (q > 0) n[clave] = q; else delete n[clave];
      return n;
    });
  }
  function agregar() {
    const o = opcs.find((x) => x.k === nuevaOpc) || opcs[0];
    if (!o) return;
    sumar(o.k, o.paso);
    setNuevoProd(''); setNuevaOpc('');
  }
  async function guardar() {
    setGuardando(true);
    const r = await pedir(carrito, false);
    setGuardando(false);
    if (r.error) { setError(r.error); return; }
    onClose(r.aviso || `Pedido #${pedido.id} actualizado: ${fmt(r.total)}.`);
  }

  const lineas = Object.keys(carrito).map((k) => ({ k, l: res?.items.find((x) => x.clave === k) }));
  const nombreDe = (k: string) => idx[k.split('|')[0]]?.nombre || k;
  return (
    <>
      <div className="scrim" onClick={() => onClose()} />
      <div className="modal editar-pedido" role="dialog" aria-modal="true" aria-label={`Editar pedido #${pedido.id}`}>
        <button className="btn x" type="button" onClick={() => onClose()} aria-label="Cerrar">✕</button>
        <h2>Editar pedido #{pedido.id}</h2>
        <p className="hint" style={{ marginTop: 0 }}>{pedido.cliente?.nombre} · {pedido.estado}. Lo que ya estaba mantiene su precio; lo que agregues va a precio de lista de hoy.</p>

        {lineas.map(({ k, l }) => (
          <div className="vrow" key={k}>
            <div><b>{l?.nombre || nombreDe(k)}</b><div className="meta">{l ? `${l.detalle} · ${fmt(l.subtotal)}` : '…'}</div></div>
            <div className="qty">
              <button type="button" onClick={() => sumar(k, -paso(k))} aria-label="Uno menos">−</button>
              <span>{carrito[k].toLocaleString('es-AR')}</span>
              <button type="button" onClick={() => sumar(k, paso(k))} aria-label="Uno más">+</button>
            </div>
          </div>
        ))}

        <div className="ep-add">
          <select value={nuevoProd} onChange={(e) => { setNuevoProd(e.target.value); setNuevaOpc(''); }} aria-label="Producto para agregar">
            <option value="">Agregar producto…</option>
            {lista.map((p) => <option key={p.codigo} value={p.codigo}>{p.nombre}</option>)}
          </select>
          {opcs.length > 1 && (
            <select value={nuevaOpc || opcs[0].k} onChange={(e) => setNuevaOpc(e.target.value)} aria-label="Presentación">
              {opcs.map((o) => <option key={o.k} value={o.k}>{o.l}</option>)}
            </select>
          )}
          <button className="btn" type="button" disabled={!opcs.length} onClick={agregar}>Agregar</button>
        </div>

        {res && (
          <div className="ep-tot">
            {res.descuento > 0 && <div className="row"><span>Descuento</span><span>− {fmt(res.descuento)}</span></div>}
            {res.iva > 0 && <div className="row"><span>IVA</span><span>{fmt(res.iva)}</span></div>}
            {res.envio > 0 && <div className="row"><span>Envío</span><span>{fmt(res.envio)}</span></div>}
            <div className="row t"><span>Total nuevo</span><span>{fmt(res.total)}</span></div>
            <div className="row meta"><span>Antes</span><span>{fmt(Number(pedido.total))}{res.diferencia ? ` (${res.diferencia > 0 ? '+' : '−'} ${fmt(Math.abs(res.diferencia))})` : ''}</span></div>
            {res.yaPago > 0 && res.falta > 0 && <div className="alert">Ya pagó {fmt(res.yaPago)}. Al guardar, el pedido queda con <b>{fmt(res.falta)} a cobrar</b>.</div>}
            {res.devolver > 0 && <div className="alert">Ya pagó {fmt(res.yaPago)}. Hay que devolverle {fmt(res.devolver)}.</div>}
            {pedido.medio_pago === 'cuenta' && res.diferencia !== 0 && <p className="hint">La diferencia se ajusta sola en su cuenta corriente.</p>}
          </div>
        )}
        {error && <p className="err">{error}</p>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 12 }}>
          <button className="btn" type="button" onClick={() => onClose()}>No cambiar</button>
          <button className="btn btn-p" type="button" disabled={!res || !!error || guardando} onClick={guardar}>{guardando ? 'Guardando…' : 'Guardar cambios'}</button>
        </div>
      </div>
    </>
  );
}
