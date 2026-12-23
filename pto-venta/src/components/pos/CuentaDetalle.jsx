import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { obtenerCuenta, cargarACuenta } from '../../api/posApi';
import { useCarrito } from '../../hooks/useCarrito';
import { formatoPrecio } from '../../utils/formato';
import { TIPOS } from '../../utils/pagos';
import { nuevaClave } from '../../utils/id';
import { conPunteroFino } from '../../utils/dispositivo';
import Modal from '../Modal';
import GrillaProductos from './GrillaProductos';
import PagoCCForm from './PagoCCForm';
import CobroCuentaForm from './CobroCuentaForm';
import DevolverCCForm from './DevolverCCForm';

const hora = (f) => new Date(f).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const fecha = (f) => new Date(f).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const etiqueta = (id) => TIPOS.find((t) => t.id === id)?.label ?? id;
const precio = (v) => formatoPrecio.format(v);

/*
 * Una mesa o cuenta, como el punto de venta: productos a la izquierda y la cuenta
 * a la derecha. Los productos se juntan en una "tanda" que se confirma con
 * "Agregar a la mesa" (un toque de más no queda guardado). Cada tanda queda a
 * nombre del operador que la cargó.
 *
 * cuentaId: cuenta abierta. mesa: número de mesa (si está libre, cuentaId es null
 * y la primera tanda la abre).
 */
