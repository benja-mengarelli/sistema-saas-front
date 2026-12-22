import { supabase } from '../config/supabase';
import { consultar, conTurno, haceDias, n } from './base';

// conteos = [{ producto, stockContado }] → { ajustados }
export const guardarConteoStock = (_empresaId, conteos) =>
    conTurno('ajustar_stock', {
        p_items: conteos.map((c) => ({ producto_id: c.producto, stock_contado: c.stockContado })),
    });

export async function listarMovimientos(empresaId, dias = 15) {
    const filas = await consultar(
        supabase.from('movimientos_stock')
            .select('id, tipo, origen_tipo, creado_en, movimiento_items(count)')
            .eq('empresa_id', empresaId).gte('creado_en', haceDias(dias))
            .order('creado_en', { ascending: false })
    );
    return filas.map((m) => ({
        _id: m.id,
        tipo: m.tipo,
        origen: { tipo: m.origen_tipo },
        createdAt: m.creado_en,
        cantidadProductos: m.movimiento_items?.[0]?.count ?? 0,
    }));
}

export async function obtenerMovimiento(_empresaId, movimientoId) {
    const items = await consultar(
        supabase.from('movimiento_items')
            .select('id, cantidad, stock_anterior, stock_actual, producto:producto_id ( nombre )')
            .eq('movimiento_id', movimientoId)
    );
    return {
        _id: movimientoId,
        productos: items
            .map((l) => ({
                _id: l.id,
                producto: l.producto,
                cantidad: n(l.cantidad),
                stockAnterior: n(l.stock_anterior),
                stockActual: n(l.stock_actual),
            }))
            .sort((a, b) => (a.producto?.nombre || '').localeCompare(b.producto?.nombre || '')),
    };
}
