// Dos dueños: uno cobra los productos y otro los alquileres (canchas).
// Cada línea del carrito se reparte entre los dos según el producto.
export const TITULARES = [
    { id: 'PRODUCTOS', label: 'Productos' },
    { id: 'ALQUILERES', label: 'Alquileres' },
];
export const etiquetaTitular = (id) => TITULARES.find((t) => t.id === id)?.label ?? id;

const r2 = (n) => Math.round(n * 100) / 100;

// Cuánto de una línea es de cada titular. Un alquiler es todo de ALQUILERES;
// un combo mixto aporta su precioAlquiler; el resto es de PRODUCTOS.
export function partesLinea(p, cantidad) {
    const sub = r2(p.precioVenta * cantidad);
    const alq = p.tipo === 'ALQUILER' ? sub : r2((p.precioAlquiler || 0) * cantidad);
    return { PRODUCTOS: r2(sub - alq), ALQUILERES: alq };
}

// Totales por titular de un carrito: { PRODUCTOS, ALQUILERES }
export function totalesPorTitular(lineas) {
    return lineas.reduce((acc, l) => {
        const p = partesLinea(l.p, l.cantidad);
        return { PRODUCTOS: r2(acc.PRODUCTOS + p.PRODUCTOS), ALQUILERES: r2(acc.ALQUILERES + p.ALQUILERES) };
    }, { PRODUCTOS: 0, ALQUILERES: 0 });
}