export default function CuentaDetalle({
    cuentaId: cuentaInicial, mesa, productos, porId, disponible, hayCaja, onVolver, onCambio, onCajaCambio,
}) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [cuentaId, setCuentaId] = useState(cuentaInicial);
    const [cuenta, setCuenta] = useState(null);
    const [error, setError] = useState(null);
    const [modal, setModal] = useState(null); // null | 'pago' | 'cobrar' | 'devolver'
    const [devolviendo, setDevolviendo] = useState(null); // { venta, linea }
    const [ocupado, setOcupado] = useState(false);
    const [agregando, setAgregando] = useState(false);
    const [panelAbierto, setPanelAbierto] = useState(false);
    const [ultimoId, setUltimoId] = useState(null);
    const claveTandaRef = useRef(null);
    const buscadorRef = useRef(null);

    // La tanda queda guardada en la pestaña: si se va a otra pantalla, no se pierde
    const tanda = useCarrito(empresaActivaId, porId, mesa ? `tanda-mesa-${mesa}` : `tanda-${cuentaInicial}`);
    const enTanda = useMemo(() => new Map(tanda.lineas.map((l) => [l.producto, l.cantidad])), [tanda.lineas]);

    const cargar = useCallback(async () => {
        if (!cuentaId) return;
        try {
            setError(null);
            setCuenta(await obtenerCuenta(empresaActivaId, cuentaId));
        } catch (e) {
            setError(e.message);
        }
    }, [empresaActivaId, cuentaId]);

    useEffect(() => { cargar(); }, [cargar]);

    const volverAlBuscador = () => { if (conPunteroFino()) requestAnimationFrame(() => buscadorRef.current?.focus()); };

    const agregarProducto = (p, cantidad = 1) => {
        tanda.agregar(p._id, disponible(p), cantidad);
        setUltimoId(p._id);
    };
    const ultimaLinea = () => tanda.lineas.find((l) => l.producto === ultimoId) ?? tanda.lineas.at(-1);

    const nombre = cuenta?.cliente ?? (mesa ? `Mesa ${mesa}` : 'Cuenta');
    const abierta = !cuenta || cuenta.estado === 'ABIERTA' || cuenta.estado === 'PARCIAL';

    const confirmarTanda = async () => {
        if (agregando || tanda.lineas.length === 0) return;
        if (!hayCaja) return avisar('Abrí la caja para poder cargar consumos', { tipo: 'error' });
        claveTandaRef.current ??= nuevaClave();
        setAgregando(true);
        try {
            const r = await cargarACuenta(empresaActivaId, {
                claveIdempotencia: claveTandaRef.current,
                items: tanda.lineas.map((l) => ({ producto: l.producto, cantidad: l.cantidad })),
                ...(cuentaId ? { cuentaId } : { mesa }),
            });
            claveTandaRef.current = null;
            avisar(`Agregado a ${r.cuenta?.cliente ?? nombre}`, { destacado: precio(tanda.total) });
            tanda.vaciar();
            setUltimoId(null);
            if (!cuentaId && r.cuenta?.id) setCuentaId(r.cuenta.id); // la mesa se abrió con esta tanda
            else cargar();
            onCambio();
        } catch (err) {
            avisar(err.timeout ? `${err.message} Volvé a tocar Agregar: no se duplica.` : err.message, { tipo: 'error' });
        } finally {
            setAgregando(false);
            volverAlBuscador();
        }
    };

    const abrirCobro = () => {
        if (!cuenta || cuenta.totalCargos <= 0) return;
        if (tanda.lineas.length > 0) return avisar('Primero agregá o descartá la tanda pendiente', { tipo: 'error' });
        setModal('cobrar');
    };

    const cerrarModal = () => { setOcupado(false); setModal(null); cargar(); volverAlBuscador(); };
    const pagoHecho = () => { cerrarModal(); onCambio(); };
    const cobrada = () => { setOcupado(false); setModal(null); onCambio(); onCajaCambio(); onVolver(); };
    const abrirDevolucion = (venta, linea) => { setDevolviendo({ venta, linea }); setModal('devolver'); };
    const devuelto = () => { setDevolviendo(null); cerrarModal(); onCambio(); };

    // F12 cobra, Esc vuelve a la lista (si no hay un modal abierto)
    useEffect(() => {
        const alTeclear = (e) => {
            if (document.querySelector('.modal-fondo')) return;
            if (e.key === 'F12') { e.preventDefault(); abrirCobro(); }
            if (e.key === 'Escape' && !document.activeElement?.value) { e.preventDefault(); onVolver(); }
        };
        window.addEventListener('keydown', alTeclear);
        return () => window.removeEventListener('keydown', alTeclear);
    });

    if (error) {
        return (
            <p className="error-msg">
                {error} <button type="button" className="btn-sec" onClick={cargar}>Reintentar</button>{' '}
                <button type="button" className="btn-sec" onClick={onVolver}>Volver</button>
            </p>
        );
    }
    if (cuentaId && !cuenta) return <p>Cargando…</p>;

    const teclado = conPunteroFino();
    const deuda = cuenta?.saldo ?? 0;
    const mixta = cuenta?.titulares?.PRODUCTOS.cargos > 0 && cuenta?.titulares?.ALQUILERES.cargos > 0;
    const etiquetaAgregar = mesa ? 'Agregar a la mesa' : 'Agregar a la cuenta';

    return (
        <section className={`cc-pantalla${mesa ? ' cc-pantalla--mesa' : ''}`}>
            <div className="cc-detalle__cab">
                <button type="button" className="btn-sec" onClick={onVolver}>← Cuentas y mesas {teclado && <kbd>Esc</kbd>}</button>
                <h2>{nombre}</h2>
                {cuenta?.abiertaPor && (
                    <span className="ayuda">Abierta por <b>{cuenta.abiertaPor}</b> · {hora(cuenta.abiertaEn)}</span>
                )}
                {!cuenta && <span className="ayuda">Mesa libre: la primera tanda la abre</span>}
            </div>

            {!hayCaja && <p className="ayuda">Abrí la caja para cargar consumos y cobrar.</p>}

            <div className="pv">
                <section>
                    {abierta ? (
                        <GrillaProductos
                            productos={productos}
                            disponible={disponible}
                            enCarrito={enTanda}
                            onAgregar={agregarProducto}
                            buscadorRef={buscadorRef}
                            onEnterVacio={() => (tanda.lineas.length ? confirmarTanda() : abrirCobro())}
                            onSumarUltimo={() => { const l = ultimaLinea(); if (l) agregarProducto(l.p); }}
                            onRestarUltimo={() => { const l = ultimaLinea(); if (l) tanda.restar(l.producto); }}
                        />
                    ) : (
                        <p>{cuenta.estado === 'ANULADA' ? 'La cuenta quedó vacía y se anuló.' : 'Esta cuenta ya está cerrada.'}</p>
                    )}
                </section>

                <aside className={`pv__carrito pv__carrito--cuenta${panelAbierto ? ' pv__carrito--abierto' : ''}`}>
                    <div className="carrito">
                        {/* Celular: barra fija abajo; al tocarla sube/baja la cuenta */}
                        <button
                            type="button" className="carrito__barra" onClick={() => setPanelAbierto((o) => !o)}
                            aria-expanded={panelAbierto} aria-controls="cuenta-contenido"
                        >
                            <span className="carrito__barra-titulo">
                                🧾 {nombre}
                                {tanda.cantidadTotal > 0 && <span className="carrito__badge">{tanda.cantidadTotal}</span>}
                            </span>
                            <span className="carrito__barra-total">
                                {precio(deuda + tanda.total)}
                                <span className="carrito__chevron" aria-hidden="true">▲</span>
                            </span>
                        </button>

                        <header className="carrito__cabecera"><h2>{nombre}</h2></header>

                        <div id="cuenta-contenido" className="carrito__contenido">
                            {/* Tanda pendiente: todavía no se guardó */}
                            {tanda.lineas.length > 0 && (
                                <div className="tanda">
                                    <div className="tanda__cab">
                                        <strong>Nueva tanda</strong>
                                        <span>{precio(tanda.total)}</span>
                                    </div>
                                    <ul className="carrito__lista">
                                        {tanda.lineas.map((l) => (
                                            <li key={l.producto} className="carrito__item">
                                                <div className="carrito__nombre">
                                                    {l.p.nombre}
                                                    <span className="ayuda">{precio(l.p.precioVenta)} c/u</span>
                                                </div>
                                                <div className="carrito__subtotal">{precio(l.subtotal)}</div>
                                                <div className="carrito__cantidad">
                                                    <button type="button" className="btn-sec" onClick={() => tanda.restar(l.producto)} aria-label={`Restar ${l.p.nombre}`}>−</button>
                                                    <span>{l.cantidad}</span>
                                                    <button type="button" className="btn-sec" onClick={() => agregarProducto(l.p)}
                                                        disabled={l.cantidad >= disponible(l.p)} aria-label={`Sumar ${l.p.nombre}`}>+</button>
                                                    <button type="button" className="btn-sec" onClick={() => tanda.quitar(l.producto)} aria-label={`Quitar ${l.p.nombre}`}>🗑</button>
                                                </div>
                                            </li>
                                        ))}
                                    </ul>
                                    <div className="carrito__botones">
                                        <button type="button" className="btn-prim btn-cc btn-grande" onClick={confirmarTanda}
                                            disabled={agregando || !hayCaja}>
                                            {agregando ? <><span className="spinner" aria-hidden="true" />Agregando…</> : etiquetaAgregar}
                                            {teclado && !agregando && <kbd>Enter</kbd>}
                                        </button>
                                        <button type="button" className="btn-sec btn-suave-peligro" onClick={tanda.vaciar} disabled={agregando}>
                                            Descartar tanda
                                        </button>
                                    </div>
                                </div>
                            )}

                            {/* Lo ya cargado, tanda por tanda */}
                            {cuenta && cuenta.ventas.length > 0 && (
                                <ul className="cc-lista-simple">
                                    {cuenta.ventas.map((v) => (
                                        <li key={v._id} className="cc-cargo">
                                            <div className="cc-cargo__cab">
                                                <span>{hora(v.createdAt)}{v.operador && <> · <b>{v.operador}</b></>}</span>
                                                <strong>{precio(v.total)}</strong>
                                            </div>
                                            <ul className="venta-lineas">
                                                {v.productos.map((p) => (
                                                    <li key={`${p.producto}-${p.titular}`} className="venta-linea cc-linea">
                                                        <span className="cc-linea__cant">{p.cantidad}×</span>
                                                        <span className="cc-linea__nombre">{p.nombre}</span>
                                                        <span className="cc-linea__precio">{precio(p.subtotal)}</span>
                                                        {abierta && (
                                                            <button type="button" className="btn-sec btn-chico" onClick={() => abrirDevolucion(v, p)}>
                                                                Devolver
                                                            </button>
                                                        )}
                                                    </li>
                                                ))}
                                            </ul>
                                        </li>
                                    ))}
                                </ul>
                            )}
                            {!cuenta && tanda.lineas.length === 0 && <p className="vacio">Tocá productos para armar la primera tanda.</p>}
                            {cuenta && cuenta.ventas.length === 0 && tanda.lineas.length === 0 && <p className="vacio">No quedan consumos.</p>}

                            {cuenta && (
                                <div className="resumen resumen--cc">
                                    <div className="resumen-fila"><span>Consumido</span><span>{precio(cuenta.totalCargos)}</span></div>
                                    {cuenta.totalPagado > 0 && (
                                        <div className="resumen-fila"><span>Pagado</span><span className="dif--mas">{precio(cuenta.totalPagado)}</span></div>
                                    )}
                                    {mixta && (
                                        <>
                                            <div className="resumen-fila"><span>· Debe de productos</span><span>{precio(cuenta.titulares.PRODUCTOS.saldo)}</span></div>
                                            <div className="resumen-fila"><span>· Debe de alquileres</span><span>{precio(cuenta.titulares.ALQUILERES.saldo)}</span></div>
                                        </>
                                    )}
                                    <div className="resumen-fila resumen-fila--total"><span>Debe</span><span>{precio(deuda)}</span></div>
                                </div>
                            )}

                            {cuenta && abierta && (
                                <div className="carrito__botones">
                                    <button type="button" className="btn-prim btn-exito btn-grande" onClick={abrirCobro}
                                        disabled={!hayCaja || cuenta.totalCargos <= 0}>
                                        Cobrar {precio(deuda)} {teclado && <kbd>F12</kbd>}
                                    </button>
                                    <button type="button" className="btn-sec btn-cc" disabled={deuda <= 0} onClick={() => setModal('pago')}>
                                        Registrar pago parcial
                                    </button>
                                </div>
                            )}

                            {cuenta && (cuenta.pagos.length > 0 || cuenta.devoluciones?.length > 0 || cuenta.cobrosAnulados?.length > 0) && (
                                <details className="cc-historial">
                                    <summary>Pagos y devoluciones</summary>
                                    <ul className="cc-lista-simple">
                                        {cuenta.pagos.map((p) => (
                                            <li key={p.clave} className="cc-cargo__cab">
                                                <span>{fecha(p.fecha)} · {etiqueta(p.tipoPago)}{mixta && ` · ${p.titular === 'ALQUILERES' ? 'alquileres' : 'productos'}`}</span>
                                                <strong className="dif--mas">{precio(p.monto)}</strong>
                                            </li>
                                        ))}
                                        {cuenta.devoluciones?.map((d) => (
                                            <li key={d.clave} className="cc-cargo__cab">
                                                <span>{fecha(d.fecha)} · devolución {d.cantidad} × {d.nombre}</span>
                                                <strong className="dif--menos">−{precio(d.monto)}</strong>
                                            </li>
                                        ))}
                                        {cuenta.cobrosAnulados?.map((c) => (
                                            <li key={String(c.ventaId)} className="cc-cargo__cab">
                                                <span>{fecha(c.fecha)} · cobro anulado: {c.pagos.map((p) => `${etiqueta(p.tipoPago)} ${precio(p.monto)}`).join(', ') || '—'}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </details>
                            )}
                        </div>
                    </div>
                </aside>
            </div>

            {/* Solo en celular (CSS): tocar afuera baja el panel */}
            {panelAbierto && <div className="pv-fondo" onClick={() => setPanelAbierto(false)} aria-hidden="true" />}

            {modal === 'pago' && (
                <Modal titulo="Registrar pago parcial" cerrable={!ocupado} onCerrar={cerrarModal}>
                    <PagoCCForm cuenta={cuenta} onHecho={pagoHecho} onCancelar={cerrarModal} onOcupado={setOcupado} />
                </Modal>
            )}
            {modal === 'devolver' && devolviendo && (
                <Modal titulo="Devolver producto" cerrable={!ocupado} onCerrar={cerrarModal}>
                    <DevolverCCForm
                        cuenta={cuenta} venta={devolviendo.venta} linea={devolviendo.linea}
                        onHecho={devuelto} onCancelar={cerrarModal} onOcupado={setOcupado}
                    />
                </Modal>
            )}
            {modal === 'cobrar' && (
                <Modal titulo={`Cobrar ${nombre}`} ancho={mixta} cerrable={!ocupado} onCerrar={cerrarModal}>
                    <CobroCuentaForm cuenta={cuenta} hayCaja={hayCaja} onCobrada={cobrada} onCancelar={cerrarModal} onOcupado={setOcupado} />
                </Modal>
            )}
        </section>
    );
}
