import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useMemo, useState } from 'react';
import { useProductos } from '../../hooks/useProductos';
import Tarjeta from '../../components/Tarjeta';
import Modal from '../../components/Modal';
import ProductoForm from '../../components/productos/ProductoForm';
import ComboForm from '../../components/productos/ComboForm';
import EliminarProducto from '../../components/productos/EliminarProducto';
import EditarProductoForm from '../../components/productos/EditarProductoForm';
import { ETIQUETA_TIPO, formatoPrecio } from '../../utils/formato';

const SIN_CATEGORIA = 'Sin categoría';

const ACCIONES = [
    { id: 'producto', label: 'Agregar producto', icono: '➕' },
    { id: 'combo', label: 'Crear combo', icono: '🎁' },
    { id: 'alquiler', label: 'Agregar alquiler', icono: '🛎️' },
    { id: 'eliminar', label: 'Eliminar producto', icono: '🗑️', peligro: true },
    { id: 'conteo', label: 'Conteo de stock', icono: '📋', path: "/productos/conteo" },
];

export default function ProductosPage() {
    const { empresaActiva } = useAuth();
    const navigate = useNavigate();
    const { productos, cargando, error, recargar } = useProductos();
    const [busqueda, setBusqueda] = useState('');
    const [categoria, setCategoria] = useState('Todos');

    const [accion, setAccion] = useState(null); // 'producto' | 'servicio' | 'combo' | 'eliminar' | null
    const [editando, setEditando] = useState(null); // producto en edición
    const [ocupado, setOcupado] = useState(false);
    const cerrar = () => { setOcupado(false); setAccion(null); setEditando(null); };
    const alGuardar = () => { cerrar(); recargar(); };

    const categorias = useMemo(() => {
        const set = new Set(productos.map((p) => p.categoria || SIN_CATEGORIA));
        return ['Todos', ...[...set].sort((a, b) => a.localeCompare(b))];
    }, [productos]);

    const activa = categorias.includes(categoria) ? categoria : 'Todos';

    const visibles = useMemo(() => {
        const t = busqueda.trim().toLowerCase();
        return productos.filter(
            (p) =>
                (activa === 'Todos' || (p.categoria || SIN_CATEGORIA) === activa) &&
                (!t || p.nombre.toLowerCase().includes(t))
        );
    }, [productos, activa, busqueda]);

    return (
        <div className="pantalla">
            <header className="pantalla__cabecera">
                <div className="cabecera__izq">
                    <button
                        type="button"
                        className="btn-sec btn-volver"
                        onClick={() => navigate('/dashboard')}
                        aria-label="Volver al dashboard"
                    >
                        ←
                    </button>
                    <div>
                        <h1>Productos</h1>
                        <p>{empresaActiva?.nombre || empresaActiva?.id}</p>
                    </div>
                </div>
            </header>

            <section className="tarjetas tarjetas--compactas">
                {ACCIONES.map((a) => (
                    <Tarjeta
                        key={a.id}
                        icono={a.icono}
                        label={a.label}
                        peligro={a.peligro}
                        onClick={() => (a.path ? navigate(a.path) : setAccion(a.id))}
                    />
                ))}
            </section>

            <section className="productos__lista">
                <div className="cat-boxes">
                    {categorias.map((c) => (
                        <button
                            key={c} type="button"
                            className={`cat-box${c === activa ? ' cat-box--activa' : ''}`}
                            onClick={() => setCategoria(c)}
                        >
                            {c}
                        </button>
                    ))}
                </div>

                <input
                    type="search" className="buscador" placeholder="Buscar producto…"
                    value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
                />


                {cargando && <p className="vacio">Cargando productos…</p>}

                {error && (
                    <p className="error-msg">
                        {error}{' '}
                        <button type="button" className="btn-sec" onClick={recargar}>Reintentar</button>
                    </p>
                )}

                {!cargando && !error && productos.length === 0 && (
                    <p className="vacio">Todavía no cargaste productos.</p>
                )}

                {!cargando && !error && productos.length > 0 && visibles.length === 0 && (
                    <p className="vacio">No hay productos que coincidan con la búsqueda.</p>
                )}

                {!cargando && !error && visibles.length > 0 && (
                    <div className="tabla-contenedor">
                        <table className="tabla">
                            <thead>
                                <tr>
                                    <th>Nombre</th>
                                    <th>Tipo</th>
                                    <th>Categoría</th>
                                    <th className="num">Precio</th>
                                    <th className="num">Stock</th>
                                    <th><span className="sr-only">Acciones</span></th>
                                </tr>
                            </thead>
                            <tbody>
                                {visibles.map((p) => {
                                    const stockBajo = p.stockeable && p.avisarStockMinimo && p.stock <= p.stockMinimo;
                                    return (
                                        <tr key={p._id}>
                                            <td>{p.nombre}</td>
                                            <td>
                                                <span className="badge">
                                                    {ETIQUETA_TIPO[p.tipo] || p.tipo}
                                                    {p.tipo === 'COMBO' && ` (${p.productos?.length ?? 0})`}
                                                </span>
                                            </td>
                                            <td>{p.categoria || '—'}</td>
                                            <td className="num">{formatoPrecio.format(p.precioVenta)}</td>
                                            <td className="num">
                                                {p.stockeable ? p.stock : '—'}{' '}
                                                {stockBajo && <span className="badge badge--alerta">Stock bajo</span>}
                                            </td>
                                            <td className="num">
                                                <button type="button" className="btn-sec btn-chico" onClick={() => setEditando(p)} aria-label={`Editar ${p.nombre}`}>
                                                    Editar
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {accion === 'producto' && (
                <Modal titulo="Agregar producto" onCerrar={cerrar} cerrable={!ocupado}>
                    <ProductoForm tipo="PRODUCTO" categorias={categorias} onGuardado={alGuardar} onCancelar={cerrar} onOcupado={setOcupado} />
                </Modal>
            )}
            {accion === 'alquiler' && (
                <Modal titulo="Agregar alquiler" onCerrar={cerrar} cerrable={!ocupado}>
                    <ProductoForm tipo="ALQUILER" categorias={categorias} onGuardado={alGuardar} onCancelar={cerrar} onOcupado={setOcupado} />
                </Modal>
            )}
            {accion === 'combo' && (
                <Modal titulo="Crear combo" onCerrar={cerrar}>
                    <ComboForm productos={productos} onGuardado={alGuardar} onCancelar={cerrar} />
                </Modal>
            )}
            {editando && (
                <Modal titulo={`Editar ${editando.nombre}`} onCerrar={cerrar} cerrable={!ocupado}>
                    <EditarProductoForm
                        producto={editando}
                        categorias={categorias.filter((c) => c !== 'Todos' && c !== SIN_CATEGORIA)}
                        onGuardado={alGuardar} onCancelar={cerrar} onOcupado={setOcupado}
                    />
                </Modal>
            )}
            {accion === 'eliminar' && (
                <Modal titulo="Eliminar producto" onCerrar={cerrar}>
                    <EliminarProducto productos={productos} onEliminado={alGuardar} onCancelar={cerrar} />
                </Modal>
            )}

        </div>
    );
}