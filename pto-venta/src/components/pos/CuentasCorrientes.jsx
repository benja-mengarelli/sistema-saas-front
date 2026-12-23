import { useState } from 'react';
import { formatoFechaHora, formatoPrecio } from '../../utils/formato';
import CuentaDetalle from './CuentaDetalle';

const POR_PAGINA = 30;
const hora = (f) => new Date(f).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });

/*
 * Cuentas y mesas en la misma ventana: primero las cuentas corrientes (creadas
 * desde Venta), después las mesas en orden, con otro color. Tocar cualquiera
 * abre su pantalla, parecida al punto de venta.
 */
export default function CuentasCorrientes({
    cuentas, mesas, cargando, error, onRecargar, hayCaja, onCajaCambio, productos, porId, disponible,
}) {
    const [seleccion, setSeleccion] = useState(null); // { cuentaId, mesa }
    const [pagina, setPagina] = useState(0);

    if (seleccion) {
        return (
            <CuentaDetalle
                key={seleccion.cuentaId ?? `mesa-${seleccion.mesa}`}
                cuentaId={seleccion.cuentaId} mesa={seleccion.mesa}
                productos={productos} porId={porId} disponible={disponible} hayCaja={hayCaja}
                onVolver={() => { setSeleccion(null); onRecargar(); }}
                onCambio={onRecargar} onCajaCambio={onCajaCambio}
            />
        );
    }

    if (cargando) return <p>Cargando cuentas…</p>;
    if (error) {
        return <p className="error-msg">{error} <button type="button" className="btn-sec" onClick={onRecargar}>Reintentar</button></p>;
    }

    const comunes = cuentas.filter((c) => !c.mesa);
    const porMesa = new Map(cuentas.filter((c) => c.mesa).map((c) => [c.mesa, c]));
    const paginas = Math.max(Math.ceil(mesas / POR_PAGINA), 1);
    const actual = Math.min(pagina, paginas - 1);
    const numeros = Array.from({ length: Math.min(POR_PAGINA, mesas - actual * POR_PAGINA) }, (_, i) => actual * POR_PAGINA + i + 1);
    const ocupadas = porMesa.size;

    return (
        <div className="cuentas-y-mesas">
            <section>
                <h2 className="seccion-titulo">Cuentas corrientes</h2>
                {comunes.length === 0 ? (
                    <p className="ayuda">No hay cuentas abiertas. Desde Venta, “Agregar a CC” crea una.</p>
                ) : (
                    <ul className="cc-lista">
                        {comunes.map((c) => (
                            <li key={c._id}>
                                <button type="button" className={`cc-card cc-card--cuenta${c.estado === 'PARCIAL' ? ' cc-card--parcial' : ''}`}
                                    onClick={() => setSeleccion({ cuentaId: c._id })}>
                                    <span className="cc-card__cab">
                                        <strong className="cc-card__cliente">{c.cliente}</strong>
                                        <span className={`estado estado--${c.estado === 'PARCIAL' ? 'parcial' : 'abierta'}`}>
                                            {c.estado === 'PARCIAL' ? 'Con pagos' : 'Sin pagos'}
                                        </span>
                                    </span>
                                    {c.abiertaEn && (
                                        <span className="ayuda">Abierta {formatoFechaHora(c.abiertaEn)}{c.abiertaPor && ` · ${c.abiertaPor}`}</span>
                                    )}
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
                )}
            </section>

            {mesas > 0 && (
                <section>
                    <div className="mesas__cab">
                        <h2 className="seccion-titulo">Mesas <span className="ayuda">{ocupadas} ocupada{ocupadas === 1 ? '' : 's'} de {mesas}</span></h2>
                        {paginas > 1 && (
                            <div className="mesas__paginas">
                                <button type="button" className="btn-sec btn-chico" disabled={actual === 0} onClick={() => setPagina(actual - 1)}>‹</button>
                                <span>{actual * POR_PAGINA + 1}–{Math.min((actual + 1) * POR_PAGINA, mesas)}</span>
                                <button type="button" className="btn-sec btn-chico" disabled={actual >= paginas - 1} onClick={() => setPagina(actual + 1)}>›</button>
                            </div>
                        )}
                    </div>
                    <ul className="mesas">
                        {numeros.map((m) => {
                            const c = porMesa.get(m);
                            return (
                                <li key={m}>
                                    <button
                                        type="button"
                                        className={`mesa${c ? ' mesa--ocupada' : ''}${c?.estado === 'PARCIAL' ? ' mesa--parcial' : ''}`}
                                        onClick={() => setSeleccion({ cuentaId: c?._id ?? null, mesa: m })}
                                        aria-label={c ? `Mesa ${m}, debe ${formatoPrecio.format(c.saldo)}` : `Mesa ${m}, libre`}
                                    >
                                        <span className="mesa__num">{m}</span>
                                        {c ? (
                                            <>
                                                <span className="mesa__total">{formatoPrecio.format(c.saldo)}</span>
                                                <span className="mesa__info">{c.abiertaPor ?? '—'} · {hora(c.abiertaEn)}</span>
                                            </>
                                        ) : (
                                            <span className="mesa__info">Libre</span>
                                        )}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </section>
            )}
        </div>
    );
}
