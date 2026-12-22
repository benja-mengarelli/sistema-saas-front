import { useState } from 'react';
import { formatoFechaHora, formatoPrecio } from '../../utils/formato';
import CuentaDetalle from './CuentaDetalle';

export default function CuentasCorrientes({ cuentas, cargando, error, onRecargar, hayCaja, onCajaCambio }) {
    const [seleccion, setSeleccion] = useState(null);

    if (seleccion) {
        return (
            <CuentaDetalle
                cuentaId={seleccion} hayCaja={hayCaja}
                onVolver={() => { setSeleccion(null); onRecargar(); }}
                onCambio={onRecargar} onCajaCambio={onCajaCambio}
            />
        );
    }

    if (cargando) return <p>Cargando cuentas…</p>;
    if (error) {
        return <p className="error-msg">{error} <button type="button" className="btn-sec" onClick={onRecargar}>Reintentar</button></p>;
    }
    if (cuentas.length === 0) {
        return <p>No hay cuentas corrientes abiertas. Sumá un carrito desde la pestaña Venta con “Agregar a CC”.</p>;
    }

    return (
        <ul className="cc-lista">
            {cuentas.map((c) => (
                <li key={c._id}>
                    <button type="button" className={`cc-card cc-card--cuenta${c.estado === 'PARCIAL' ? ' cc-card--parcial' : ''}`}
                        onClick={() => setSeleccion(c._id)}>
                        <span className="cc-card__cab">
                            <strong className="cc-card__cliente">{c.cliente}</strong>
                            <span className={`estado estado--${c.estado === 'PARCIAL' ? 'parcial' : 'abierta'}`}>
                                {c.estado === 'PARCIAL' ? 'Con pagos' : 'Sin pagos'}
                            </span>
                        </span>
                        {c.abiertaEn && <span className="ayuda">Abierta {formatoFechaHora(c.abiertaEn)}</span>}
                        {c.productos?.length > 0 && (
                            <span className="cc-card__productos">
                                {c.productos.slice(0, 4).map((p) => (
                                    <span key={p.nombre} className="cc-prod"><b>{p.cantidad}×</b> {p.nombre}</span>
                                ))}
                                {c.productos.length > 4 && <span className="cc-prod cc-prod--mas">+{c.productos.length - 4} más</span>}
                            </span>
                        )}
                        <span className="cc-card__totales">
                            <span>Consumido <b>{formatoPrecio.format(c.totalCargos)}</b></span>
                            {c.totalPagado > 0 && <span>Pagado <b className="dif--mas">{formatoPrecio.format(c.totalPagado)}</b></span>}
                        </span>
                        <span className="cc-card__saldo">Debe {formatoPrecio.format(c.saldo)}</span>
                    </button>
                </li>
            ))}
        </ul>
    );
}