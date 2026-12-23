import { useCallback, useEffect, useMemo, useState } from 'react';

const leer = (clave) => {
    try { return JSON.parse(sessionStorage.getItem(clave)) || []; } catch { return []; }
};
const redondear2 = (n) => Math.round(n * 100) / 100;

// nombre: para tener más de un carrito guardado (ej. la tanda de cada mesa)
export function useCarrito(empresaId, porId, nombre = 'carrito') {
    const clave = `${nombre}:${empresaId}`;
    // La página se desmonta al cambiar de empresa, por eso alcanza con leer una vez
    const [items, setItems] = useState(() => leer(clave));

    useEffect(() => {
        try { sessionStorage.setItem(clave, JSON.stringify(items)); } catch { /* storage bloqueado */ }
    }, [clave, items]);

    const lineas = useMemo(
        () => items
            .filter((i) => porId.has(i.producto))
            .map((i) => {
                const p = porId.get(i.producto);
                return { producto: i.producto, cantidad: i.cantidad, p, subtotal: redondear2(p.precioVenta * i.cantidad) };
            }),
        [items, porId]
    );

    const total = redondear2(lineas.reduce((s, l) => s + l.subtotal, 0));
    const cantidadTotal = lineas.reduce((s, l) => s + l.cantidad, 0);

    // Suma "cantidad" unidades sin pasarse de max (stock disponible): si no entran todas, agrega las que entren
    const agregar = useCallback((producto, max = Infinity, cantidad = 1) => {
        setItems((its) => {
            const existente = its.find((i) => i.producto === producto);
            const actual = existente?.cantidad ?? 0;
            const nueva = Math.min(actual + cantidad, max);
            if (nueva <= actual) return its;
            return existente
                ? its.map((i) => (i === existente ? { ...i, cantidad: nueva } : i))
                : [...its, { producto, cantidad: nueva }];
        });
    }, []);

    const restar = useCallback((producto) => {
        setItems((its) => its.flatMap((i) => {
            if (i.producto !== producto) return [i];
            return i.cantidad > 1 ? [{ ...i, cantidad: i.cantidad - 1 }] : [];
        }));
    }, []);

    const quitar = useCallback((producto) => setItems((its) => its.filter((i) => i.producto !== producto)), []);
    const vaciar = useCallback(() => setItems([]), []);

    return { lineas, total, cantidadTotal, agregar, restar, quitar, vaciar };
}