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
        try {
            // Anular pide el PIN de un encargado: la api abre el teclado sola
            if (v.cuentaCorrienteId) await anularCobroCuenta(empresaActivaId, v.cuentaCorrienteId);
            else await anularVenta(empresaActivaId, v._id);
            cancelar();
            avisar(v.cuentaCorrienteId ? 'Cobro anulado: la cuenta volvió a quedar abierta' : 'Venta anulada', { tipo: 'info' });
            await cargar();
            onCambio?.(); // el padre recarga caja, stock y cuentas
        } catch (e) {
            setError(e.message);
        } finally {
            setAnulando(false);
            onOcupado?.(false);
        }
    };

    const cancelar = () => setConfirmando(null);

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
                                            <div className="form__acciones">
                                                <button type="button" className="btn-sec" disabled={anulando} onClick={cancelar}>No</button>
                                                <button type="button" className="btn-peligro" disabled={anulando} onClick={() => anular(v)}>
                                                    {anulando ? 'Anulando…' : 'Sí, anular'}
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
