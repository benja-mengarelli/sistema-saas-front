import { useMemo, useState } from 'react';
import { formatoPrecio } from '../../utils/formato';
import { conPunteroFino } from '../../utils/dispositivo';
import { iconoProducto } from '../../utils/iconoProducto';

const SIN_CATEGORIA = 'Sin categoría';
const orden = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

// "3*coca" → { cantidad: 3, termino: 'coca' }; "coca" → { cantidad: 1, termino: 'coca' }
const leerBusqueda = (texto) => {
    const m = texto.match(/^\s*(\d+)\s*\*\s*(.*)$/);
    if (!m) return { cantidad: 1, termino: texto.trim().toLowerCase() };
    return { cantidad: Math.max(Number(m[1]), 1), termino: m[2].trim().toLowerCase() };
};

/*
 * Teclado (pensado para PC):
 *   escribir filtra · Enter agrega el primero (resaltado) · "3*coca" agrega 3
 *   Enter con el buscador vacío → cobrar · + / − con el buscador vacío → último producto
 *   Esc limpia la búsqueda
 */
export default function GrillaProductos({
    productos, disponible, enCarrito, onAgregar, buscadorRef,
    onEnterVacio, onSumarUltimo, onRestarUltimo,
}) {
    const [categoria, setCategoria] = useState('Todos');
    const [busqueda, setBusqueda] = useState('');

    const categorias = useMemo(() => {
        const set = new Set(productos.map((p) => p.categoria || SIN_CATEGORIA));
        return ['Todos', ...[...set].sort(orden.compare)];
    }, [productos]);

    const activa = categorias.includes(categoria) ? categoria : 'Todos';
    const { cantidad, termino } = leerBusqueda(busqueda);

    const visibles = useMemo(() => productos
        .filter((p) =>
            p.tipo !== 'INSUMO' && // los insumos no se venden sueltos
            (activa === 'Todos' || (p.categoria || SIN_CATEGORIA) === activa) &&
            (!termino || p.nombre.toLowerCase().includes(termino)))
        .sort((a, b) => orden.compare(a.nombre, b.nombre)),
    [productos, activa, termino]);

    const restante = (p) => disponible(p) - (enCarrito.get(p._id) || 0);
    // Lo que agrega Enter: el primero de la lista que todavía tenga stock
    const primero = termino ? visibles.find((p) => restante(p) > 0) : null;

    const alTeclear = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (!busqueda.trim()) return onEnterVacio?.();
            if (primero) {
                onAgregar(primero, cantidad);
                setBusqueda('');
            }
        } else if (e.key === 'Escape' && busqueda) {
            e.preventDefault();
            setBusqueda('');
        } else if ((e.key === '+' || e.key === '-') && !busqueda) {
            e.preventDefault();
            (e.key === '+' ? onSumarUltimo : onRestarUltimo)?.();
        }
    };

    return (
        <>
            <div className="pv-filtros">
                <select
                    className="pv-categoria" value={activa} onChange={(e) => setCategoria(e.target.value)}
                    aria-label="Categoría"
                >
                    {categorias.map((c) => <option key={c} value={c}>{c === 'Todos' ? 'Todas las categorías' : c}</option>)}
                </select>
                <div className="pv-buscador">
                    <input
                        ref={buscadorRef}
                        type="search" className="buscador" placeholder="Buscar producto…"
                        value={busqueda} onChange={(e) => setBusqueda(e.target.value)} onKeyDown={alTeclear}
                        autoFocus={conPunteroFino()} aria-label="Buscar producto"
                    />
                    {conPunteroFino() && (
                        <span className="pv-buscador__atajos" aria-hidden="true">
                            {busqueda ? <><kbd>Enter</kbd> agrega <kbd>Esc</kbd> borra</> : <><kbd>3*coca</kbd> <kbd>+</kbd><kbd>−</kbd></>}
                        </span>
                    )}
                </div>
            </div>

            {visibles.length === 0 ? (
                <p className="vacio">No hay productos para mostrar.</p>
            ) : (
                <div className="productos-grid">
                    {visibles.map((p) => {
                        const disp = disponible(p);
                        const icono = iconoProducto(p);
                        return (
                            <button
                                key={p._id} type="button"
                                className={`producto-tile producto-tile--${(p.tipo || 'REVENTA').toLowerCase()}${p === primero ? ' producto-tile--primero' : ''}`}
                                disabled={restante(p) <= 0} onClick={() => onAgregar(p, 1)}
                            >
                                {icono && <img className="producto-tile__icono" src={icono} alt="" width="32" height="32" loading="lazy" />}
                                <span className="producto-tile__nombre">{p.nombre}</span>
                                {p === primero && <kbd className="producto-tile__enter">Enter</kbd>}
                                <span className="producto-tile__precio">{formatoPrecio.format(p.precioVenta)}</span>
                                <span className="producto-tile__pie">
                                    {p.tipo === 'COMBO' && <span className="badge">Combo</span>}
                                    {p.tipo === 'SERVICIO' && <span className="badge">Servicio</span>}
                                    {Number.isFinite(disp) && (
                                        <span className={`badge${disp <= 0 ? ' badge--alerta' : ''}`}>
                                            {disp <= 0 ? 'Sin stock' : `Stock: ${disp}`}
                                        </span>
                                    )}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </>
    );
}
