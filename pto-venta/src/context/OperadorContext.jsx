import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { fijarSesionTurno, alVencerTurno } from '../api/base';
import { iniciarTurno, cerrarTurno, hayOperadores, crearPrimerEncargado } from '../api/operadoresApi';

// ---------------------------------------------------------------------------
// Turno del OPERADOR (quién está atendiendo: encargado, cajero, mozo).
//
// La cuenta del local ya inició sesión; encima de eso, cada persona pone su PIN.
// La base devuelve un token de turno que se manda en cada escritura (p_sesion):
// así cada venta, caja o anulación queda firmada por quien la hizo.
//
// El token se guarda en este dispositivo por empresa, para que recargar la página
// no pida el PIN de nuevo. La base lo vence sola si pasa el tiempo sin uso.
// ---------------------------------------------------------------------------

const OperadorContext = createContext(null);
const claveTurno = (empresaId) => `turno:${empresaId}`;

function leerTurno(empresaId) {
    try { return JSON.parse(localStorage.getItem(claveTurno(empresaId))); } catch { return null; }
}

export function OperadorProvider({ children }) {
    const { empresaActivaId } = useAuth();
    const [turno, setTurno] = useState(null);         // { sesion, operador: { id, nombre, rol } }
    const [sinOperadores, setSinOperadores] = useState(false);
    const [aviso, setAviso] = useState(null);         // motivo por el que se pide el PIN de nuevo
    const [listo, setListo] = useState(false);

    // Al cambiar de empresa: recuperar el turno guardado (si hay) y ver si ya hay operadores
    useEffect(() => {
        if (!empresaActivaId) { setTurno(null); fijarSesionTurno(null); setListo(true); return; }
        const guardado = leerTurno(empresaActivaId);
        setTurno(guardado);
        fijarSesionTurno(guardado?.sesion ?? null);
        setAviso(null);
        setListo(false);
        let vigente = true;
        hayOperadores(empresaActivaId)
            .then((hay) => { if (vigente) setSinOperadores(!hay); })
            .catch(() => { if (vigente) setSinOperadores(false); })
            .finally(() => { if (vigente) setListo(true); });
        return () => { vigente = false; };
    }, [empresaActivaId]);

    const olvidar = useCallback((motivo = null) => {
        if (empresaActivaId) localStorage.removeItem(claveTurno(empresaActivaId));
        fijarSesionTurno(null);
        setTurno(null);
        setAviso(motivo);
    }, [empresaActivaId]);

    // Si una escritura vuelve con "turno vencido", se pide el PIN otra vez.
    // La pantalla de abajo NO se desmonta: el carrito y lo cargado siguen ahí.
    useEffect(() => alVencerTurno((mensaje) => olvidar(mensaje)), [olvidar]);

    const guardar = (t) => {
        localStorage.setItem(claveTurno(empresaActivaId), JSON.stringify(t));
        fijarSesionTurno(t.sesion);
        setTurno(t);
        setAviso(null);
    };

    // Devuelve true si el PIN es válido
    const ingresar = async (pin) => {
        const r = await iniciarTurno(empresaActivaId, pin);
        if (!r) return false;
        guardar({ sesion: r.sesion, operador: r.operador });
        return true;
    };

    const crearPrimero = async (nombre, pin) => {
        await crearPrimerEncargado(empresaActivaId, nombre, pin);
        setSinOperadores(false);
        return ingresar(pin);
    };

    // "Cambiar operador": cierra el turno en la base y vuelve a pedir PIN
    const salir = async () => {
        const sesion = turno?.sesion;
        olvidar();
        if (sesion) { try { await cerrarTurno(sesion); } catch { /* si falla, vence solo */ } }
    };

    return (
        <OperadorContext.Provider value={{
            turno,
            operador: turno?.operador ?? null,
            esEncargado: turno?.operador?.rol === 'encargado',
            sinOperadores,
            aviso,
            listo,
            ingresar,
            crearPrimero,
            salir,
        }}>
            {children}
        </OperadorContext.Provider>
    );
}

export const useOperador = () => useContext(OperadorContext);
