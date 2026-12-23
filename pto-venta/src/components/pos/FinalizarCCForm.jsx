import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { finalizarCuenta } from '../../api/posApi';
import { nuevaClave } from '../../utils/id';
import { formatoPrecio } from '../../utils/formato';
import { cent } from '../../utils/pagos';
import { TITULARES } from '../../utils/titulares';

const dinero = (c) => formatoPrecio.format(c / 100);

// Cada parte (productos / alquileres) se cobra con su propio monto: el redondeo
// de una no toca a la otra. Con una sola parte, es un único monto como siempre.
export default function FinalizarCCForm({ cuenta, hayCaja, onFinalizada, onTerminar, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const claveRef = useRef(nuevaClave());
    const partes = TITULARES
        .map((t) => ({ ...t, cargos: cuenta.titulares?.[t.id]?.cargos ?? 0, pagado: cuenta.titulares?.[t.id]?.pagado ?? 0 }))
        .filter((t) => t.cargos > 0);
    const mixta = partes.length > 1;
    const [montos, setMontos] = useState(() => Object.fromEntries(partes.map((t) => [t.id, String(t.cargos)])));
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const filas = partes.map((t) => {
        const totalC = cent(t.cargos);
        const montoC = cent(montos[t.id]);
        const pagadoC = cent(t.pagado);
        return { ...t, totalC, montoC, pagadoC, descuentoC: totalC - montoC,
            faltaC: Math.max(montoC - pagadoC, 0), sobraC: Math.max(pagadoC - montoC, 0) };
    });
    const totalMontoC = filas.reduce((s, f) => s + f.montoC, 0);

    const problemaDe = (f) => {
        const quien = mixta ? `${f.label}: ` : '';
        if (f.montoC <= 0) return `${quien}el monto a cobrar debe ser mayor a 0`;
        if (f.montoC > f.totalC) return `${quien}el monto no puede superar ${dinero(f.totalC)}`;
        if (f.faltaC > 0) return `${quien}faltan ${dinero(f.faltaC)}, registrá otro pago antes de finalizar`;
        if (f.sobraC > 0) return `${quien}los pagos superan el monto por ${dinero(f.sobraC)}, subí el monto`;
        return null;
    };
    const problema = !hayCaja ? 'Abrí una caja para poder finalizar la cuenta' : filas.map(problemaDe).find(Boolean) ?? null;

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        if (problema) return setError(problema);
        setError(null);
        setGuardando(true);
        onOcupado?.(true);
        try {
            const conAjuste = filas.some((f) => f.descuentoC !== 0);
            const venta = await finalizarCuenta(empresaActivaId, cuenta._id, {
                claveIdempotencia: claveRef.current,
                ...(conAjuste && (mixta
                    ? { montos: Object.fromEntries(filas.map((f) => [f.id, f.montoC / 100])) }
                    : { montoACobrar: filas[0].montoC / 100 })),
            });
            onOcupado?.(false);
            avisar(`Cuenta de ${cuenta.cliente} finalizada`, { destacado: formatoPrecio.format(venta.total) });
            onFinalizada();
            onTerminar();
        } catch (err) {
            setError(err.timeout ? `${err.message} Podés volver a tocar Finalizar: no se duplica.` : err.message);
            setGuardando(false);
            onOcupado?.(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <div className={mixta ? 'cobro-bloques' : undefined}>
                    {filas.map((f) => (
                        <section key={f.id} className={mixta ? `cobro-bloque cobro-bloque--${f.id.toLowerCase()}` : undefined}>
                            {mixta && <header className="cobro-bloque__cab"><h3>{f.label}</h3><strong>{dinero(f.montoC)}</strong></header>}
                            <div className="campo">
                                <label htmlFor={`fin-${f.id}`}>Monto a cobrar (podés redondear hacia abajo)</label>
                                <input
                                    id={`fin-${f.id}`} type="number" min="0" max={f.cargos} step="any" inputMode="decimal"
                                    value={montos[f.id]} onChange={(e) => setMontos((m) => ({ ...m, [f.id]: e.target.value }))}
                                />
                            </div>
                            <div className="resumen">
                                <div className="resumen-fila"><span>Consumido</span><span>{dinero(f.totalC)}</span></div>
                                {f.descuentoC > 0 && <div className="resumen-fila"><span>Descuento</span><span className="dif--menos">{dinero(f.descuentoC)}</span></div>}
                                <div className="resumen-fila resumen-fila--total"><span>A cobrar</span><span>{dinero(f.montoC)}</span></div>
                                <div className="resumen-fila"><span>Ya pagado</span><span>{dinero(f.pagadoC)}</span></div>
                                {f.faltaC > 0 && <div className="resumen-fila"><span>Falta</span><span className="dif--menos">{dinero(f.faltaC)}</span></div>}
                            </div>
                        </section>
                    ))}
                </div>

                <p>Al finalizar, los pagos se registran en la caja abierta{mixta ? `, cada uno a nombre de su dueño (total ${dinero(totalMontoC)})` : ' como una sola venta'}.</p>

                {(error || problema) && <p className="error-msg">{error || problema}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-prim btn-exito" disabled={guardando || Boolean(problema)}>
                        {guardando ? <><span className="spinner" aria-hidden="true" />Finalizando…</> : 'Finalizar cuenta'}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
