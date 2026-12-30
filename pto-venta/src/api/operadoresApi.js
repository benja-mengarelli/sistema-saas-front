import { supabase } from '../config/supabase';
import { consultar, rpc, conTurno } from './base';

// Lista de operadores. pin_hmac no se puede leer desde el front (la base no da
// permiso sobre esa columna), así que se piden las columnas una por una.
export const listarOperadores = (empresaId) =>
    consultar(
        supabase.from('operadores').select('id, nombre, rol, activo')
            .eq('empresa_id', empresaId).is('eliminado_en', null).order('nombre')
    );

// ¿La empresa ya tiene operadores? Si no, el primero se crea sin turno (y es encargado).
export async function hayOperadores(empresaId) {
    const filas = await consultar(
        supabase.from('operadores').select('id').eq('empresa_id', empresaId).limit(1)
    );
    return filas.length > 0;
}

// PIN → { sesion, operador: { id, nombre, rol }, minutos }, o null si el PIN no es válido
export const iniciarTurno = (empresaId, pin) => rpc('iniciar_turno', { p_empresa: empresaId, p_pin: pin });
export const cerrarTurno = (sesion) => rpc('cerrar_turno', { p_sesion: sesion });

// PIN de un encargado → habilita las acciones de encargado en este turno por 90 segundos.
// Devuelve { encargado, segundos } o null si el PIN no es de un encargado.
export const confirmarEncargado = (sesion, pin) => rpc('confirmar_encargado', { p_sesion: sesion, p_pin: pin });

// Primer encargado de la empresa: todavía no hay turno que mandar
export const crearPrimerEncargado = (empresaId, nombre, pin) =>
    rpc('guardar_operador', {
        p_empresa: empresaId, p_sesion: null, p_operador: null,
        p_nombre: nombre, p_rol: 'encargado', p_pin: pin, p_activo: true,
    });

// Eliminar: deja de listarse, no puede entrar más y libera su PIN.
// (Sus ventas y cajas lo siguen nombrando, por eso no se borra de la base.)
export const eliminarOperador = (empresaId, id) =>
    conTurno('eliminar_operador', { p_empresa: empresaId, p_operador: id });

// Alta (operadorId null) o modificación. pin null = no cambia el PIN.
export const guardarOperador = (empresaId, { id = null, nombre, rol, pin = null, activo = true }) =>
    conTurno('guardar_operador', {
        p_empresa: empresaId, p_operador: id,
        p_nombre: nombre, p_rol: rol, p_pin: pin || null, p_activo: activo,
    });

export const crearEmpresa = (nombre, slug) => rpc('crear_empresa', { p_nombre: nombre, p_slug: slug });
// { max_empresas, empresas_propias }: cuántas empresas puede crear la cuenta
export const miCuenta = () => rpc('mi_cuenta', {});
