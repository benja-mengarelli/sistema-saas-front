import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { useMemo, useState } from 'react';
import { useProductos } from '../../hooks/useProductos';
import { actualizarProductosEnLote } from '../../api/productosApi';
import Tarjeta from '../../components/Tarjeta';
import Modal from '../../components/Modal';
import ProductoForm from '../../components/productos/ProductoForm';
import ComboForm from '../../components/productos/ComboForm';
import EliminarProducto from '../../components/productos/EliminarProducto';
import { etiquetaTipo, formatoPrecio } from '../../utils/formato';
import { descargarExportProductos } from '../../utils/exportarProductos';
import BotonInicio from '../../components/BotonInicio';

const SIN_CATEGORIA = 'Sin categoría';
const orden = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

const ACCIONES = [
    { id: 'producto', label: 'Agregar producto', icono: '➕' },
    { id: 'combo', label: 'Crear combo', icono: '🎁' },
    { id: 'insumo', label: 'Agregar insumo', icono: '🥬' },
    { id: 'receta', label: 'Producto con receta', icono: '🍔' },
    { id: 'alquiler', label: 'Agregar alquiler', icono: '🛎️' },
    { id: 'eliminar', label: 'Eliminar producto', icono: '🗑️', peligro: true },
    { id: 'conteo', label: 'Conteo de stock', icono: '📋', path: '/productos/conteo' },
];

const CAMPOS = ['nombre', 'categoria', 'precioVenta'];

// Valor "limpio" de un campo, para comparar el borrador con el original
const normalizar = (campo, v) => {
    if (campo === 'precioVenta') return v === '' || v === null || v === undefined ? NaN : Number(v);
    return String(v ?? '').trim();
};

