import { supabase } from '../config/supabase';
import { consultar, conTurno, avisarStock, n, r2, tipoUI } from './base';

// ---------------------------------------------------------------------------
// Caja
// ---------------------------------------------------------------------------

// Fila de la vista cajas_resumen → { caja, resumen } con la forma de siempre
export function aCaja(r) {
    const pagos = {
        efectivo: n(r.cobrado_efectivo),
        transferencia: n(r.cobrado_transferencia),
        tarjeta: n(r.cobrado_tarjeta),
        total: n(r.cobrado_total),
    };
    const facturacion = {
        productos: n(r.facturado_productos),
        servicios: n(r.facturado_servicios),
        alquileres: n(r.facturado_alquileres),
    };
    facturacion.total = r2(facturacion.productos + facturacion.servicios + facturacion.alquileres);
    const cerrada = r.estado === 'cerrada';
    // Rendición por titular: qué le corresponde a cada dueño
    const titular = (pre) => {
        const t = {
            efectivo: n(r[`${pre}_efectivo`]),
            transferencia: n(r[`${pre}_transferencia`]),
            tarjeta: n(r[`${pre}_tarjeta`]),
            vendido: n(r[`${pre}_vendido`]),
            descuentos: n(r[`${pre}_descuentos`]),
            recargos: n(r[`${pre}_recargos`]),
            invitado: n(r[`${pre}_invitado`]),
            // Lo que se llevó este dueño al cerrar (null: caja abierta o cerrada antes del cambio)
            retirado: r[`retirado_${pre}`] == null ? null : n(r[`retirado_${pre}`]),
        };
        t.cobrado = r2(t.efectivo + t.transferencia + t.tarjeta);
        return t;
    };
    const titulares = { PRODUCTOS: titular('productos'), ALQUILERES: titular('alquileres') };
    const efectivo = {
        inicial: n(r.efectivo_inicial),
        cobrado: pagos.efectivo,
        ingresos: n(r.ingresos_efectivo),
        egresos: n(r.egresos_efectivo),
        retirado: n(r.efectivo_retirado),
        // Abierta: lo que debería haber ahora en el cajón. Cerrada: lo que debía quedar.
        esperado: cerrada ? n(r.efectivo_esperado) : n(r.efectivo_en_cajon),
        final: n(r.efectivo_final),
        diferencia: n(r.diferencia),
    };
    return {
        caja: {
            _id: r.caja_id,
            fecha: r.abierta_en,
            cerradaEn: r.cerrada_en,
            estado: r.estado,
            efectivo,
            pagos,
            facturacion,
            titulares,
            invitaciones: n(r.invitaciones),
        },
        resumen: { facturacion, pagos, efectivo, descuentos: n(r.descuentos), recargos: n(r.recargos), titulares, invitaciones: n(r.invitaciones) },
    };
}

export async function obtenerCaja(empresaId) {
    const fila = await consultar(
        supabase.from('cajas_resumen').select('*')
            .eq('empresa_id', empresaId).eq('estado', 'abierta').maybeSingle()
    );
    return fila ? aCaja(fila) : { caja: null, resumen: null };
}

export const abrirCaja = (_empresaId, efectivoInicial) =>
    conTurno('abrir_caja', { p_efectivo_inicial: efectivoInicial });

// El efectivo en caja es uno solo; el retiro se anota por dueño
export async function cerrarCaja(_empresaId, { efectivoEnCaja, retiradoProductos = 0, retiradoAlquileres = 0 }) {
    const fila = await conTurno('cerrar_caja', {
        p_efectivo_en_caja: efectivoEnCaja,
        p_retirado_productos: retiradoProductos,
        p_retirado_alquileres: retiradoAlquileres,
    });
    return aCaja(fila);
}

// ---------------------------------------------------------------------------
// Ventas
// ---------------------------------------------------------------------------

// Una venta (de una consulta con items y pagos, o del JSON que devuelven las funciones)
export function aVenta(v) {
    const ajuste = n(v.ajuste);
    return {
        _id: v.id,
        createdAt: v.creada_en,
        cliente: v.cliente,
        estado: v.estado,
        subtotal: n(v.subtotal),
        total: n(v.total),
        vuelto: n(v.vuelto),
        descuento: ajuste < 0 ? -ajuste : 0,
        recargo: ajuste > 0 ? ajuste : 0,
        cuentaCorrienteId: v.cuenta_corriente_id,
        invitacion: Boolean(v.invitacion),
        productos: [...(v.items || v.venta_items || [])]
            .sort((a, b) => a.nombre.localeCompare(b.nombre))
            .map((i) => ({
                producto: i.producto_id,
                nombre: i.nombre,
                tipo: tipoUI(i.tipo),
                titular: i.titular || 'PRODUCTOS',
                cantidad: n(i.cantidad),
                precioUnitario: n(i.precio_unitario),
                subtotal: n(i.subtotal),
                ajuste: n(i.ajuste),
                neto: n(i.neto),
            })),
        pagos: (v.pagos || v.venta_pagos || []).map((p) => ({ tipoPago: p.medio, monto: n(p.monto), titular: p.titular || 'PRODUCTOS' })),
    };
}

