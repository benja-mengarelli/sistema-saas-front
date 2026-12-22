import { formatoPrecio } from '../../utils/formato';

export default function CarritoPanel({
    lineas, total, cantidadTotal, hayCaja, disponible, abierto,
    onSumar, onRestar, onQuitar, onVaciar, onCobrar, onAlternarPanel, onAgregarCC, onVerVentas, teclado
}) {
    return (
        <div className="carrito">
            {/* Celular: barra fija abajo con cantidad y total; al tocarla sube/baja el carrito */}
            <button
                type="button" className="carrito__barra" onClick={onAlternarPanel}
                aria-expanded={abierto} aria-controls="carrito-contenido"
            >
                <span className="carrito__barra-titulo">
                    🛒 Carrito
                    {cantidadTotal > 0 && <span className="carrito__badge">{cantidadTotal}</span>}
                </span>
                <span className="carrito__barra-total">
                    {formatoPrecio.format(total)}
                    <span className="carrito__chevron" aria-hidden="true">▲</span>
                </span>
            </button>

            {/* Escritorio: cabecera fija del panel lateral */}
            <header className="carrito__cabecera">
                <h2>Carrito</h2>
            </header>

            <div id="carrito-contenido" className="carrito__contenido">
                {lineas.length === 0 ? (
                    <p className="vacio">El carrito está vacío.</p>
                ) : (
                    <ul className="carrito__lista">
                        {lineas.map((l) => (
                            <li key={l.producto} className="carrito__item">
                                <div className="carrito__nombre">
                                    {l.p.nombre}
                                    <span className="ayuda">{formatoPrecio.format(l.p.precioVenta)} c/u</span>
                                </div>
                                <div className="carrito__subtotal">{formatoPrecio.format(l.subtotal)}</div>
                                <div className="carrito__cantidad">
                                    <button type="button" className="btn-sec" onClick={() => onRestar(l.producto)} aria-label={`Restar ${l.p.nombre}`}>−</button>
                                    <span>{l.cantidad}</span>
                                    <button
                                        type="button" className="btn-sec" onClick={() => onSumar(l.p)}
                                        disabled={l.cantidad >= disponible(l.p)} aria-label={`Sumar ${l.p.nombre}`}
                                    >
                                        +
                                    </button>
                                    <button type="button" className="btn-sec" onClick={() => onQuitar(l.producto)} aria-label={`Quitar ${l.p.nombre}`}>🗑</button>
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                <div className="resumen-fila resumen-fila--total">
                    <span>Total</span>
                    <span>{formatoPrecio.format(total)}</span>
                </div>

                {!hayCaja && <p className="ayuda">Abrí la caja para poder cobrar.</p>}

                <div className="carrito__botones">
                    <button type="button" className="btn-prim btn-exito btn-grande" onClick={onCobrar} disabled={!hayCaja || lineas.length === 0}>
                        Cobrar {teclado && <kbd>F12</kbd>}
                    </button>
                    <button
                        type="button" className="btn-sec btn-cc"
                        disabled={!hayCaja || lineas.length === 0}
                        onClick={onAgregarCC}
                    >
                        Agregar a CC {teclado && <kbd>F8</kbd>}
                    </button>
                    <button type="button" className="btn-sec btn-suave-peligro" onClick={onVaciar} disabled={lineas.length === 0}>Vaciar carrito</button>
                    <button type="button" className="btn-sec carrito__ventas" onClick={onVerVentas} disabled={!hayCaja}>
                        Ver ventas de la caja
                    </button>
                </div>
            </div>
        </div>
    );
}