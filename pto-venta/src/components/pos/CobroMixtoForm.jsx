import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { crearVenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import { TIPOS, cent } from '../../utils/pagos';
import { TITULARES } from '../../utils/titulares';
import { conPunteroFino } from '../../utils/dispositivo';
import BotonInvitar from './BotonInvitar';

const dinero = (c) => formatoPrecio.format(c / 100);

const redondeos = (totalC) => {
    const paso = 10000;
    if (totalC < paso || totalC % paso === 0) return [];
    return [Math.floor(totalC / paso) * paso, Math.ceil(totalC / paso) * paso];
};

/*
 * Cobro de un carrito con productos Y alquileres: un bloque por dueño, cada uno
 * con su monto (redondeo propio) y su medio de pago. Un solo "Paga con" para el
 * efectivo, porque el cliente paga con un billete. Un solo botón registra todo.
 */
export default function CobroMixtoForm({ lineas, total, totales, clave, onVendida, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [bloques, setBloques] = useState(() => Object.fromEntries(
        TITULARES.map((t) => [t.id, { monto: String(totales[t.id]), medio: 'EFECTIVO', ajustando: false }])));
    const [pagaCon, setPagaCon] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const cobrarRef = useRef(null);

    const cambiar = (id, cambios) => setBloques((b) => ({ ...b, [id]: { ...b[id], ...cambios } }));

    const filas = TITULARES.map((t) => {
        const b = bloques[t.id];
        const listaC = cent(totales[t.id]);
        const montoC = cent(b.monto);
        return { ...t, ...b, listaC, montoC, ajusteC: montoC - listaC };
    });
    const totalC = filas.reduce((s, f) => s + f.montoC, 0);
    const efectivoC = filas.filter((f) => f.medio === 'EFECTIVO').reduce((s, f) => s + f.montoC, 0);
    const pagaConC = pagaCon === '' ? efectivoC : cent(pagaCon);
    const vueltoC = Math.max(pagaConC - efectivoC, 0);
    const faltaC = Math.max(efectivoC - pagaConC, 0);

    const problema =
        filas.some((f) => f.montoC <= 0) ? 'Cada parte tiene que cobrarse por más de $0'
        : faltaC > 0 ? `Faltan ${dinero(faltaC)} de efectivo`
        : null;

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        if (problema) return setError(problema);
        setError(null);

        // El vuelto sale del primer bloque en efectivo (el back lo descuenta de ahí)
        let sobra = vueltoC;
        const pagos = filas.map((f) => {
            let c = f.montoC;
            if (sobra > 0 && f.medio === 'EFECTIVO') { c += sobra; sobra = 0; }
            return { tipoPago: f.medio, monto: c / 100, titular: f.id };
        });

        setGuardando(true);
        onOcupado?.(true);
        try {
            const venta = await crearVenta(empresaActivaId, {
                claveIdempotencia: clave,
                items: lineas.map((l) => ({ producto: l.producto, cantidad: l.cantidad })),
                pagos,
                montos: Object.fromEntries(filas.map((f) => [f.id, f.montoC / 100])),
            });
            onOcupado?.(false);
            avisar(`Venta registrada · ${formatoPrecio.format(venta.total)}`, {
                destacado: venta.vuelto > 0 ? `Vuelto ${formatoPrecio.format(venta.vuelto)}` : null,
                duracion: venta.vuelto > 0 ? 8000 : 3500,
            });
            onVendida();
        } catch (err) {
            setError(err.timeout ? `${err.message} Podés volver a cobrar: la venta no se duplica.` : err.message);
            setGuardando(false);
            onOcupado?.(false);
        }
    };

    const enfocar = conPunteroFino();

    return (
        <form className="form cobro" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="cobro__monto">
                    <span className="ayuda">A cobrar en total</span>
                    <strong>{dinero(totalC)}</strong>
                </div>

                <div className="cobro-bloques">
                    {filas.map((f) => (
                        <section key={f.id} className={`cobro-bloque cobro-bloque--${f.id.toLowerCase()}`}>
                            <header className="cobro-bloque__cab">
                                <h3>{f.label}</h3>
                                <strong>{dinero(f.montoC)}</strong>
                            </header>
                            {f.ajusteC !== 0 && (
                                <span className={`ayuda ${f.ajusteC > 0 ? 'dif--mas' : 'dif--menos'}`}>
                                    {f.ajusteC > 0 ? 'Recargo' : 'Descuento'} {dinero(Math.abs(f.ajusteC))} sobre {dinero(f.listaC)}
                                </span>
                            )}
                            {f.ajustando ? (
                                <div className="cobro__ajuste">
                                    <input
                                        type="number" min="0" step="any" inputMode="decimal" aria-label={`Monto de ${f.label}`}
                                        value={f.monto} onChange={(e) => cambiar(f.id, { monto: e.target.value })} autoFocus={enfocar}
                                    />
                                    {redondeos(f.listaC).map((r) => (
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
                        </section>
                    ))}
                </div>

                {efectivoC > 0 && (
                    <div className="campo">
                        <label htmlFor="cm-paga">Paga con (efectivo: {dinero(efectivoC)} · vacío = justo)</label>
                        <input
                            id="cm-paga" type="number" min="0" step="any" inputMode="decimal"
                            placeholder={String(efectivoC / 100)} value={pagaCon} onChange={(e) => setPagaCon(e.target.value)}
                        />
                    </div>
                )}

                {(vueltoC > 0 || faltaC > 0) && (
                    <div className={`cobro__resultado ${vueltoC > 0 ? 'cobro__resultado--vuelto' : 'cobro__resultado--falta'}`}>
                        <span>{vueltoC > 0 ? 'Vuelto' : 'Falta'}</span>
                        <strong>{dinero(vueltoC || faltaC)}</strong>
                    </div>
                )}

                {error && <p className="error-msg">{error}</p>}

                <div className="form__acciones">
                    <BotonInvitar lineas={lineas} total={total} clave={clave} onVendida={onVendida}
                        onOcupado={onOcupado} onError={setError} deshabilitado={guardando} />
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button ref={cobrarRef} type="submit" className="btn-prim btn-exito" disabled={guardando || Boolean(problema)}>
                        {guardando ? <><span className="spinner" aria-hidden="true" />Cobrando…</> : `Cobrar ${dinero(totalC)}`}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
