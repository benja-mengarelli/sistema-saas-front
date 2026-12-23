import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { crearVenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import { TIPOS, cent } from '../../utils/pagos';
import { conPunteroFino } from '../../utils/dispositivo';
import BotonInvitar from './BotonInvitar';

const dinero = (c) => formatoPrecio.format(c / 100);

let contador = 0;
const nuevaFila = (tipoPago, monto) => ({ key: `pago-${++contador}`, tipoPago, monto });

// Redondeos sugeridos a la centena (hacia abajo y hacia arriba)
const redondeos = (totalC) => {
    const paso = 10000; // $100 en centavos
    if (totalC < paso || totalC % paso === 0) return [];
    return [Math.floor(totalC / paso) * paso, Math.ceil(totalC / paso) * paso];
};

/*
 * Camino normal (un solo pago): elegir medio → (efectivo: con cuánto paga, opcional) → Enter.
 * Lo menos común queda escondido detrás de un link: ajustar el monto y dividir el pago.
 */
export default function CobrarForm({ lineas, total, clave, onVendida, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [monto, setMonto] = useState(String(total)); // monto a cobrar: se puede redondear
    const [ajustando, setAjustando] = useState(false);
    const [metodo, setMetodo] = useState('EFECTIVO');
    const [pagaCon, setPagaCon] = useState('');        // solo efectivo; vacío = paga justo
    const [dividido, setDividido] = useState(false);
    const [filas, setFilas] = useState([]);
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const pagaConRef = useRef(null);
    const cobrarRef = useRef(null);

    const totalC = cent(total);
    const montoC = cent(monto);
    const ajusteC = montoC - totalC;

    // Pagos que se van a mandar, según el modo
    const pagos = dividido
        ? filas.map((f) => ({ tipoPago: f.tipoPago, c: cent(f.monto) }))
        : [{ tipoPago: metodo, c: metodo === 'EFECTIVO' && pagaCon !== '' ? cent(pagaCon) : montoC }];

    const entregadoC = pagos.reduce((s, p) => s + p.c, 0);
    const efectivoC = pagos.filter((p) => p.tipoPago === 'EFECTIVO').reduce((s, p) => s + p.c, 0);
    const faltaC = Math.max(montoC - entregadoC, 0);
    const vueltoC = Math.max(entregadoC - montoC, 0);

    const problema =
        montoC <= 0 ? 'El monto a cobrar debe ser mayor a 0'
        : faltaC > 0 ? `Faltan ${dinero(faltaC)}`
        : vueltoC > efectivoC ? 'El vuelto solo puede salir de lo pagado en efectivo'
        : null;

    // Al elegir medio, el foco va a donde sigue el flujo: Enter siempre termina cobrando
    const elegirMetodo = (id) => {
        setMetodo(id);
        if (!conPunteroFino()) return;
        requestAnimationFrame(() => (id === 'EFECTIVO' ? pagaConRef.current : cobrarRef.current)?.focus());
    };

    const pasarADividido = () => {
        setFilas([nuevaFila(metodo, monto), nuevaFila(metodo === 'EFECTIVO' ? 'TRANSFERENCIA' : 'EFECTIVO', '')]);
        setDividido(true);
    };
    const volverASimple = () => { setDividido(false); setFilas([]); };

    const cambiarFila = (key, cambios) =>
        setFilas((fs) => fs.map((f) => (f.key === key ? { ...f, ...cambios } : f)));
    const quitarFila = (key) => setFilas((fs) => fs.filter((f) => f.key !== key));
    const agregarFila = () => {
        const libre = TIPOS.find((t) => !filas.some((f) => f.tipoPago === t.id))?.id ?? 'EFECTIVO';
        setFilas((fs) => [...fs, nuevaFila(libre, faltaC > 0 ? String(faltaC / 100) : '')]);
    };

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        if (problema) return setError(problema);
        setError(null);

        const payload = {
            claveIdempotencia: clave,
            items: lineas.map((l) => ({ producto: l.producto, cantidad: l.cantidad })),
            pagos: pagos.filter((p) => p.c > 0).map((p) => ({ tipoPago: p.tipoPago, monto: p.c / 100 })),
            ...(ajusteC !== 0 && { montoACobrar: montoC / 100 }),
        };

        setGuardando(true);
        onOcupado?.(true);
        try {
            const venta = await crearVenta(empresaActivaId, payload);
            onOcupado?.(false);
            if (venta.vuelto > 0) {
                avisar(`Venta registrada · ${formatoPrecio.format(venta.total)}`, {
                    destacado: `Vuelto ${formatoPrecio.format(venta.vuelto)}`, duracion: 8000,
                });
            } else {
                avisar('Venta registrada', { destacado: formatoPrecio.format(venta.total) });
            }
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
                {/* Monto a cobrar */}
                <div className="cobro__monto">
                    <span className="ayuda">A cobrar</span>
                    <strong>{dinero(montoC)}</strong>
                    {ajusteC !== 0 && (
                        <span className={`ayuda ${ajusteC > 0 ? 'dif--mas' : 'dif--menos'}`}>
                            {ajusteC > 0 ? 'Recargo' : 'Descuento'} {dinero(Math.abs(ajusteC))} sobre {dinero(totalC)}
                        </span>
                    )}
                    {!ajustando && (
                        <button type="button" className="link-btn" onClick={() => setAjustando(true)}>
                            Ajustar monto
                        </button>
                    )}
                </div>

                {ajustando && (
                    <div className="campo">
                        <label htmlFor="cb-monto">Monto a cobrar</label>
                        <div className="cobro__ajuste">
                            <input
                                id="cb-monto" type="number" min="0" step="any" inputMode="decimal"
                                value={monto} onChange={(e) => setMonto(e.target.value)} autoFocus={enfocar}
                            />
                            {redondeos(totalC).map((r) => (
                                <button key={r} type="button" className="btn-sec btn-chico" onClick={() => setMonto(String(r / 100))}>
                                    {dinero(r)}
                                </button>
                            ))}
                            {ajusteC !== 0 && (
                                <button type="button" className="btn-sec btn-chico" onClick={() => setMonto(String(total))}>
                                    Sin ajuste
                                </button>
                            )}
                        </div>
                    </div>
                )}

                {!dividido ? (
                    <>
                        <div className="cobro__metodos" role="radiogroup" aria-label="Medio de pago">
                            {TIPOS.map((t) => (
                                <button
                                    key={t.id} type="button" role="radio" aria-checked={metodo === t.id}
                                    className={`cobro__metodo${metodo === t.id ? ' cobro__metodo--on' : ''}`}
                                    onClick={() => elegirMetodo(t.id)}
                                >
                                    {t.label}
                                </button>
                            ))}
                        </div>

                        {metodo === 'EFECTIVO' && (
                            <div className="campo">
                                <label htmlFor="cb-paga">Paga con (vacío = justo)</label>
                                <input
                                    ref={pagaConRef} id="cb-paga" type="number" min="0" step="any" inputMode="decimal"
                                    placeholder={String(montoC / 100)}
                                    value={pagaCon} onChange={(e) => setPagaCon(e.target.value)}
                                    autoFocus={enfocar && !ajustando}
                                />
                            </div>
                        )}

                        <button type="button" className="link-btn" onClick={pasarADividido}>
                            Dividir en varios pagos
                        </button>
                    </>
                ) : (
                    <div className="form">
                        {filas.map((f) => (
                            <div className="fila-pago" key={f.key}>
                                <select
                                    value={f.tipoPago} aria-label="Tipo de pago"
                                    onChange={(e) => cambiarFila(f.key, { tipoPago: e.target.value })}
                                >
                                    {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                                </select>
                                <input
                                    type="number" min="0" step="any" inputMode="decimal" aria-label="Monto"
                                    value={f.monto} onChange={(e) => cambiarFila(f.key, { monto: e.target.value })}
                                />
                                <button
                                    type="button" className="btn-sec" onClick={() => quitarFila(f.key)}
                                    disabled={filas.length <= 1} aria-label="Quitar pago"
                                >
                                    ✕
                                </button>
                            </div>
                        ))}
                        <div className="cobro__links">
                            {filas.length < TIPOS.length && (
                                <button type="button" className="link-btn" onClick={agregarFila}>+ Agregar otro pago</button>
                            )}
                            <button type="button" className="link-btn" onClick={volverASimple}>Un solo pago</button>
                        </div>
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
                        {guardando ? <><span className="spinner" aria-hidden="true" />Cobrando…</> : `Cobrar ${dinero(montoC)}`}
                    </button>
                </div>
                {enfocar && <p className="ayuda cobro__atajo">Enter cobra · Esc cancela</p>}
            </fieldset>
        </form>
    );
}
