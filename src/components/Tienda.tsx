'use client';
import { useState } from 'react';
import { Comprar } from './Comprar';
import { BarraCarrito } from './BarraCarrito';
import { COMBOS, CONTROLAR_STOCK, FAMILIAS, NAVIDAD_HASTA, itemsCombo, esCombo, fmt, num, precioMinorista, precioSuelto, tinta, visibleEn, type Config, type Modo, type Producto } from '@/lib/tienda';

export type Entrega = { dia: string; fecha: string; cierre: string; salto: { fecha: string; motivo: string } | null };

export function Tienda({ productos, config, modo, entrega, nombre }: { productos: Producto[]; config: Config; modo: Modo; entrega: Entrega; nombre: string | null }) {
  const [fam, setFam] = useState('Todos');
  const may = modo === 'may';
  const lista = productos.filter((p) => visibleEn(p, modo));
  const fams = FAMILIAS.filter((f) => lista.some((p) => p.familia === f));
  const ver = fam === 'Todos' ? fams : [fam];
  const idx = Object.fromEntries(productos.map((p) => [p.codigo, p]));
  return (
    <main className="store wrap">
      {!may && hoyAR() <= NAVIDAD_HASTA && <BannerNavidad combos={lista.filter(esCombo)} idx={idx} entrega={entrega} />}
      <section className="hero">
        <div className="hero-main" style={{ backgroundImage: 'url(/img/hero.jpg)' }}>
          <span className="kick">{may ? 'Venta mayorista' : 'Lo simple, bien hecho'}</span>
          <h1>{may ? 'Pedido mayorista, con tu lista y a cuenta' : 'Hay cosas buenas que merecen compartirse'}</h1>
          <p>{may ? `Hola${nombre ? ', ' + nombre : ''}. Ves la lista mayorista con precios netos + IVA. Armá el pedido por hormas y cajas cerradas.` : 'Quesos, cremas y dulce de leche de Pianura. Elegí, sumá al carrito y pagá como prefieras.'}</p>
        </div>
        <aside className="hero-side">
          <h3>{may ? 'Tu cuenta mayorista' : 'Cómo comprar'}</h3>
          {may ? (
            <>
              <div className="rule"><b>Pedido mínimo</b><span>{fmt(num(config.minimo_mayorista))} neto</span></div>
              <div className="rule"><b>Escala</b><span>{num(config.descuento_volumen_pct)} % menos desde {num(config.descuento_volumen_kg)} kg de queso</span></div>
              <div className="rule"><b>Reparto</b><span>Martes y viernes</span></div>
            </>
          ) : (
            <>
              <div className="rule"><b>1.</b><span>Elegí productos y cantidades</span></div>
              <div className="rule"><b>2.</b><span>Revisá el carrito</span></div>
              <div className="rule"><b>3.</b><span>Pagá por transferencia o Mercado Pago</span></div>
              <div className="rule"><b>Entrega</b><span>Pedidos hasta el {entrega.cierre}. Próxima entrega: {entrega.dia} {entrega.fecha}</span></div>
              <div className="rule"><b>Envío gratis</b><span>desde {fmt(num(config.envio_gratis_desde))}</span></div>
              <a className="btn" href="/mayoristas" style={{ marginTop: 'auto' }}>¿Tenés un comercio? Comprá por mayor</a>
            </>
          )}
        </aside>
      </section>
      {!may && (
        <div className="listbar">
          <b>{config.lista_nombre}</b><span>Precios finales con IVA</span><span>Quesos por ¼, ½ u horma entera · horma 8 % menos · ½ horma 5 % menos · peso real</span>
          <span>Pedidos hasta el {entrega.cierre} · entrega el {entrega.dia} {entrega.fecha}</span>
          {entrega.salto && <span>El {entrega.salto.fecha.slice(8)}/{entrega.salto.fecha.slice(5, 7)} no hay reparto ({entrega.salto.motivo})</span>}
        </div>
      )}
      <div className="chips" id="productos" role="group" aria-label="Categorías">
        {['Todos', ...fams].map((f) => <button key={f} className="chip" type="button" aria-pressed={fam === f} onClick={() => setFam(f)}>{f}</button>)}
      </div>
      {lista.length === 0 && <div className="empty-state"><b>Todavía no hay productos publicados</b>Se cargan desde el panel.</div>}
      {ver.map((f) => (
        <section key={f} id={f === COMBOS ? 'combos' : undefined}>
          <div className="cat-title">{f}</div>
          <div className="grid">{lista.filter((p) => p.familia === f).map((p) => <Tarjeta key={p.codigo} p={p} modo={modo} idx={idx} />)}</div>
        </section>
      ))}
      <BarraCarrito productos={productos} config={config} />
    </main>
  );
}

