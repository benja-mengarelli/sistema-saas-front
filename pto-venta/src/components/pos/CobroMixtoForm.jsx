import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { crearVenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import { cent } from '../../utils/pagos';
import { TITULARES } from '../../utils/titulares';
import { bloqueInicial, calcularBloque } from '../../utils/bloquePago';
import { conPunteroFino } from '../../utils/dispositivo';
import BotonInvitar from './BotonInvitar';
import BloquePago from './BloquePago';

const dinero = (c) => formatoPrecio.format(c / 100);

/*
 * Cobro de un carrito con productos Y alquileres: un bloque por dueño, cada uno
 * como el cobro de un solo producto (monto con redondeo, medio, "paga con" y
 * dividir en varios pagos). Un solo botón registra todo.
 */
export default function CobroMixtoForm({ lineas, total, totales, clave, onVendida, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [bloques, setBloques] = useState(() => Object.fromEntries(TITULARES.map((t) => [t.id, bloqueInicial(totales[t.id])])));
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const filas = TITULARES.map((t) => {
        const b = bloques[t.id];
        const montoC = cent(b.monto);
        return { ...t, b, listaC: cent(totales[t.id]), montoC, r: calcularBloque(b, montoC) };
    });
    const totalC = filas.reduce((s, f) => s + f.montoC, 0);
    const vueltoC = filas.reduce((s, f) => s + f.r.vueltoC, 0);

    const problemaDe = (f) => {
        if (f.montoC <= 0) return `${f.label}: el monto tiene que ser mayor a $0`;
        if (f.r.problema === 'faltan') return `${f.label}: faltan ${dinero(f.r.faltaC)}`;
        if (f.r.problema === 'vuelto') return `${f.label}: el vuelto solo puede salir del efectivo`;
        return null;
    };
    const problema = filas.map(problemaDe).find(Boolean) ?? null;

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        if (problema) return setError(problema);
        setError(null);

        setGuardando(true);
        onOcupado?.(true);
        try {
            const venta = await crearVenta(empresaActivaId, {
                claveIdempotencia: clave,
                items: lineas.map((l) => ({ producto: l.producto, cantidad: l.cantidad })),
                pagos: filas.flatMap((f) => f.r.pagos.map((p) => ({ tipoPago: p.tipoPago, monto: p.c / 100, titular: f.id }))),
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
                    {vueltoC > 0 && <span className="dif--mas">Vuelto total {dinero(vueltoC)}</span>}
                </div>

                <div className="cobro-bloques">
                    {filas.map((f) => (
                        <BloquePago
                            key={f.id} id={f.id} titulo={f.label} listaC={f.listaC} aPagarC={f.montoC}
                            estado={f.b} resultado={f.r} enfocar={enfocar}
                            onCambiar={(nuevo) => setBloques((bs) => ({ ...bs, [f.id]: nuevo }))}
                        />
                    ))}
                </div>

                {error && <p className="error-msg">{error}</p>}

                <div className="form__acciones">
                    <BotonInvitar lineas={lineas} total={total} clave={clave} onVendida={onVendida}
                        onOcupado={onOcupado} onError={setError} deshabilitado={guardando} />
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-prim btn-exito" disabled={guardando || Boolean(problema)}>
                        {guardando ? <><span className="spinner" aria-hidden="true" />Cobrando…</> : `Cobrar ${dinero(totalC)}`}
                    </button>
                </div>
                {problema && <p className="ayuda">{problema}</p>}
            </fieldset>
        </form>
    );
}