const COLUMNAS_VENTA = `
    id, creada_en, cliente, estado, subtotal, total, ajuste, vuelto, cuenta_corriente_id, invitacion,
    venta_items ( producto_id, nombre, tipo, titular, cantidad, precio_unitario, subtotal, ajuste, neto ),
    venta_pagos ( medio, monto, titular )
`;

// Ventas cobradas (y anuladas) de una caja. Los consumos de cuenta corriente sin
// cobrar (PENDIENTE) no aparecen: se ven en la cuenta.
export async function listarVentasPorCaja(empresaId, cajaId) {
    const filas = await consultar(
        supabase.from('ventas').select(COLUMNAS_VENTA)
            .eq('empresa_id', empresaId).eq('caja_id', cajaId)
            .in('estado', ['COMPLETADO', 'ANULADO'])
            .order('creada_en', { ascending: false })
    );
    return filas.map(aVenta);
}

// Ventas de la caja abierta
export async function listarVentas(empresaId) {
    const { caja } = await obtenerCaja(empresaId);
    return caja ? listarVentasPorCaja(empresaId, caja._id) : [];
}

const aItems = (items) => items.map((i) => ({ producto_id: i.producto, cantidad: i.cantidad }));

// Devuelve lo que la pantalla de cobro necesita: total y vuelto
export async function crearVenta(_empresaId, datos) {
    const r = await conTurno('registrar_venta', {
        p_clave: datos.claveIdempotencia,
        p_items: aItems(datos.items),
        // Con productos y alquileres, cada pago lleva su titular y cada parte su monto
        p_pagos: datos.invitacion ? null
            : (datos.pagos || []).map((p) => ({ medio: p.tipoPago, monto: p.monto, ...(p.titular && { titular: p.titular }) })),
        p_monto_a_cobrar: datos.montoACobrar ?? null,
        p_montos: datos.montos ?? null,
        p_invitacion: Boolean(datos.invitacion),
    });
    avisarStock(r.stock);
    return { ...aVenta(r.venta), vuelto: n(r.vuelto), repetida: r.repetida };
}

// pinAutoriza: PIN de un encargado, cuando quien está en el turno no puede anular
export async function anularVenta(_empresaId, ventaId, pinAutoriza = null) {
    const r = await conTurno('anular_venta', { p_venta: ventaId, p_pin_autoriza: pinAutoriza });
    avisarStock(r.stock);
    return aVenta(r.venta);
}

// ---------------------------------------------------------------------------
// Cuentas corrientes
// ---------------------------------------------------------------------------

const aCuentaResumen = (c) => ({
    _id: c.id,
    cliente: c.cliente,
    estado: c.estado_visible,   // ABIERTA | PARCIAL | SALDADA | ANULADA
    totalCargos: n(c.total_cargos),
    totalPagado: n(c.total_pagado),
    saldo: n(c.saldo),
    abiertaEn: c.abierta_en,
    mesa: c.mesa ?? null,                 // número de mesa; null = cuenta corriente común
    abiertaPor: c.abierta_por_nombre ?? null,
    // Por titular (productos / alquileres)
    titulares: {
        PRODUCTOS: { cargos: n(c.cargos_productos), pagado: n(c.pagado_productos), saldo: n(c.saldo_productos) },
        ALQUILERES: { cargos: n(c.cargos_alquileres), pagado: n(c.pagado_alquileres), saldo: n(c.saldo_alquileres) },
    },
});

export async function listarCuentas(empresaId) {
    const [filas, consumos] = await Promise.all([
        consultar(
            supabase.from('cuentas_corrientes_resumen').select('*')
                .eq('empresa_id', empresaId).eq('estado', 'ABIERTA')
                .order('cliente')
        ),
        // Lo consumido sin cobrar, para mostrar en cada tarjeta qué lleva la cuenta
        consultar(
            supabase.from('ventas').select('cuenta_corriente_id, venta_items ( nombre, cantidad )')
                .eq('empresa_id', empresaId).eq('estado', 'PENDIENTE').not('cuenta_corriente_id', 'is', null)
        ),
    ]);
    const porCuenta = new Map();
    for (const v of consumos) {
        const items = porCuenta.get(v.cuenta_corriente_id) ?? new Map();
        for (const it of v.venta_items) items.set(it.nombre, (items.get(it.nombre) || 0) + n(it.cantidad));
        porCuenta.set(v.cuenta_corriente_id, items);
    }
    return filas.map((c) => ({
        ...aCuentaResumen(c),
        productos: [...(porCuenta.get(c.id) ?? new Map())].map(([nombre, cantidad]) => ({ nombre, cantidad }))
            .sort((a, b) => b.cantidad - a.cantidad),
    }));
}

