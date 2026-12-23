import { supabase } from '../config/supabase';
import { consultar, haceDias, n, r2, tipoUI } from './base';
import { aCaja } from './posApi';

export async function listarCajas(empresaId, dias = 15) {
    const filas = await consultar(
        supabase.from('cajas_resumen').select('*')
            .eq('empresa_id', empresaId).gte('abierta_en', haceDias(dias))
            .order('abierta_en', { ascending: false })
    );
    return filas.map((f) => aCaja(f).caja);
}

// Detalle: el resumen de la caja + lo vendido agrupado por producto.
// "ventas!inner(...)" hace un join que FILTRA: solo ítems de ventas cobradas de esa caja.
export async function obtenerDetalleCaja(empresaId, cajaId) {
    const [fila, items] = await Promise.all([
        consultar(supabase.from('cajas_resumen').select('*').eq('caja_id', cajaId).single()),
        consultar(
            supabase.from('venta_items')
                .select('producto_id, nombre, tipo, titular, cantidad, subtotal, ajuste, neto, ventas!inner ( caja_id, estado, invitacion )')
                .eq('empresa_id', empresaId)
                .eq('ventas.caja_id', cajaId).eq('ventas.estado', 'COMPLETADO')
        ),
    ]);

    const porProducto = new Map();
    for (const i of items) {
        const tipo = tipoUI(i.tipo);
        const invitado = Boolean(i.ventas?.invitacion);
        const k = `${i.producto_id}|${tipo}|${i.nombre}|${i.titular}|${invitado}`;
        const l = porProducto.get(k) ?? {
            producto: i.producto_id, tipo, nombre: i.nombre, titular: i.titular || 'PRODUCTOS', invitado,
            cantidad: 0, subtotal: 0, ajuste: 0, neto: 0,
        };
        l.cantidad = r2(l.cantidad + n(i.cantidad));
        l.subtotal = r2(l.subtotal + n(i.subtotal));
        l.ajuste = r2(l.ajuste + n(i.ajuste));
        l.neto = r2(l.neto + n(i.neto));
        porProducto.set(k, l);
    }

    return {
        caja: aCaja(fila).caja,
        lineas: [...porProducto.values()].sort((a, b) => a.nombre.localeCompare(b.nombre)),
    };
}
