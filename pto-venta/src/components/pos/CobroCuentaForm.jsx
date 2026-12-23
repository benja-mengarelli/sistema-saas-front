import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { cobrarCuenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import { cent } from '../../utils/pagos';
import { TITULARES } from '../../utils/titulares';
import { bloqueInicial, calcularBloque } from '../../utils/bloquePago';
import { nuevaClave } from '../../utils/id';
import { conPunteroFino } from '../../utils/dispositivo';
import BloquePago from './BloquePago';

const dinero = (c) => formatoPrecio.format(c / 100);

/*
 * Cobrar una mesa o cuenta en un paso: paga lo que falta y la cierra.
 * Un bloque por dueño (productos / alquileres), cada uno con su redondeo, su
 * medio de pago, su "paga con" y la opción de dividir en varios pagos.
 * Los pagos parciales que ya tenía la cuenta se descuentan solos.
 */
export default function CobroCuentaForm({ cuenta, hayCaja, onCobrada, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const claveRef = useRef(nuevaClave());
    const partes = TITULARES
        .map((t) => ({ ...t, cargos: cuenta.titulares?.[t.id]?.cargos ?? 0, pagado: cuenta.titulares?.[t.id]?.pagado ?? 0 }))
        .filter((t) => t.cargos > 0);
    const mixta = partes.length > 1;

    const [bloques, setBloques] = useState(() => Object.fromEntries(partes.map((t) => [t.id, bloqueInicial(t.cargos)])));
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const filas = partes.map((t) => {
        const b = bloques[t.id];
        const listaC = cent(t.cargos);
        const montoC = cent(b.monto);
        const pagadoC = cent(t.pagado);
        const aPagarC = Math.max(montoC - pagadoC, 0);
        return { ...t, b, listaC, montoC, pagadoC, aPagarC, r: calcularBloque(b, aPagarC) };
    });
    const totalC = filas.reduce((s, f) => s + f.montoC, 0);
    const aPagarC = filas.reduce((s, f) => s + f.aPagarC, 0);

    const problemaDe = (f) => {
        const quien = mixta ? `${f.label}: ` : '';
        if (f.montoC <= 0) return `${quien}el monto a cobrar debe ser mayor a 0`;
        if (f.montoC > f.listaC) return `${quien}el monto no puede superar ${dinero(f.listaC)}`;
        if (f.pagadoC > f.montoC) return `${quien}ya se pagaron ${dinero(f.pagadoC)}, subí el monto`;
        if (f.r.problema === 'faltan') return `${quien}faltan ${dinero(f.r.faltaC)}`;
        if (f.r.problema === 'vuelto') return `${quien}el vuelto solo puede salir del efectivo`;
        return null;
    };
    const problema = !hayCaja ? 'Abrí una caja para poder cobrar' : filas.map(problemaDe).find(Boolean) ?? null;

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        if (problema) return setError(problema);
        setError(null);

        setGuardando(true);
        onOcupado?.(true);
        try {
            const venta = await cobrarCuenta(empresaActivaId, cuenta._id, {
                claveIdempotencia: claveRef.current,
                pagos: filas.flatMap((f) => f.r.pagos.map((p) => ({ tipoPago: p.tipoPago, monto: p.c / 100, titular: f.id }))),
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
                        <BloquePago
                            key={f.id} id={f.id} titulo={mixta ? f.label : 'Total'} listaC={f.listaC}
                            pagadoC={f.pagadoC} aPagarC={f.aPagarC} estado={f.b} resultado={f.r}
                            enfocar={enfocar} soloDescuento
                            onCambiar={(nuevo) => setBloques((bs) => ({ ...bs, [f.id]: nuevo }))}
                        />
                    ))}
                </div>

                {error && <p className="error-msg">{error}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-prim btn-exito" disabled={guardando || Boolean(problema)}>
                        {guardando ? <><span className="spinner" aria-hidden="true" />Cobrando…</>
                            : aPagarC > 0 ? `Cobrar ${dinero(aPagarC)}` : 'Cerrar cuenta'}
                    </button>
                </div>
                {problema && <p className="ayuda">{problema}</p>}
                {enfocar && <p className="ayuda cobro__atajo">Enter cobra · Esc cancela</p>}
            </fieldset>
        </form>
    );
}