// Cuántas mesas tiene la empresa (por defecto 30)
export async function cantidadMesas(empresaId) {
    const e = await consultar(supabase.from('empresas').select('mesas').eq('id', empresaId).single());
    return n(e.mesas);
}

export async function obtenerCuenta(empresaId, cuentaId) {
    const [cuenta, consumos, pagos, devoluciones] = await Promise.all([
        consultar(supabase.from('cuentas_corrientes_resumen').select('*').eq('id', cuentaId).single()),
        consultar(
            // Cada tanda guarda quién la cargó
            supabase.from('ventas').select(`${COLUMNAS_VENTA}, operador:operador_id ( nombre )`)
                .eq('empresa_id', empresaId).eq('cuenta_corriente_id', cuentaId).eq('estado', 'PENDIENTE')
                .order('creada_en')
        ),
        consultar(
            supabase.from('cc_pagos').select('clave, medio, monto, titular, creado_en, anulado_en, venta_final_id')
                .eq('cuenta_id', cuentaId).order('creado_en')
        ),
        consultar(
            supabase.from('cc_devoluciones').select('clave, nombre, cantidad, monto, creado_en')
                .eq('cuenta_id', cuentaId).order('creado_en')
        ),
    ]);

    // Los pagos de un cobro anulado quedan guardados, marcados con anulado_en:
    // se agrupan por el cobro (venta final) al que pertenecían.
    const anulados = new Map();
    for (const p of pagos.filter((x) => x.anulado_en)) {
        const k = p.venta_final_id || p.anulado_en;
        const g = anulados.get(k) ?? { ventaId: k, fecha: p.anulado_en, pagos: [] };
        g.pagos.push({ tipoPago: p.medio, monto: n(p.monto) });
        anulados.set(k, g);
    }

    return {
        ...aCuentaResumen(cuenta),
        ventas: consumos.map((v) => ({ ...aVenta(v), operador: v.operador?.nombre ?? null })),
        pagos: pagos.filter((p) => !p.anulado_en)
            .map((p) => ({ clave: p.clave, fecha: p.creado_en, tipoPago: p.medio, monto: n(p.monto), titular: p.titular })),
        devoluciones: devoluciones.map((d) => ({
            clave: d.clave, fecha: d.creado_en, nombre: d.nombre, cantidad: n(d.cantidad), monto: n(d.monto),
        })),
        cobrosAnulados: [...anulados.values()],
    };
}

export async function cargarACuenta(_empresaId, body) {
    const r = await conTurno('cargar_cc', {
        p_clave: body.claveIdempotencia,
        p_items: aItems(body.items),
        p_cuenta: body.cuentaId ?? null,
        p_cliente: body.cliente ?? null,
        p_mesa: body.mesa ?? null,   // mesa libre: la primera tanda la abre
    });
    avisarStock(r.stock);
    return r;
}

export const pagarCuenta = (_empresaId, cuentaId, body) =>
    conTurno('pagar_cc', {
        p_cuenta: cuentaId,
        p_clave: body.claveIdempotencia,
        p_medio: body.tipoPago,
        p_monto: body.monto,
        p_titular: body.titular ?? null,
    });

// Cobra lo que falta de la cuenta y la finaliza en un paso. pagos: [{ tipoPago, monto, titular }]
// (puede sobrar efectivo: vuelve como vuelto). montos: { PRODUCTOS, ALQUILERES } con el redondeo.
export async function cobrarCuenta(_empresaId, cuentaId, body) {
    const r = await conTurno('cobrar_cc', {
        p_cuenta: cuentaId,
        p_clave: body.claveIdempotencia,
        p_pagos: (body.pagos || []).map((p) => ({ medio: p.tipoPago, monto: p.monto, titular: p.titular })),
        p_monto: null,
        p_montos: body.montos ?? null,
    });
    return { ...aVenta(r.venta), vuelto: n(r.vuelto), repetida: r.repetida };
}

export const anularCobroCuenta = (_empresaId, cuentaId, pinAutoriza = null) =>
    conTurno('anular_cobro_cc', { p_cuenta: cuentaId, p_pin_autoriza: pinAutoriza });

export async function devolverEnCuenta(_empresaId, cuentaId, body) {
    const r = await conTurno('devolver_cc', {
        p_cuenta: cuentaId,
        p_clave: body.claveIdempotencia,
        p_venta: body.ventaId,
        p_producto: body.producto,
        p_cantidad: body.cantidad,
    });
    avisarStock(r.stock);
    return r;
}
