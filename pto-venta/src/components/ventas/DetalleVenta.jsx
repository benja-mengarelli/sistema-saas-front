import { formatoPrecio } from '../../utils/formato';
import { TIPOS } from '../../utils/pagos';

const $ = (n) => formatoPrecio.format(n || 0);
const etiquetaPago = (id) => TIPOS.find((t) => t.id === id)?.label ?? id;

// Líneas de una venta mostrando a qué producto/alquiler se imputó el redondeo.
// `ajuste` y `neto` vienen calculados del back (mismo reparto que se cargó en la caja).
export function LineasVenta({ productos }) {
    return (
        <ul className="venta-lineas">
            {productos.map((p, i) => (
                <li key={i} className="venta-linea">
                    <span>{p.cantidad} × {p.nombre}</span>
                    {p.ajuste ? (
                        <span className="venta-linea__montos">
                            <s className="dif--cero">{$(p.subtotal)}</s>
                            <span className={p.ajuste < 0 ? 'dif--menos' : 'dif--mas'}>
                                {p.ajuste < 0 ? 'desc.' : 'rec.'} {$(Math.abs(p.ajuste))}
                            </span>
                            <strong>{$(p.neto)}</strong>
                        </span>
                    ) : (
                        <strong>{$(p.subtotal)}</strong>
                    )}
                </li>
            ))}
        </ul>
    );
}

export function PagosVenta({ venta }) {
    return (
        <ul className="venta-pagos">
            {venta.pagos.map((p, i) => (
                <li key={i}>{etiquetaPago(p.tipoPago)}: {$(p.monto)}</li>
            ))}
            {venta.vuelto > 0 && <li>Vuelto: {$(venta.vuelto)}</li>}
        </ul>
    );
}
