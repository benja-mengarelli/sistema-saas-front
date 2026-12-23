import { formatoPrecio } from '../../utils/formato';
import { TIPOS, cent } from '../../utils/pagos';
import { filaPago, redondeos } from '../../utils/bloquePago';

const dinero = (c) => formatoPrecio.format(c / 100);

/*
 * Un bloque de cobro (productos o alquileres), igual que el cobro de un solo
 * producto: monto (con redondeo), medio de pago, "paga con" para el efectivo y
 * la opción de dividir en varios pagos. Cada bloque calcula su propio vuelto.
 *
 * estado: ver bloqueInicial(). aPagarC: lo que falta pagar en este bloque (centavos).
 * soloDescuento: el monto solo puede bajar (cuentas corrientes y mesas).
 */
export default function BloquePago({
    id, titulo, listaC, pagadoC = 0, aPagarC, resultado, estado, onCambiar, enfocar, soloDescuento = false,
}) {
    const b = estado;
    const montoC = cent(b.monto);
    const ajusteC = montoC - listaC;
    const cambiar = (cambios) => onCambiar({ ...b, ...cambios });

    const pasarADividido = () => cambiar({
        dividido: true,
        filas: [filaPago(b.medio, String(aPagarC / 100)), filaPago(b.medio === 'EFECTIVO' ? 'TRANSFERENCIA' : 'EFECTIVO', '')],
    });
    const cambiarFila = (key, cambios) => cambiar({ filas: b.filas.map((f) => (f.key === key ? { ...f, ...cambios } : f)) });
    const quitarFila = (key) => cambiar({ filas: b.filas.filter((f) => f.key !== key) });
    const agregarFila = () => {
        const libre = TIPOS.find((t) => !b.filas.some((f) => f.tipoPago === t.id))?.id ?? 'EFECTIVO';
        cambiar({ filas: [...b.filas, filaPago(libre, resultado.faltaC > 0 ? String(resultado.faltaC / 100) : '')] });
    };

    const sugeridos = redondeos(listaC).filter((r) => !soloDescuento || r < listaC);

    return (
        <section className={`cobro-bloque cobro-bloque--${id.toLowerCase()}`}>
            <header className="cobro-bloque__cab">
                <h3>{titulo}</h3>
                <strong>{dinero(montoC)}</strong>
            </header>
            {ajusteC !== 0 && (
                <span className={`ayuda ${ajusteC > 0 ? 'dif--mas' : 'dif--menos'}`}>
                    {ajusteC > 0 ? 'Recargo' : 'Descuento'} {dinero(Math.abs(ajusteC))} sobre {dinero(listaC)}
                </span>
            )}
            {pagadoC > 0 && (
                <span className="ayuda">Ya pagado {dinero(pagadoC)} · falta <b>{dinero(aPagarC)}</b></span>
            )}

            {b.ajustando ? (
                <div className="cobro__ajuste">
                    <input
                        type="number" min="0" step="any" inputMode="decimal" aria-label={`Monto de ${titulo}`}
                        value={b.monto} onChange={(e) => cambiar({ monto: e.target.value })} autoFocus={enfocar}
                    />
                    {sugeridos.map((r) => (
                        <button key={r} type="button" className="btn-sec btn-chico" onClick={() => cambiar({ monto: String(r / 100) })}>
                            {dinero(r)}
                        </button>
                    ))}
                    {ajusteC !== 0 && (
                        <button type="button" className="btn-sec btn-chico" onClick={() => cambiar({ monto: String(listaC / 100) })}>
                            Sin ajuste
                        </button>
                    )}
                </div>
            ) : (
                <button type="button" className="link-btn" onClick={() => cambiar({ ajustando: true })}>Ajustar monto</button>
            )}

            {aPagarC <= 0 ? (
                montoC > 0 && <span className="dif--mas">Pagado</span>
            ) : !b.dividido ? (
                <>
                    <div className="cobro__metodos" role="radiogroup" aria-label={`Medio de pago de ${titulo}`}>
                        {TIPOS.map((t) => (
                            <button
                                key={t.id} type="button" role="radio" aria-checked={b.medio === t.id}
                                className={`cobro__metodo${b.medio === t.id ? ' cobro__metodo--on' : ''}`}
                                onClick={() => cambiar({ medio: t.id })}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>
                    {b.medio === 'EFECTIVO' && (
                        <div className="campo">
                            <label htmlFor={`bp-paga-${id}`}>Paga con (vacío = justo)</label>
                            <input
                                id={`bp-paga-${id}`} type="number" min="0" step="any" inputMode="decimal"
                                placeholder={String(aPagarC / 100)} value={b.pagaCon} onChange={(e) => cambiar({ pagaCon: e.target.value })}
                            />
                        </div>
                    )}
                    <button type="button" className="link-btn" onClick={pasarADividido}>Dividir en varios pagos</button>
                </>
            ) : (
                <div className="form">
                    {b.filas.map((f) => (
                        <div className="fila-pago" key={f.key}>
                            <select value={f.tipoPago} aria-label="Tipo de pago" onChange={(e) => cambiarFila(f.key, { tipoPago: e.target.value })}>
                                {TIPOS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                            </select>
                            <input
                                type="number" min="0" step="any" inputMode="decimal" aria-label="Monto"
                                value={f.monto} onChange={(e) => cambiarFila(f.key, { monto: e.target.value })}
                            />
                            <button type="button" className="btn-sec" onClick={() => quitarFila(f.key)}
                                disabled={b.filas.length <= 1} aria-label="Quitar pago">✕</button>
                        </div>
                    ))}
                    <div className="cobro__links">
                        {b.filas.length < TIPOS.length && (
                            <button type="button" className="link-btn" onClick={agregarFila}>+ Agregar otro pago</button>
                        )}
                        <button type="button" className="link-btn" onClick={() => cambiar({ dividido: false, filas: [] })}>Un solo pago</button>
                    </div>
                </div>
            )}

            {aPagarC > 0 && (resultado.vueltoC > 0 || resultado.faltaC > 0) && (
                <div className={`cobro__resultado ${resultado.vueltoC > 0 ? 'cobro__resultado--vuelto' : 'cobro__resultado--falta'}`}>
                    <span>{resultado.vueltoC > 0 ? 'Vuelto' : 'Falta'}</span>
                    <strong>{dinero(resultado.vueltoC || resultado.faltaC)}</strong>
                </div>
            )}
        </section>
    );
}
