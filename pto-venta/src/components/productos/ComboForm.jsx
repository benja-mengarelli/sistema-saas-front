import { useMemo, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { crearProducto } from '../../api/productosApi';
import { ETIQUETA_UNIDAD, etiquetaTipo, formatoPrecio } from '../../utils/formato';

// receta = true: producto elaborado (ej. hamburguesa) que se arma con insumos.
// Al venderlo descuenta el stock de cada insumo según la cantidad de la receta.
export default function ComboForm({ productos, categorias = [], receta = false, onGuardado, onCancelar }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [nombre, setNombre] = useState('');
    const [categoria, setCategoria] = useState('');
    const [precioVenta, setPrecioVenta] = useState('');
    const [precioAlquiler, setPrecioAlquiler] = useState(''); // parte del precio que es del alquiler
    const [lineas, setLineas] = useState([]); // [{ id, cantidad }]
    const [busqueda, setBusqueda] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    // Un combo mezcla productos, servicios y alquileres (no otros combos ni insumos).
    // Una receta usa insumos y productos de reventa (ej. el pan o una gaseosa).
    const disponibles = useMemo(() => productos.filter((p) => (receta
        ? p.tipo === 'INSUMO' || p.tipoBase === 'REVENTA'
        : p.tipo !== 'COMBO' && p.tipo !== 'INSUMO')), [productos, receta]);
    const porId = useMemo(() => Object.fromEntries(disponibles.map((p) => [p._id, p])), [disponibles]);

    const candidatos = useMemo(() => {
        const t = busqueda.trim().toLowerCase();
        return disponibles.filter(
            (p) => !lineas.some((l) => l.id === p._id) && p.nombre.toLowerCase().includes(t)
        );
    }, [disponibles, lineas, busqueda]);

    const sumar = (campo) =>
        lineas.reduce((s, l) => s + (porId[l.id]?.[campo] || 0) * (Number(l.cantidad) || 0), 0);
    const sugeridoVenta = sumar('precioVenta');
    const costo = sumar('precioCompra');
    // Si lleva un alquiler, el combo es mixto: se pide qué parte del precio es del alquiler
    const tieneAlquiler = !receta && lineas.some((l) => porId[l.id]?.tipo === 'ALQUILER');

    const agregar = (p) => setLineas((ls) => [...ls, { id: p._id, cantidad: '1' }]);
    const quitar = (id) => setLineas((ls) => ls.filter((l) => l.id !== id));
    const cambiarCantidad = (id, cantidad) =>
        setLineas((ls) => ls.map((l) => (l.id === id ? { ...l, cantidad } : l)));

    const enviar = async (e) => {
        e.preventDefault();
        setError(null);

        if (!nombre.trim()) return setError('El nombre es obligatorio');
        if (lineas.length === 0) return setError(receta ? 'Agregá al menos un insumo' : 'Agregá al menos un producto o servicio');
        if (lineas.some((l) => !(Number(l.cantidad) > 0))) return setError('Cada cantidad debe ser mayor a 0');
        if (precioVenta === '' || Number(precioVenta) < 0) return setError('Ingresá un precio de venta válido');
        if (Number(precioAlquiler || 0) < 0 || Number(precioAlquiler || 0) > Number(precioVenta)) {
            return setError('La parte de alquiler tiene que estar entre 0 y el precio del combo');
        }

        setGuardando(true);
        try {
            await crearProducto(empresaActivaId, {
                tipo: receta ? 'ELABORADO' : 'COMBO',
                nombre: nombre.trim(),
                categoria: categoria.trim() || undefined,
                precioVenta: Number(precioVenta),
                precioCompra: costo,
                precioAlquiler: Number(precioAlquiler || 0),
                productos: lineas.map((l) => ({ producto: l.id, cantidad: Number(l.cantidad) })),
            });
            avisar(`${receta ? 'Producto con receta' : 'Combo'} creado: ${nombre.trim()}`);
            onGuardado();
        } catch (err) {
            setError(err.message);
            setGuardando(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <div className="campo">
                <label htmlFor="cf-nombre">{receta ? 'Nombre del producto' : 'Nombre del combo'}</label>
                <input id="cf-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
            </div>

            <div className="campo">
                <label htmlFor="cf-categoria">Categoría (opcional)</label>
                <input id="cf-categoria" type="text" list="cf-categorias" value={categoria} onChange={(e) => setCategoria(e.target.value)} />
                <datalist id="cf-categorias">
                    {categorias.map((c) => <option key={c} value={c} />)}
                </datalist>
            </div>

            <div className="campo">
                <label htmlFor="cf-buscar">{receta ? 'Agregar insumos' : 'Agregar productos o servicios'}</label>
                <input id="cf-buscar" type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar…" />
            </div>

            <ul className="lista-seleccion">
                {candidatos.length === 0 && (
                    <li className="ayuda">{receta && disponibles.length === 0 ? 'Primero cargá insumos con “Agregar insumo”.' : 'No hay más para agregar.'}</li>
                )}
                {candidatos.map((p) => (
                    <li key={p._id}>
                        <button type="button" className="item-seleccion" onClick={() => agregar(p)}>
                            <span>
                                {p.nombre} <span className="badge">{etiquetaTipo(p)}</span>
                            </span>
                            <span>{receta ? (p.stockeable ? `Stock ${p.stock} ${ETIQUETA_UNIDAD[p.unidad] || ''}` : '') : formatoPrecio.format(p.precioVenta)}</span>
                        </button>
                    </li>
                ))}
            </ul>

            {lineas.length > 0 && (
                <div className="form">
                    {lineas.map((l) => {
                        const p = porId[l.id];
                        return (
                            <div className="combo-linea" key={l.id}>
                                <span>
                                    {p.nombre} <span className="badge">{etiquetaTipo(p)}</span>
                                </span>
                                <input
                                    type="number" min="0" step="any" value={l.cantidad}
                                    onChange={(e) => cambiarCantidad(l.id, e.target.value)}
                                    aria-label={`Cantidad de ${p.nombre}`}
                                />
                                {receta && <span className="ayuda">{ETIQUETA_UNIDAD[p.unidad] || 'u.'}</span>}
                                <button type="button" className="btn-sec" onClick={() => quitar(l.id)} aria-label={`Quitar ${p.nombre}`}>✕</button>
                            </div>
                        );
                    })}
                </div>
            )}

            <div className="campo">
                <label htmlFor="cf-precio">Precio de venta</label>
                <input id="cf-precio" type="number" min="0" step="any" value={precioVenta} onChange={(e) => setPrecioVenta(e.target.value)} />
            </div>

            {(tieneAlquiler || Number(precioAlquiler) > 0) && (
                <div className="campo">
                    <label htmlFor="cf-alquiler">De ese precio, ¿cuánto es del alquiler?</label>
                    <input id="cf-alquiler" type="number" min="0" step="any" value={precioAlquiler}
                        onChange={(e) => setPrecioAlquiler(e.target.value)} placeholder="0" />
                    <p className="ayuda">
                        Al cobrar, esa parte va a alquileres y el resto
                        ({formatoPrecio.format(Math.max(Number(precioVenta || 0) - Number(precioAlquiler || 0), 0))}) a productos.
                    </p>
                </div>
            )}

            {lineas.length > 0 && (
                <div className="resumen">
                    {!receta && <p>Suma de precios sueltos: <strong>{formatoPrecio.format(sugeridoVenta)}</strong></p>}
                    <p>{receta ? 'Costo de la receta' : 'Costo del combo'}: <strong>{formatoPrecio.format(costo)}</strong></p>
                    {!receta && (
                        <button type="button" className="btn-sec" onClick={() => setPrecioVenta(String(sugeridoVenta))}>
                            Usar la suma como precio
                        </button>
                    )}
                </div>
            )}

            {error && <p className="error-msg">{error}</p>}

            <div className="form__acciones">
                <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                <button type="submit" className="btn-prim" disabled={guardando}>
                    {guardando ? 'Guardando…' : receta ? 'Crear producto' : 'Crear combo'}
                </button>
            </div>
        </form>
    );
}