const orden = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

// Arma una foto de cómo están formados los productos hoy: categorías, tipos y composición de los combos.
// Sirve para diseñar la migración al árbol de categorías sin tener que entrar a la cuenta.
// No incluye datos de la empresa ni de usuarios: solo el catálogo.
export function armarExportProductos(productos) {
    const porId = new Map(productos.map((p) => [p._id, p]));
    const ordenados = [...productos].sort((a, b) => orden.compare(a.nombre, b.nombre));

    const contar = (clave) => ordenados.reduce((acc, p) => {
        const k = clave(p);
        acc[k] = (acc[k] || 0) + 1;
        return acc;
    }, {});

    return {
        generado: new Date().toISOString(),
        resumen: {
            total: ordenados.length,
            porTipo: contar((p) => p.tipo),
            porCategoria: contar((p) => p.categoria || '(sin categoría)'),
        },
        productos: ordenados.map((p) => ({
            id: p._id,
            nombre: p.nombre,
            tipo: p.tipo,
            categoria: p.categoria ?? null,
            precioVenta: p.precioVenta,
            precioCompra: p.precioCompra ?? 0,
            stockeable: Boolean(p.stockeable),
            ...(p.stockeable && {
                stock: p.stock,
                avisarStockMinimo: Boolean(p.avisarStockMinimo),
                stockMinimo: p.stockMinimo ?? 0,
            }),
            ...(p.tipo === 'COMBO' && {
                componentes: (p.productos || []).map((c) => ({
                    id: c.producto,
                    nombre: porId.get(c.producto)?.nombre ?? '(eliminado)',
                    cantidad: c.cantidad,
                })),
            }),
        })),
    };
}

// Descarga el JSON como archivo productos-AAAA-MM-DD.json
export function descargarExportProductos(productos) {
    const datos = armarExportProductos(productos);
    const blob = new Blob([JSON.stringify(datos, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `productos-${datos.generado.slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return datos.resumen.total;
}
