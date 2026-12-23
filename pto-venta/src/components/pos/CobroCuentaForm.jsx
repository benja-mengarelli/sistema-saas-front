import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { cobrarCuenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import { TIPOS, cent } from '../../utils/pagos';
import { TITULARES } from '../../utils/titulares';
import { nuevaClave } from '../../utils/id';
import { conPunteroFino } from '../../utils/dispositivo';

const dinero = (c) => formatoPrecio.format(c / 100);

const redondeos = (totalC) => {
    const paso = 10000; // $100 en centavos
    if (totalC < paso || totalC % paso === 0) return [];
    return [Math.floor(totalC / paso) * paso, Math.ceil(totalC / paso) * paso];
};

/*
 * Cobrar una mesa o cuenta en un paso: paga lo que falta y la cierra.
 * Un bloque por dueño (productos / alquileres), cada uno con su redondeo y su
 * medio de pago. Los pagos parciales que ya tenía la cuenta se descuentan solos.
 * Para dividir un mismo dueño en dos medios, primero "Registrar pago" con uno.
 */
export default function CobroCuentaForm({ cuenta, hayCaja, onCobrada, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const claveRef = useRef(nuevaClave());
    const partes = TITULARES
        .map((t) => ({ ...t, cargos: cuenta.titulares?.[t.id]?.cargos ?? 0, pagado: cuenta.titulares?.[t.id]?.pagado ?? 0 }))
        .filter((t) => t.cargos > 0);
    const mixta = partes.length > 1;

    const [bloques, setBloques] = useState(() => Object.fromEntries(
        partes.map((t) => [t.id, { monto: String(t.cargos), medio: 'EFECTIVO', ajustando: false }])));
    const [pagaCon, setPagaCon] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const cambiar = (id, cambios) => setBloques((b) => ({ ...b, [id]: { ...b[id], ...cambios } }));

    const filas = partes.map((t) => {
        const b = bloques[t.id];
        const listaC = cent(t.cargos);
        const montoC = cent(b.monto);
        const pagadoC = cent(t.pagado);
        return { ...t, ...b, listaC, montoC, pagadoC, ajusteC: montoC - listaC, faltaC: Math.max(montoC - pagadoC, 0) };
    });
    const totalC = filas.reduce((s, f) => s + f.montoC, 0);
    const aPagarC = filas.reduce((s, f) => s + f.faltaC, 0);
    const efectivoC = filas.filter((f) => f.faltaC > 0 && f.medio === 'EFECTIVO').reduce((s, f) => s + f.faltaC, 0);
    const pagaConC = pagaCon === '' ? efectivoC : cent(pagaCon);
    const vueltoC = Math.max(pagaConC - efectivoC, 0);
    const faltaEfectivoC = Math.max(efectivoC - pagaConC, 0);

    const problemaDe = (f) => {
        const quien = mixta ? `${f.label}: ` : '';
        if (f.montoC <= 0) return `${quien}el monto a cobrar debe ser mayor a 0`;
        if (f.montoC > f.listaC) return `${quien}el monto no puede superar ${dinero(f.listaC)}`;
        if (f.pagadoC > f.montoC) return `${quien}ya se pagaron ${dinero(f.pagadoC)}, subí el monto`;
        return null;
    };
    const problema = !hayCaja ? 'Abrí una caja para poder cobrar'
        : filas.map(problemaDe).find(Boolean)
        ?? (faltaEfectivoC > 0 ? `Faltan ${dinero(faltaEfectivoC)} de efectivo` : null);

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        if (problema) return setError(problema);
        setError(null);

        // El vuelto sale del primer bloque en efectivo (el back lo descuenta de ahí)
        let sobra = vueltoC;
        const pagos = filas.filter((f) => f.faltaC > 0).map((f) => {
            let c = f.faltaC;
            if (sobra > 0 && f.medio === 'EFECTIVO') { c += sobra; sobra = 0; }
            return { tipoPago: f.medio, monto: c / 100, titular: f.id };
        });

        setGuardando(true);
        onOcupado?.(true);
        try {
            const venta = await cobrarCuenta(empresaActivaId, cuenta._id, {
                claveIdempotencia: claveRef.current,
                pagos,
                montos: Object.fromEntries(filas.map((f) => [f.id, f.montoC / 100])),
            });
            onOcupado?.(false);
            avisar(`${cuenta.cliente} cobrada · ${formatoPrecio.format(venta.total)}`, {
                destacado: venta.vuelto > 0 ? `Vuelto ${formatoPrecio.format(venta.vuelto)}` : null,
                duracion: venta.vuelto > 0 ? 8000 : 3500,
            });
            onCobrada();
        } catch (err) {
            setError(err.timeout ? `${err.message} Podés volver a cobrar: no se duplica.` : err.message);
            setGuardando(false);
            onOcupado?.(false);
        }
    };

    const enfocar = conPunteroFino();

    return (
        <form className="form cobro" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="cobro__monto">
                    <span className="ayuda">{aPagarC < totalC ? 'Falta pagar' : 'A cobrar'}</span>
                    <strong>{dinero(aPagarC)}</strong>
                    {aPagarC < totalC && <span className="ayuda">de {dinero(totalC)} (ya pagaron {dinero(totalC - aPagarC)})</span>}
                </div>

                <div className={mixta ? 'cobro-bloques' : undefined}>
                    {filas.map((f) => (
                        <section key={f.id} className={`cobro-bloque cobro-bloque--${f.id.toLowerCase()}`}>
                            <header className="cobro-bloque__cab">
                                <h3>{mixta ? f.label : 'Total'}</h3>
                                <strong>{dinero(f.montoC)}</strong>
                            </header>
                            {f.ajusteC !== 0 && (
                                <span className={`ayuda ${f.ajusteC > 0 ? 'dif--mas' : 'dif--menos'}`}>
                                    Descuento {dinero(Math.abs(f.ajusteC))} sobre {dinero(f.listaC)}
                                </span>
                            )}
                            {f.pagadoC > 0 && (
                                <span className="ayuda">Ya pagado {dinero(f.pagadoC)} · falta <b>{dinero(f.faltaC)}</b></span>
                            )}
                            {f.ajustando ? (
                                <div className="cobro__ajuste">
                                    <input
                                        type="number" min="0" step="any" inputMode="decimal" aria-label={`Monto de ${f.label}`}
                                        value={f.monto} onChange={(e) => cambiar(f.id, { monto: e.target.value })} autoFocus={enfocar}
                                    />
                                    {redondeos(f.listaC).filter((r) => r < f.listaC).map((r) => (
                                        <button key={r} type="button" className="btn-sec btn-chico" onClick={() => cambiar(f.id, { monto: String(r / 100) })}>
                                            {dinero(r)}
                                        </button>
                                    ))}
                                    {f.ajusteC !== 0 && (
                                        <button type="button" className="btn-sec btn-chico" onClick={() => cambiar(f.id, { monto: String(f.listaC / 100) })}>
                                            Sin ajuste
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <button type="button" className="link-btn" onClick={() => cambiar(f.id, { ajustando: true })}>Ajustar monto</button>
                            )}
                            {f.faltaC > 0 ? (
                                <div className="cobro__metodos" role="radiogroup" aria-label={`Medio de pago de ${f.label}`}>
                                    {TIPOS.map((t) => (
                                        <button
                                            key={t.id} type="button" role="radio" aria-checked={f.medio === t.id}
                                            className={`cobro__metodo${f.medio === t.id ? ' cobro__metodo--on' : ''}`}
                                            onClick={() => cambiar(f.id, { medio: t.id })}
                                        >
                                            {t.label}
                                        </button>
                                    ))}
                                </div>
                            ) : f.montoC > 0 && f.pagadoC === f.montoC && <span className="dif--mas">Pagado</span>}
                        </section>
                    ))}
                </div>

                {efectivoC > 0 && (
                    <div className="campo">
                        <label htmlFor="cc-paga">Paga con (efectivo: {dinero(efectivoC)} · vacío = justo)</label>
                        <input
                            id="cc-paga" type="number" min="0" step="any" inputMode="decimal" autoFocus={enfocar}
                            placeholder={String(efectivoC / 100)} value={pagaCon} onChange={(e) => setPagaCon(e.target.value)}
                        />
                    </div>
                )}

                {(vueltoC > 0 || faltaEfectivoC > 0) && (
                    <div className={`cobro__resultado ${vueltoC > 0 ? 'cobro__resultado--vuelto' : 'cobro__resultado--falta'}`}>
                        <span>{vueltoC > 0 ? 'Vuelto' : 'Falta'}</span>
                        <strong>{dinero(vueltoC || faltaEfectivoC)}</strong>
                    </div>
                )}

                {(error || (problema && problema !== error)) && <p className="error-msg">{error || problema}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-prim btn-exito" disabled={guardando || Boolean(problema)}>
                        {guardando ? <><span className="spinner" aria-hidden="true" />Cobrando…</>
                            : aPagarC > 0 ? `Cobrar ${dinero(aPagarC)}` : 'Cerrar cuenta'}
                    </button>
                </div>
                {enfocar && <p className="ayuda cobro__atajo">Enter cobra · Esc cancela</p>}
            </fieldset>
        </form>
    );
}
