import { useCallback, useEffect, useState } from 'react';
import { listarCuentas, cantidadMesas } from '../api/posApi';

export function useCuentasCorrientes(empresaId) {
    const [cuentas, setCuentas] = useState([]);
    const [cargando, setCargando] = useState(true);
    const [error, setError] = useState(null);
    const [mesas, setMesas] = useState(0);

    const recargar = useCallback(async () => {
        try {
            setError(null);
            const [lista, cantidad] = await Promise.all([listarCuentas(empresaId), cantidadMesas(empresaId)]);
            setCuentas(lista);
            setMesas(cantidad);
        } catch (e) {
            setError(e.message);
        } finally {
            setCargando(false);
        }
    }, [empresaId]);

    useEffect(() => { if (empresaId) recargar(); }, [empresaId, recargar]);

    return { cuentas, mesas, cargando, error, recargar };
}