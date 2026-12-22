import { supabase } from '../config/supabase';

// ---------------------------------------------------------------------------
// Base de la capa api/: todas las llamadas a Supabase pasan por acá.
//
// Dos formas de hablar con la base:
//   - consultar(): lecturas (select). Las protege RLS: solo devuelve filas de
//     empresas donde la cuenta es miembro.
//   - rpc() / conTurno(): escrituras. Llaman a las funciones SQL (registrar_venta,
//     abrir_caja, ...), que validan el turno del operador, sus permisos y el stock.
// ---------------------------------------------------------------------------

const TIMEOUT_MS = 20000;

// --- Turno del operador ----------------------------------------------------
// El token lo guarda OperadorContext; acá solo se lee para mandarlo en cada escritura.
let sesionTurno = null;
const alVencer = new Set();

export const fijarSesionTurno = (token) => { sesionTurno = token; };
export const sesionActual = () => sesionTurno;
// OperadorContext se suscribe: si la base dice "turno vencido", se vuelve a pedir el PIN.
export const alVencerTurno = (fn) => { alVencer.add(fn); return () => alVencer.delete(fn); };

// --- Stock actualizado -----------------------------------------------------
// Las funciones que mueven stock devuelven solo los productos que cambiaron.
// useProductos se suscribe y parchea su lista, sin volver a pedir el catálogo entero.
const alStock = new Set();
export const alCambiarStock = (fn) => { alStock.add(fn); return () => alStock.delete(fn); };
export const avisarStock = (lista) => {
    if (Array.isArray(lista) && lista.length) alStock.forEach((fn) => fn(lista));
};

// --- Errores ---------------------------------------------------------------
// Las funciones SQL fallan con códigos 'PT401', 'PT403', 'PT409'...: PostgREST los
// convierte en ese estado HTTP y el mensaje es el que escribimos en el SQL.
function traducirError(error) {
    const e = new Error(error.message || 'Error inesperado');
    const codigo = String(error.code || '');
    if (/^PT\d{3}$/.test(codigo)) {
        e.status = Number(codigo.slice(2));
    } else if (codigo === '42501') {
        e.status = 403;
        e.message = 'No tenés permiso para hacer eso';
    } else if (error.name === 'AbortError' || /abort/i.test(error.message || '')) {
        e.timeout = true;
        e.message = 'La conexión tardó demasiado.';
    } else if (/failed to fetch|network/i.test(error.message || '')) {
        e.message = 'Sin conexión con el servidor. Revisá internet y volvé a intentar.';
    }
    if (e.status === 401 && sesionTurno) alVencer.forEach((fn) => fn(e.message));
    return e;
}

const conLimite = () => AbortSignal.timeout(TIMEOUT_MS);

// Lectura: recibe un query builder de supabase-js ya armado
export async function consultar(query) {
    const { data, error } = await query.abortSignal(conLimite());
    if (error) throw traducirError(error);
    return data;
}

export async function rpc(funcion, args = {}) {
    const { data, error } = await supabase.rpc(funcion, args).abortSignal(conLimite());
    if (error) throw traducirError(error);
    return data;
}

// --- PIN del encargado ------------------------------------------------------
// Las acciones de encargado (anular, editar productos, ajustar stock, compras,
// operadores) piden SIEMPRE el PIN de un encargado. Si falta, la base responde 428.
// OperadorContext registra acá la función que abre el teclado y confirma el PIN:
// devuelve true si se confirmó, false si se canceló.
let pedirPinEncargado = null;
export const registrarPedidoPin = (fn) => { pedirPinEncargado = fn; return () => { pedirPinEncargado = null; }; };

// Escritura hecha por el operador del turno: agrega p_sesion.
// Si la base pide el PIN del encargado, lo pide, confirma y repite la acción una vez.
export async function conTurno(funcion, args = {}) {
    if (!sesionTurno) {
        const e = new Error('Ingresá tu PIN de operador');
        e.status = 401;
        throw e;
    }
    try {
        return await rpc(funcion, { p_sesion: sesionTurno, ...args });
    } catch (e) {
        if (e.status !== 428 || !pedirPinEncargado) throw e;
        const confirmado = await pedirPinEncargado();
        if (!confirmado) {
            const cancelado = new Error('Cancelado: hace falta el PIN de un encargado');
            cancelado.status = 428;
            throw cancelado;
        }
        return rpc(funcion, { p_sesion: sesionTurno, ...args });
    }
}

// --- Utilidades de forma ---------------------------------------------------
export const n = (v) => (v == null ? 0 : Number(v));
export const r2 = (v) => Math.round(v * 100) / 100;
export const haceDias = (dias) => new Date(Date.now() - dias * 864e5).toISOString();

// En la base los tipos se llaman REVENTA / ELABORADO; las pantallas todavía usan PRODUCTO.
// (Cuando armemos el árbol de categorías, las pantallas pasan a usar los tipos nuevos.)
export const tipoUI = (t) => (t === 'REVENTA' || t === 'ELABORADO' ? 'PRODUCTO' : t);
export const tipoDB = (t) => (t === 'PRODUCTO' ? 'REVENTA' : t);
