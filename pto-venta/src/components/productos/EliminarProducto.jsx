import { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { eliminarProducto } from '../../api/productosApi';
import { ETIQUETA_TIPO, formatoPrecio } from '../../utils/formato';

const orden = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

// Con "producto" va directo a la confirmación (viene del 🗑 del modo edición);
// sin él, primero se elige de la lista.
export default function EliminarProducto({ productos, producto = null, onEliminado, onCancelar }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [busqueda, setBusqueda] = useState('');
    const [elegido, setElegido] = useState(producto);
    const [error, setError] = useState(null);
    const [eliminando, setEliminando] = useState(false);

    const filtrados = useMemo(() => {
        const t = busqueda.trim().toLowerCase();
        return productos
            .filter((p) => p.nombre.toLowerCase().includes(t))
            .sort((a, b) => orden.compare(a.nombre, b.nombre));
    }, [productos, busqueda]);

    const confirmar = async () => {
        setEliminando(true);
        setError(null);
        try {
            await eliminarProducto(empresaActivaId, elegido._id);
            avisar(`Eliminado: ${elegido.nombre}`, { tipo: 'info' });
            onEliminado();
        } catch (e) {
            setError(e.message); // ej. 409 si forma parte de un combo
            setEliminando(false);
        }
    };

    if (elegido) {
        return (
            <div className="form">
                <div className="confirmar-eliminar">
                    <strong>{elegido.nombre}</strong>
                    <span className="ayuda">
                        {ETIQUETA_TIPO[elegido.tipo] || elegido.tipo}
                        {elegido.categoria && ` · ${elegido.categoria}`} · {formatoPrecio.format(elegido.precioVenta)}
                    </span>
                </div>
                <p className="ayuda">
                    Deja de aparecer en el listado y en el punto de venta. El historial de ventas y movimientos se conserva.
                </p>
                {error && <p className="error-msg">{error}</p>}
                <div className="form__acciones">
                    <button
                        type="button" className="btn-sec"
                        onClick={producto ? onCancelar : () => { setElegido(null); setError(null); }}
                    >
                        {producto ? 'Cancelar' : 'Volver'}
                    </button>
                    <button type="button" className="btn-peligro" onClick={confirmar} disabled={eliminando} autoFocus>
                        {eliminando ? 'Eliminando…' : 'Eliminar'}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="form">
            <input
                type="search" className="buscador" value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar el producto a eliminar…" aria-label="Buscar producto" autoFocus
            />
            <ul className="lista-seleccion lista-seleccion--alta">
                {filtrados.length === 0 && <li className="ayuda">No hay productos.</li>}
                {filtrados.map((p) => (
                    <li key={p._id}>
                        <button type="button" className="item-seleccion" onClick={() => setElegido(p)}>
                            <span className="item-seleccion__texto">
                                <span>{p.nombre}</span>
                                <span className="ayuda">{p.categoria || 'Sin categoría'} · {formatoPrecio.format(p.precioVenta)}</span>
                            </span>
                            <span className="badge">{ETIQUETA_TIPO[p.tipo] || p.tipo}</span>
                        </button>
                    </li>
                ))}
            </ul>
            <div className="form__acciones">
                <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
            </div>
        </div>
    );
}
