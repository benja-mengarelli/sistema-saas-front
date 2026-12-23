import { supabase } from '../config/supabase';
import { consultar, conTurno, n, tipoUI, tipoDB } from './base';

// Select con "embeds": PostgREST sigue las claves foráneas y trae, en la misma
// consulta, la categoría (y su madre) y los componentes de cada combo.
// componentes tiene DOS claves foráneas a productos (producto_id y componente_id):
// el "!componentes_producto_id_fkey" le dice cuál seguir. Con categorías pasa algo
// parecido (una categoría apunta a otra): "padre:padre_id" sigue esa columna hacia la madre.
const COLUMNAS = `
    id, nombre, tipo, unidad, precio_venta, precio_compra, precio_alquiler, controla_stock, stock, stock_minimo, categoria_id,
    categoria:categoria_id ( id, nombre, padre:padre_id ( id, nombre ) ),
    componentes!componentes_producto_id_fkey ( componente_id, cantidad )
`;

// Fila de Postgres → la forma que ya usan las pantallas
export const aProducto = (p) => ({
    _id: p.id,
    id: p.id,
    nombre: p.nombre,
    tipo: tipoUI(p.tipo),
    tipoBase: p.tipo,
    unidad: p.unidad,
    categoria: p.categoria ? (p.categoria.padre ? `${p.categoria.padre.nombre} › ${p.categoria.nombre}` : p.categoria.nombre) : '',
    categoriaId: p.categoria_id,
    precioVenta: n(p.precio_venta),
    precioCompra: n(p.precio_compra),
    precioAlquiler: n(p.precio_alquiler),
    stockeable: p.controla_stock,
    stock: n(p.stock),
    avisarStockMinimo: p.stock_minimo != null,
    stockMinimo: n(p.stock_minimo),
    productos: (p.componentes || []).map((c) => ({ producto: c.componente_id, cantidad: n(c.cantidad) })),
});

export async function listarProductos(empresaId) {
    const filas = await consultar(
        supabase.from('productos').select(COLUMNAS)
            .eq('empresa_id', empresaId).eq('activo', true)
            .order('nombre')
    );
    return filas.map(aProducto);
}

// --- Categorías ------------------------------------------------------------
// Las pantallas todavía cargan la categoría como texto libre. Hasta que llegue el
// editor del árbol, el texto se busca entre las categorías de primer nivel y, si
// no existe, se crea.
async function idCategoria(empresaId, nombre, cache) {
    const limpio = (nombre || '').trim();
    if (!limpio) return null;
    const clave = limpio.toLowerCase();
    if (cache.has(clave)) return cache.get(clave);

    const existentes = await consultar(
        supabase.from('categorias').select('id, nombre')
            .eq('empresa_id', empresaId).is('padre_id', null).ilike('nombre', limpio)
    );
    const id = existentes[0]?.id
        ?? await conTurno('guardar_categoria', { p_categoria: null, p_nombre: limpio, p_padre: null, p_orden: 0 });
    cache.set(clave, id);
    return id;
}

// --- Escrituras ------------------------------------------------------------
export async function crearProducto(empresaId, data) {
    const categoria_id = await idCategoria(empresaId, data.categoria, new Map());
    const stockeable = Boolean(data.stockeable);
    return conTurno('crear_producto', {
        p_datos: {
            nombre: data.nombre,
            tipo: tipoDB(data.tipo),
            unidad: data.unidad || 'UNIDAD',
            categoria_id,
            precio_venta: n(data.precioVenta),
            precio_compra: n(data.precioCompra),
            precio_alquiler: n(data.precioAlquiler),
            controla_stock: stockeable,
            stock: stockeable ? n(data.stock) : 0,
            stock_minimo: stockeable && data.avisarStockMinimo ? n(data.stockMinimo) : null,
            componentes: (data.productos || []).map((c) => ({ componente_id: c.producto, cantidad: n(c.cantidad) })),
        },
    });
}

export const eliminarProducto = (_empresaId, pid) => conTurno('eliminar_producto', { p_producto: pid });

// Modo edición: cambios = [{ id, nombre?, precioVenta?, categoria? }]
// Solo se mandan las claves que cambiaron: la función SQL deja igual lo que no viene.
export async function actualizarProductosEnLote(empresaId, cambios) {
    const cache = new Map();
    const p_cambios = [];
    for (const c of cambios) {
        const fila = { id: c.id };
        if ('nombre' in c) fila.nombre = c.nombre;
        if ('precioVenta' in c) fila.precio_venta = c.precioVenta;
        if ('categoria' in c) fila.categoria_id = await idCategoria(empresaId, c.categoria, cache);
        p_cambios.push(fila);
    }
    const r = await conTurno('actualizar_productos', { p_cambios });
    return { actualizados: r?.actualizados ?? p_cambios.length };
}
