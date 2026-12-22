import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { listarProductos } from '../api/productosApi';
import { alCambiarStock, n } from '../api/base';

export function useProductos() {
    const { empresaActivaId } = useAuth();
    const [productos, setProductos] = useState([]);
    const [cargando, setCargando] = useState(true);
    // Solo la primera carga muestra pantalla completa; las recargas no desmontan la página
    const [primeraCarga, setPrimeraCarga] = useState(true);
    const [error, setError] = useState(null);

    const recargar = useCallback(async () => {
        if (!empresaActivaId) return;
        setCargando(true);
        setError(null);
        try {
            setProductos(await listarProductos(empresaActivaId));
        } catch (e) {
            setError(e.message);
        } finally {
            setCargando(false);
            setPrimeraCarga(false);
        }
    }, [empresaActivaId]);

    useEffect(() => { recargar(); }, [recargar]);

    // Después de una venta, devolución, anulación o compra, la api avisa qué stocks
    // cambiaron: se parchean acá, sin volver a descargar el catálogo entero.
    useEffect(() => alCambiarStock((cambios) => {
        const porId = new Map(cambios.map((c) => [c.producto_id, n(c.stock)]));
        setProductos((lista) => lista.map((p) => (porId.has(p._id) ? { ...p, stock: porId.get(p._id) } : p)));
    }), []);

    return { productos, cargando, primeraCarga, error, recargar };
}