export default function ProductosPage() {
    const { empresaActiva, empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const navigate = useNavigate();
    const { productos, cargando, error, recargar } = useProductos();
    const [busqueda, setBusqueda] = useState('');
    const [categoria, setCategoria] = useState('Todos');

    const [accion, setAccion] = useState(null); // 'producto' | 'alquiler' | 'combo' | 'eliminar' | null
    const [eliminando, setEliminando] = useState(null); // producto a eliminar desde el modo edición
    const [ocupado, setOcupado] = useState(false);
    const cerrar = () => { setOcupado(false); setAccion(null); setEliminando(null); };
    const alGuardar = () => { cerrar(); recargar(); };

    // Modo edición: borradores[id] = { nombre?, categoria?, precioVenta? } (solo lo que se tocó)
    const [editando, setEditando] = useState(false);
    const [borradores, setBorradores] = useState({});
    const [guardando, setGuardando] = useState(false);
    const [errorGuardado, setErrorGuardado] = useState(null);

    const porId = useMemo(() => new Map(productos.map((p) => [p._id, p])), [productos]);

    const categorias = useMemo(() => {
        const set = new Set(productos.map((p) => p.categoria || SIN_CATEGORIA));
        return ['Todos', ...[...set].sort(orden.compare)];
    }, [productos]);
    const categoriasReales = categorias.filter((c) => c !== 'Todos' && c !== SIN_CATEGORIA);

    const activa = categorias.includes(categoria) ? categoria : 'Todos';

    const visibles = useMemo(() => {
        const t = busqueda.trim().toLowerCase();
        return productos
            .filter((p) =>
                (activa === 'Todos' || (p.categoria || SIN_CATEGORIA) === activa) &&
                (!t || p.nombre.toLowerCase().includes(t)))
            .sort((a, b) => orden.compare(a.nombre, b.nombre));
    }, [productos, activa, busqueda]);

    // Cambios reales (distintos del original) e inválidos, a partir de los borradores
    const { cambios, invalidos } = useMemo(() => {
        const lista = [];
        const malos = new Set();
        for (const [id, b] of Object.entries(borradores)) {
            const p = porId.get(id);
            if (!p) continue;
            const fila = { id };
            for (const campo of CAMPOS) {
                if (b[campo] === undefined) continue;
                const nuevo = normalizar(campo, b[campo]);
                if (campo === 'nombre' && !nuevo) malos.add(id);
                if (campo === 'precioVenta' && (!Number.isFinite(nuevo) || nuevo < 0)) malos.add(id);
                if (nuevo !== normalizar(campo, p[campo])) fila[campo] = nuevo;
            }
            if (Object.keys(fila).length > 1) lista.push(fila);
        }
        return { cambios: lista, invalidos: malos };
    }, [borradores, porId]);

    const valor = (p, campo) => borradores[p._id]?.[campo] ?? (campo === 'precioVenta' ? String(p[campo]) : p[campo] ?? '');
    const cambiado = (p, campo) => cambios.some((c) => c.id === p._id && c[campo] !== undefined);

    const cambiarBorrador = (id, campo, v) => {
        setBorradores((bs) => ({ ...bs, [id]: { ...bs[id], [campo]: v } }));
        setErrorGuardado(null);
    };

    const confirmarDescarte = () =>
        cambios.length === 0 || window.confirm(`Hay ${cambios.length} producto(s) con cambios sin guardar. ¿Descartarlos?`);

    const alternarEdicion = () => {
        if (editando && !confirmarDescarte()) return;
        setEditando((e) => !e);
        setBorradores({});
        setErrorGuardado(null);
    };

    const volver = () => {
        if (editando && !confirmarDescarte()) return;
        navigate('/dashboard');
    };

    const guardarCambios = async () => {
        if (guardando || cambios.length === 0 || invalidos.size > 0) return;
        setGuardando(true);
        setErrorGuardado(null);
        try {
            const r = await actualizarProductosEnLote(empresaActivaId, cambios);
            avisar(`${r.actualizados} producto(s) actualizado(s)`);
            setBorradores({});
            await recargar();
        } catch (e) {
            setErrorGuardado(e.message);
        } finally {
            setGuardando(false);
        }
    };

    // Enter baja al mismo campo de la fila siguiente (como en una planilla)
    const alTeclear = (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        const col = e.target.dataset.col;
        const inputs = Array.from(document.querySelectorAll(`.edicion-input[data-col="${col}"]`));
        inputs[inputs.indexOf(e.target) + 1]?.focus();
    };

    return (
        <div className="pantalla">
            <header className="pantalla__cabecera">
                <div className="cabecera__izq">
                    <BotonInicio onClick={volver} />
                    <div>
                        <h1>Productos</h1>
                        <p>{empresaActiva?.nombre || empresaActiva?.id}</p>
                    </div>
                </div>
                <div className="pantalla__acciones">
                    {!editando && (
                        <button
                            type="button" className="btn-sec" disabled={productos.length === 0}
                            onClick={() => avisar(`Descargado: ${descargarExportProductos(productos)} producto(s)`, { tipo: 'info' })}
                            title="Descarga un JSON con el catálogo actual"
                        >
                            ⬇️ Exportar JSON
                        </button>
                    )}
                    <button
                        type="button" className={editando ? 'btn-prim' : 'btn-sec'}
                        onClick={alternarEdicion} aria-pressed={editando}
                    >
                        {editando ? 'Salir de edición' : '✏️ Modo edición'}
                    </button>
                </div>
            </header>

            {!editando && (
                <section className="tarjetas tarjetas--compactas">
                    {ACCIONES.map((a) => (
                        <Tarjeta
                            key={a.id} icono={a.icono} label={a.label} peligro={a.peligro}
                            onClick={() => (a.path ? navigate(a.path) : setAccion(a.id))}
                        />
                    ))}
                </section>
            )}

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

                {editando && (
                    <p className="ayuda">
                        Editá nombre, categoría y precio directo en la tabla. <kbd>Enter</kbd> baja a la fila siguiente.
                        Los cambios se guardan todos juntos.
                    </p>
                )}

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
                    <fieldset className="form__campos" disabled={guardando}>
                        <div className="tabla-contenedor">
                            <table className={`tabla${editando ? ' tabla--edicion' : ''}`}>
                                <thead>
                                    <tr>
                                        <th>Nombre</th>
                                        <th>Tipo</th>
                                        <th>Categoría</th>
                                        <th className="num">Precio</th>
                                        <th className="num">Stock</th>
                                        {editando && <th><span className="sr-only">Eliminar</span></th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {visibles.map((p) => {
                                        const stockBajo = p.stockeable && p.avisarStockMinimo && p.stock <= p.stockMinimo;
                                        const malo = invalidos.has(p._id);
                                        return (
                                            <tr key={p._id} className={malo ? 'fila--invalida' : undefined}>
                                                <td>
                                                    {editando ? (
                                                        <input
                                                            className={`edicion-input${cambiado(p, 'nombre') ? ' edicion-input--cambiado' : ''}`}
                                                            data-col="nombre" value={valor(p, 'nombre')}
                                                            onChange={(e) => cambiarBorrador(p._id, 'nombre', e.target.value)}
                                                            onKeyDown={alTeclear} aria-label={`Nombre de ${p.nombre}`}
                                                            aria-invalid={malo && !normalizar('nombre', valor(p, 'nombre'))}
                                                        />
                                                    ) : p.nombre}
                                                </td>
                                                <td>
                                                    <span className="badge">
                                                        {etiquetaTipo(p)}
                                                        {(p.tipo === 'COMBO' || p.tipoBase === 'ELABORADO') && ` (${p.productos?.length ?? 0})`}
                                                    </span>
                                                </td>
                                                <td>
                                                    {editando ? (
                                                        <input
                                                            className={`edicion-input${cambiado(p, 'categoria') ? ' edicion-input--cambiado' : ''}`}
                                                            data-col="categoria" list="pp-categorias" value={valor(p, 'categoria')}
                                                            onChange={(e) => cambiarBorrador(p._id, 'categoria', e.target.value)}
                                                            onKeyDown={alTeclear} aria-label={`Categoría de ${p.nombre}`}
                                                            placeholder={SIN_CATEGORIA}
                                                        />
                                                    ) : (p.categoria || '—')}
                                                </td>
                                                <td className="num">
                                                    {editando ? (
                                                        <input
                                                            className={`edicion-input edicion-input--num${cambiado(p, 'precioVenta') ? ' edicion-input--cambiado' : ''}`}
                                                            data-col="precioVenta" type="number" min="0" step="any" inputMode="decimal"
                                                            value={valor(p, 'precioVenta')}
                                                            onChange={(e) => cambiarBorrador(p._id, 'precioVenta', e.target.value)}
                                                            onKeyDown={alTeclear} aria-label={`Precio de ${p.nombre}`}
                                                        />
                                                    ) : formatoPrecio.format(p.precioVenta)}
                                                </td>
                                                <td className="num">
                                                    {p.stockeable ? p.stock : '—'}{' '}
                                                    {stockBajo && <span className="badge badge--alerta">Stock bajo</span>}
                                                </td>
                                                {editando && (
                                                    <td className="num">
                                                        <button
                                                            type="button" className="btn-sec btn-chico" onClick={() => setEliminando(p)}
                                                            aria-label={`Eliminar ${p.nombre}`} title="Eliminar"
                                                        >
                                                            🗑
                                                        </button>
                                                    </td>
                                                )}
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                            <datalist id="pp-categorias">
                                {categoriasReales.map((c) => <option key={c} value={c} />)}
                            </datalist>
                        </div>

                        {editando && (
                            <>
                                {errorGuardado && <p className="error-msg">{errorGuardado}</p>}
                                <div className="barra-guardado">
                                    <span>
                                        {cambios.length === 0 ? 'Sin cambios' : `${cambios.length} producto(s) con cambios`}
                                        {invalidos.size > 0 && ' · revisá los campos en rojo'}
                                    </span>
                                    <div className="form__acciones">
                                        <button type="button" className="btn-sec" onClick={() => setBorradores({})} disabled={Object.keys(borradores).length === 0}>
                                            Descartar
                                        </button>
                                        <button type="button" className="btn-prim" onClick={guardarCambios} disabled={cambios.length === 0 || invalidos.size > 0}>
                                            {guardando
                                                ? <><span className="spinner" aria-hidden="true" />Guardando…</>
                                                : `Guardar cambios (${cambios.length})`}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </fieldset>
                )}
            </section>

            {accion === 'producto' && (
                <Modal titulo="Agregar producto" onCerrar={cerrar} cerrable={!ocupado}>
                    <ProductoForm tipo="PRODUCTO" categorias={categoriasReales} onGuardado={alGuardar} onCancelar={cerrar} onOcupado={setOcupado} />
                </Modal>
            )}
            {accion === 'alquiler' && (
                <Modal titulo="Agregar alquiler" onCerrar={cerrar} cerrable={!ocupado}>
                    <ProductoForm tipo="ALQUILER" categorias={categoriasReales} onGuardado={alGuardar} onCancelar={cerrar} onOcupado={setOcupado} />
                </Modal>
            )}
            {accion === 'combo' && (
                <Modal titulo="Crear combo" onCerrar={cerrar}>
                    <ComboForm productos={productos} categorias={categoriasReales} onGuardado={alGuardar} onCancelar={cerrar} />
                </Modal>
            )}
            {accion === 'insumo' && (
                <Modal titulo="Agregar insumo" onCerrar={cerrar} cerrable={!ocupado}>
                    <ProductoForm tipo="INSUMO" categorias={categoriasReales} onGuardado={alGuardar} onCancelar={cerrar} onOcupado={setOcupado} />
                </Modal>
            )}
            {accion === 'receta' && (
                <Modal titulo="Producto con receta" onCerrar={cerrar}>
                    <ComboForm receta productos={productos} categorias={categoriasReales} onGuardado={alGuardar} onCancelar={cerrar} />
                </Modal>
            )}
            {(accion === 'eliminar' || eliminando) && (
                <Modal titulo="Eliminar producto" onCerrar={cerrar}>
                    <EliminarProducto
                        productos={productos} producto={eliminando}
                        onEliminado={alGuardar} onCancelar={cerrar}
                    />
                </Modal>
            )}
        </div>
    );
}
