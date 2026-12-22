import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { listarVentas, anularVenta, anularCobroCuenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import { LineasVenta, PagosVenta } from '../ventas/DetalleVenta';

const hora = (f) => new Date(f).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
const $ = (n) => formatoPrecio.format(n || 0);

export default function VentasCaja({ onCambio, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [ventas, setVentas] = useState(null);
    const [error, setError] = useState(null);
    const [confirmando, setConfirmando] = useState(null);
    const [anulando, setAnulando] = useState(false);
    // Si quien atiende no puede anular, la base responde 403 y se pide el PIN de un encargado
    const [pidePin, setPidePin] = useState(false);
    const [pin, setPin] = useState('');

    const cargar = useCallback(async () => {
        try {
            setError(null);
            setVentas(await listarVentas(empresaActivaId));
        } catch (e) {
            setError(e.message);
        }
    }, [empresaActivaId]);

    useEffect(() => { cargar(); }, [cargar]);

    // Una venta común se anula; una venta de CC anula el cobro y la cuenta vuelve a quedar abierta
    const anular = async (v) => {
        if (anulando) return;
        setAnulando(true);
        onOcupado?.(true);
        setError(null);
        const autoriza = pidePin ? pin : null;
        try {
            if (v.cuentaCorrienteId) await anularCobroCuenta(empresaActivaId, v.cuentaCorrienteId, autoriza);
            else await anularVenta(empresaActivaId, v._id, autoriza);
            cancelar();
            avisar(v.cuentaCorrienteId ? 'Cobro anulado: la cuenta volvió a quedar abierta' : 'Venta anulada', { tipo: 'info' });
            await cargar();
            onCambio?.(); // el padre recarga caja, stock y cuentas
        } catch (e) {
            if (e.status === 403) { setPidePin(true); setPin(''); }
            setError(e.message);
        } finally {
            setAnulando(false);
            onOcupado?.(false);
        }
    };

    const cancelar = () => { setConfirmando(null); setPidePin(false); setPin(''); };

    if (!ventas && !error) return <p>Cargando ventas…</p>;

    return (
        <div className="form">
            {error && (
                <p className="error-msg">{error} <button type="button" className="btn-sec" onClick={cargar}>Reintentar</button></p>
            )}
            {ventas && ventas.length === 0 && <p>Todavía no hay ventas en esta caja.</p>}

            <ul className="cc-lista-simple">
                {ventas?.map((v) => {
                    const anulada = v.estado === 'ANULADO';
                    const deCuenta = Boolean(v.cuentaCorrienteId);
                    return (
                        <li key={v._id} className={`cc-cargo${anulada ? ' venta--anulada' : ''}`}>
                            <details>
                                <summary className="cc-cargo__cab">
                                    <span>
                                        {hora(v.createdAt)} · {v.cliente}
                                        {deCuenta && ' · Cuenta corriente'}
                                        {anulada && ' · Anulada'}
                                        {v.descuento > 0 && <span className="dif--menos"> · desc. {$(v.descuento)}</span>}
                                        {v.recargo > 0 && <span className="dif--mas"> · rec. {$(v.recargo)}</span>}
                                    </span>
                                    <strong>{$(v.total)}</strong>
                                </summary>

                                <LineasVenta productos={v.productos} />
                                <PagosVenta venta={v} />

                                {!anulada && (
                                    confirmando === v._id ? (
                                        <div>
                                            <p>
                                                {deCuenta
                                                    ? 'Se descuenta de la caja, los pagos se revierten y la cuenta corriente vuelve a quedar abierta con todo lo consumido. El stock no cambia. ¿Anular el cobro?'
                                                    : 'Se repone el stock y se descuenta de la caja. ¿Anular esta venta?'}
                                            </p>
                                            {pidePin && (
                                                <div className="campo">
                                                    <label htmlFor={`pin-${v._id}`}>PIN de un encargado</label>
                                                    <input id={`pin-${v._id}`} type="password" inputMode="numeric" maxLength={6} autoFocus
                                                        autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
                                                </div>
                                            )}
                                            <div className="form__acciones">
                                                <button type="button" className="btn-sec" disabled={anulando} onClick={cancelar}>No</button>
                                                <button type="button" className="btn-peligro" disabled={anulando || (pidePin && pin.length < 4)} onClick={() => anular(v)}>
                                                    {anulando ? 'Anulando…' : pidePin ? 'Autorizar y anular' : 'Sí, anular'}
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <button type="button" className="btn-sec" onClick={() => { cancelar(); setConfirmando(v._id); }}>
                                            {deCuenta ? 'Anular cobro (vuelve a cuenta corriente)' : 'Anular venta'}
                                        </button>
                                    )
                                )}
                            </details>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
