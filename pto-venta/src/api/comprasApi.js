import { supabase } from '../config/supabase';
import { consultar, conTurno, avisarStock, haceDias, n } from './base';

// "compra_items(count)" le pide a PostgREST solo la cantidad de ítems, no los ítems
export async function listarCompras(empresaId, dias = 15) {
    const filas = await consultar(
        supabase.from('compras')
            .select('id, creada_en, proveedor_nombre, estado, total, compra_items(count)')
            .eq('empresa_id', empresaId).gte('creada_en', haceDias(dias))
            .order('creada_en', { ascending: false })
    );
    return filas.map((c) => ({
        _id: c.id,
        createdAt: c.creada_en,
        proveedorNombre: c.proveedor_nombre,
        estado: c.estado,
        total: n(c.total),
        cantidadItems: c.compra_items?.[0]?.count ?? 0,
    }));
}

export async function obtenerCompra(_empresaId, compraId) {
    const c = await consultar(
        supabase.from('compras')
            .select('id, total, compra_items ( id, producto_id, descripcion, cantidad, costo_unitario, subtotal, producto:producto_id ( nombre ) )')
            .eq('id', compraId).single()
    );
    return {
        _id: c.id,
        total: n(c.total),
        productos: c.compra_items.map((l) => ({
            _id: l.id,
            producto: l.producto_id,
            descripcion: l.descripcion || l.producto?.nombre,
            cantidad: n(l.cantidad),
            costoUnitario: n(l.costo_unitario),
            subtotal: n(l.subtotal),
        })),
    };
}

export async function crearCompra(empresaId, data) {
    const id = await conTurno('registrar_compra', {
        p_proveedor: { nombre: data.proveedor?.nombre || 'Proveedor' },
        p_items: data.items.map((i) => ({
            producto_id: i.producto ?? null,
            descripcion: i.descripcion ?? null,
            cantidad: i.cantidad,
            costo_unitario: i.costoUnitario,
            actualizar_precio_compra: Boolean(i.actualizarPrecioCompra),
        })),
        p_pagos: null,
    });
    // registrar_compra devuelve solo el id: se releen los stocks que cambiaron
    const ids = data.items.map((i) => i.producto).filter(Boolean);
    if (ids.length) {
        const filas = await consultar(supabase.from('productos').select('id, stock').eq('empresa_id', empresaId).in('id', ids));
        avisarStock(filas.map((f) => ({ producto_id: f.id, stock: f.stock })));
    }
    return id;
}