/** Fecha de hoy en Argentina, AAAA-MM-DD. */
const hoyAR = () => new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10);

/** Banner de fiestas arriba de todo: se ve hasta NAVIDAD_HASTA y muestra los combos publicados. */
function BannerNavidad({ combos, idx, entrega }: { combos: Producto[]; idx: Record<string, Producto>; entrega: Entrega }) {
  const hay = combos.length > 0;
  return (
    <section className="navidad" aria-label="Combos navideños">
      <div className="nav-top">
        <div className="nav-txt">
          <span className="nav-kick">Felices fiestas</span>
          <div className="nav-script">Combos navideños</div>
          <h2>La picada de las fiestas, lista para la mesa</h2>
          <p>{hay ? `Quesos de Pianura en ${combos.length} combos para regalar o compartir, más baratos que comprar suelto.` : 'Quesos, cremas y dulce de leche de Pianura para la mesa de las fiestas.'} Pedí hasta el {entrega.cierre} y te lo llevamos el {entrega.dia} {entrega.fecha}.</p>
          <a className="nav-btn" href={hay ? '#combos' : '#productos'}>{hay ? 'Ver los combos' : 'Ver productos'}</a>
        </div>
        <div className="nav-foto" style={{ backgroundImage: 'url(/img/navidad/banner.jpg)' }} role="img" aria-label="Quesos Pianura para las fiestas" />
      </div>
      {hay && (
        <div className="nav-combos">
          {combos.map((p) => {
            const precio = precioMinorista(p);
            const suelto = precioSuelto(p, idx);
            return (
              <a key={p.codigo} className="nav-combo" href={`/producto/${p.codigo}`}>
                <span className="nav-head">
                  <span className="nav-img" style={{ backgroundImage: `url(${p.imagen})` }} />
                  <span className="nav-info"><b>{p.nombre}</b><span className="nav-precio">{fmt(precio)}</span>{suelto > precio && <small>Ahorrás {fmt(Math.round((suelto - precio) / 100) * 100)}</small>}</span>
                </span>
                <span className="nav-trae">Trae:</span>
                <ul className="nav-items">{itemsCombo(p, idx).map((t, i) => <li key={i}>{t}</li>)}</ul>
              </a>
            );
          })}
        </div>
      )}
    </section>
  );
}

function Tarjeta({ p, modo, idx }: { p: Producto; modo: Modo; idx: Record<string, Producto> }) {
  const may = modo === 'may';
  const precio = may ? num(p.precio_mayorista) : precioMinorista(p);
  const sinStock = CONTROLAR_STOCK && num(p.stock) <= 0;
  const combo = esCombo(p);
  const suelto = combo ? precioSuelto(p, idx) : 0;
  const meta = may ? (p.unidad === 'kg' ? `Horma ≈ ${String(num(p.paso_mayorista)).replace('.', ',')} kg · se vende por horma` : `Se vende por ${p.envase_mayorista || 'unidad'}`) : (p.unidad === 'kg' ? 'Elegí la presentación' : 'Precio final con IVA');
  return (
    <article className="card">
      <a className="swatch" href={`/producto/${p.codigo}`} aria-label={`Ver ${p.nombre}`} style={{ backgroundImage: `url(${p.imagen})` }}>
        <span className="code" style={{ background: p.color, color: tinta(p.color) }}>{p.codigo}</span><span className="fam">{combo ? 'Combo' : p.familia}</span>
      </a>
      <div className="card-b">
        <h4><a className="plink" href={`/producto/${p.codigo}`}>{p.nombre}</a></h4>
        <div className="price">{fmt(precio)}<small>{p.unidad === 'kg' ? '/kg' : '/u'}{may ? ' + IVA' : ''}</small></div>
        {combo && suelto > precio && <div className="ahorro">Ahorrás {fmt(Math.round((suelto - precio) / 100) * 100)} <s>{fmt(Math.round(suelto / 100) * 100)}</s></div>}
        {combo ? <ul className="meta combo-items">{itemsCombo(p, idx).map((t, i) => <li key={i}>{t}</li>)}</ul> : <div className="meta">{meta}</div>}
        {sinStock ? <div className="stock-out">Agotado</div> : CONTROLAR_STOCK && num(p.stock) <= (p.unidad === 'kg' ? 10 : 12) ? <div className="stock-low">Quedan pocos</div> : null}
        <Comprar p={p} />
      </div>
    </article>
  );
}


