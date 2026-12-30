import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { obtenerDetalleCaja } from '../../api/cajasApi';
import { listarVentasPorCaja } from '../../api/posApi';
import { formatoPrecio, claseDiferencia } from '../../utils/formato';
import { LineasVenta, PagosVenta } from '../ventas/DetalleVenta';

import Rendicion from './Rendicion';
import { TITULARES } from '../../utils/titulares';

// Lo vendido se separa por dueño (productos / alquileres). Las invitaciones van aparte:
// no son plata que entró.

const r2 = (n) => Math.round(n * 100) / 100;
const hora = (f) => new Date(f).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const $ = (n) => formatoPrecio.format(n || 0);

const sumar = (lineas) => lineas.reduce(
    (acc, l) => ({ lista: r2(acc.lista + l.subtotal), ajuste: r2(acc.ajuste + (l.ajuste || 0)), neto: r2(acc.neto + (l.neto ?? l.subtotal)) }),
    { lista: 0, ajuste: 0, neto: 0 }
);

function Fila({ etiqueta, valor, total, clase }) {
    return (
        <div className={total ? 'resumen-fila resumen-fila--total' : 'resumen-fila'}>
            <span>{etiqueta}</span><span className={clase}>{valor}</span>
        </div>
    );
}

// Precio de lista → descuento/recargo imputado → lo que realmente se cobró
function FilasAjuste({ titulo, t, total }) {
    return (
        <>
            {t.ajuste !== 0 && <Fila etiqueta={`${titulo} · precio de lista`} valor={$(t.lista)} clase="dif--cero" />}
            {t.ajuste !== 0 && (
                <Fila
                    etiqueta={`${titulo} · ${t.ajuste < 0 ? 'descuentos' : 'recargos'} por redondeo`}
                    valor={`${t.ajuste < 0 ? '−' : '+'}${$(Math.abs(t.ajuste))}`}
                    clase={t.ajuste < 0 ? 'dif--menos' : 'dif--mas'}
                />
            )}
            <Fila etiqueta={t.ajuste !== 0 ? `${titulo} · cobrado` : titulo} valor={$(t.neto)} total={total} />
        </>
    );
}

export default function CajaDetalle({ cajaId, onVolver }) {
    const { empresaActivaId } = useAuth();
    const [datos, setDatos] = useState(null);
    const [listaVentas, setVentas] = useState(null);
    const [error, setError] = useState(null);

    const cargar = useCallback(async () => {
        try {
            setError(null);
            const [d, v] = await Promise.all([
                obtenerDetalleCaja(empresaActivaId, cajaId),
                listarVentasPorCaja(empresaActivaId, cajaId),
            ]);
            setDatos(d);
            setVentas(v);
        } catch (e) {
            setError(e.message);
        }
    }, [empresaActivaId, cajaId]);

    useEffect(() => { cargar(); }, [cargar]);

    if (error) {
        return (
            <p className="error-msg">
                {error} <button type="button" className="btn-sec" onClick={cargar}>Reintentar</button>{' '}
                <button type="button" className="btn-sec" onClick={onVolver}>Volver</button>
            </p>
        );
    }
    if (!datos || !listaVentas) return <p>Cargando…</p>;

    const { caja, lineas } = datos;
    const ef = caja.efectivo || {};
    const pg = caja.pagos || {};
    const cerrada = caja.estado === 'cerrada';
    const dif = ef.diferencia || 0;

    const cobradas = lineas.filter((l) => !l.invitado);
    const invitadas = lineas.filter((l) => l.invitado);
    const grupos = TITULARES.map((g) => ({ ...g, t: sumar(cobradas.filter((l) => l.titular === g.id)) }));
    const totalVendido = sumar(cobradas);

    return (
        <section className="cc-detalle">
            <div className="cc-detalle__cab">
                <button type="button" className="btn-sec" onClick={onVolver} aria-label="Volver a las cajas">←</button>
                <h2>{new Date(caja.fecha).toLocaleDateString('es-AR', { dateStyle: 'long' })} · {cerrada ? 'Cerrada' : 'Abierta'}</h2>
            </div>

            <div className="caja-secciones">
                <section className="caja-seccion">
                    <h3>Resumen de caja</h3>
                    <div className="resumen">
                        <Fila etiqueta="Efectivo inicial" valor={$(ef.inicial)} />
                        <Fila etiqueta="Cobrado en efectivo" valor={$(pg.efectivo)} />
                        <Fila etiqueta="Efectivo retirado" valor={cerrada ? $(ef.retirado) : '—'} />
                        {cerrada && caja.titulares?.PRODUCTOS.retirado != null && (
                            <>
                                <Fila etiqueta="· Retiró productos" valor={$(caja.titulares.PRODUCTOS.retirado)} />
                                <Fila etiqueta="· Retiró alquileres" valor={$(caja.titulares.ALQUILERES.retirado)} />
                            </>
                        )}
                        <Fila etiqueta="Efectivo esperado en caja" valor={cerrada ? $(ef.esperado) : '—'} />
                        <Fila etiqueta="Efectivo contado (en caja)" valor={cerrada ? $(ef.final) : '—'} />
                        <Fila etiqueta="Transferencias" valor={$(pg.transferencia)} />
                        <Fila etiqueta="Tarjetas" valor={$(pg.tarjeta)} />
                    </div>
                    {cerrada ? (
                        <div className={`caja-diferencia caja-diferencia--${dif > 0 ? 'mas' : dif < 0 ? 'menos' : 'cero'}`}>
                            <span>{dif > 0 ? 'Sobrante de efectivo' : dif < 0 ? 'Faltante de efectivo' : 'Diferencia de efectivo'}</span>
                            <strong className={claseDiferencia(dif)}>{dif > 0 ? '+' : dif < 0 ? '−' : ''}{$(Math.abs(dif))}</strong>
                        </div>
                    ) : (
                        <p className="ayuda">El efectivo contado, el retirado y la diferencia se calculan al cerrar la caja.</p>
                    )}
                </section>

                <section className="caja-seccion">
                    <h3>Vendido</h3>
                    <div className="resumen">
                        {grupos.map((g) => <FilasAjuste key={g.id} titulo={g.label} t={g.t} />)}
                        <Fila etiqueta="Total vendido" valor={$(totalVendido.neto)} total />
                    </div>
                    {totalVendido.ajuste !== 0 && (
                        <p className="ayuda">Cada descuento queda en la parte (productos o alquileres) donde se hizo.</p>
                    )}
                </section>
            </div>

            <section className="caja-seccion">
                <h3>Para cada dueño</h3>
                <Rendicion titulares={caja.titulares} />
            </section>

            <section className="caja-seccion">
                <h3>Detalle de lo vendido</h3>
                {lineas.length === 0 && <p>No hubo ventas en esta caja.</p>}
                {[...TITULARES.map((t) => ({ id: t.id, titulo: t.label, items: cobradas.filter((l) => l.titular === t.id) })),
                  { id: 'INVITADO', titulo: 'Invitaciones (en $0)', items: invitadas }].map((s) => {
                    const items = s.items;
                    if (items.length === 0) return null;
                    return (
                        <div key={s.id} className="caja-subseccion">
                            <h4>{s.titulo}</h4>
                            <LineasVenta productos={items} />
                            <div className="resumen">
                                <FilasAjuste titulo="Subtotal" t={sumar(items)} total />
                            </div>
                        </div>
                    );
                })}
            </section>

            <section className="caja-seccion">
                <h3>Listado de ventas</h3>
                {listaVentas.length === 0 && <p>No hubo ventas en esta caja.</p>}
                <ul className="cc-lista-simple">
                    {listaVentas.map((v) => {
                        const anulada = v.estado === 'ANULADO';
                        return (
                            <li key={v._id} className={`cc-cargo${anulada ? ' venta--anulada' : ''}`}>
                                <details>
                                    <summary className="cc-cargo__cab">
                                        <span>
                                            {hora(v.createdAt)} · {v.cliente}
                                            {v.cuentaCorrienteId && ' · Cuenta corriente'}
                                            {anulada && ' · Anulada'}
                                            {v.invitacion && <span className="badge"> Invitación</span>}
                                            {v.descuento > 0 && <span className="dif--menos"> · desc. {$(v.descuento)}</span>}
                                            {v.recargo > 0 && <span className="dif--mas"> · rec. {$(v.recargo)}</span>}
                                        </span>
                                        <strong>{$(v.total)}</strong>
                                    </summary>
                                    <LineasVenta productos={v.productos} />
                                    <PagosVenta venta={v} />
                                </details>
                            </li>
                        );
                    })}
                </ul>
            </section>
        </section>
    );
}
