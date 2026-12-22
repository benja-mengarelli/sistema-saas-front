import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthContext';
import { fijarSesionTurno, alVencerTurno, registrarPedidoPin, sesionActual } from '../api/base';
import { iniciarTurno, cerrarTurno, hayOperadores, crearPrimerEncargado, confirmarEncargado } from '../api/operadoresApi';
import { TecladoPin } from '../components/PantallaPin';

// ---------------------------------------------------------------------------
// Turno del OPERADOR (quién está atendiendo: encargado, cajero, mozo).
//
// La cuenta del local ya inició sesión; encima de eso, cada persona pone su PIN.
// La base devuelve un token de turno que se manda en cada escritura (p_sesion):
// así cada venta, caja o anulación queda firmada por quien la hizo.
//
// Tres protecciones para que nadie opere con el turno de otro:
//   1. Bloqueo por inactividad: sin tocar la pantalla ni el teclado durante
//      2 minutos (encargado) o 10 (cajero / mozo), se vuelve a pedir el PIN.
//   2. Las acciones de encargado piden SIEMPRE el PIN de un encargado (la base
//      responde 428 y acá se abre el teclado de confirmación).
//   3. La base vence el turno a los 30 minutos sin uso, pase lo que pase en el front.
// ---------------------------------------------------------------------------

const OperadorContext = createContext(null);
const claveTurno = (empresaId) => `turno:${empresaId}`;
const claveActividad = (empresaId) => `actividad:${empresaId}`;

// Minutos sin actividad hasta bloquear, por rol
const MINUTOS_BLOQUEO = { encargado: 2, cajero: 10, mozo: 10 };
const limiteMs = (rol) => (MINUTOS_BLOQUEO[rol] ?? 10) * 60 * 1000;

function leerTurno(empresaId) {
    try { return JSON.parse(localStorage.getItem(claveTurno(empresaId))); } catch { return null; }
}
const leerActividad = (empresaId) => Number(localStorage.getItem(claveActividad(empresaId))) || 0;

// Teclado para el PIN del encargado (se abre cuando una acción lo necesita)
function ConfirmarEncargado({ onListo }) {
    const [pin, setPin] = useState('');
    const [error, setError] = useState(null);
    const [enviando, setEnviando] = useState(false);

    const enviar = async () => {
        if (enviando || !/^\d{4,6}$/.test(pin)) return setError('El PIN tiene de 4 a 6 números');
        setEnviando(true);
        setError(null);
        try {
            const r = await confirmarEncargado(sesionActual(), pin);
            if (r) return onListo(true);
            setError('Ese PIN no es de un encargado');
            setPin('');
        } catch (e) {
            setError(e.message);
            setPin('');
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="modal-fondo modal-fondo--encima">
            <div className="modal modal--pin" role="dialog" aria-modal="true" aria-label="PIN del encargado">
                <header className="modal__cabecera">
                    <div>
                        <h2>PIN del encargado</h2>
                        <p className="ayuda">Esta acción la tiene que autorizar un encargado.</p>
                    </div>
                    <button type="button" className="btn-sec btn-volver" onClick={() => onListo(false)} aria-label="Cancelar">✕</button>
                </header>
                <div className="pin">
                    <TecladoPin valor={pin} onCambio={(v) => { setPin(v); setError(null); }} onEnviar={enviar}
                        deshabilitado={enviando} etiqueta="PIN del encargado" />
                    {error && <p className="error-msg">{error}</p>}
                </div>
            </div>
        </div>
    );
}

export function OperadorProvider({ children }) {
    const { empresaActivaId } = useAuth();
    const [turno, setTurno] = useState(null);         // { sesion, operador: { id, nombre, rol } }
    const [sinOperadores, setSinOperadores] = useState(false);
    const [aviso, setAviso] = useState(null);         // motivo por el que se pide el PIN de nuevo
    const [listo, setListo] = useState(false);
    const [pidiendoPin, setPidiendoPin] = useState(null); // resolve() de la confirmación en curso
    const ultimaActividad = useRef(0);

    const olvidar = useCallback((motivo = null, cerrarEnBase = false) => {
        const sesion = sesionActual();
        if (empresaActivaId) localStorage.removeItem(claveTurno(empresaActivaId));
        fijarSesionTurno(null);
        setTurno(null);
        setAviso(motivo);
        if (cerrarEnBase && sesion) cerrarTurno(sesion).catch(() => { /* si falla, vence solo */ });
    }, [empresaActivaId]);

    // Al cambiar de empresa: recuperar el turno guardado (si no quedó inactivo) y ver si hay operadores
    useEffect(() => {
        if (!empresaActivaId) { setTurno(null); fijarSesionTurno(null); setListo(true); return; }
        let guardado = leerTurno(empresaActivaId);
        // Recargar la página después de un rato largo sin uso no saltea el bloqueo
        if (guardado && Date.now() - leerActividad(empresaActivaId) > limiteMs(guardado.operador?.rol)) {
            localStorage.removeItem(claveTurno(empresaActivaId));
            guardado = null;
        }
        setTurno(guardado);
        fijarSesionTurno(guardado?.sesion ?? null);
        ultimaActividad.current = Date.now();
        setAviso(null);
        setListo(false);
        let vigente = true;
        hayOperadores(empresaActivaId)
            .then((hay) => { if (vigente) setSinOperadores(!hay); })
            .catch(() => { if (vigente) setSinOperadores(false); })
            .finally(() => { if (vigente) setListo(true); });
        return () => { vigente = false; };
    }, [empresaActivaId]);

    // Si una escritura vuelve con "turno vencido", se pide el PIN otra vez.
    // La pantalla de abajo NO se desmonta: el carrito y lo cargado siguen ahí.
    useEffect(() => alVencerTurno((mensaje) => olvidar(mensaje)), [olvidar]);

    // Bloqueo por inactividad: cualquier toque o tecla cuenta como actividad
    const rol = turno?.operador?.rol;
    useEffect(() => {
        if (!turno || !empresaActivaId) return;
        let guardadoEn = 0;
        const marcar = () => {
            const ahora = Date.now();
            ultimaActividad.current = ahora;
            // En localStorage como mucho cada 5 s (lo usa el chequeo al recargar)
            if (ahora - guardadoEn > 5000) { localStorage.setItem(claveActividad(empresaActivaId), String(ahora)); guardadoEn = ahora; }
        };
        marcar();
        const eventos = ['pointerdown', 'keydown', 'wheel', 'touchstart'];
        eventos.forEach((ev) => window.addEventListener(ev, marcar, { passive: true }));
        const reloj = setInterval(() => {
            if (Date.now() - ultimaActividad.current > limiteMs(rol)) olvidar('Se bloqueó por inactividad', true);
        }, 5000);
        return () => {
            eventos.forEach((ev) => window.removeEventListener(ev, marcar));
            clearInterval(reloj);
        };
    }, [turno, rol, empresaActivaId, olvidar]);

    // La api pide el PIN del encargado a través de esta función
    useEffect(() => registrarPedidoPin(() => new Promise((resolve) => setPidiendoPin(() => resolve))), []);
    const terminarConfirmacion = (ok) => { pidiendoPin?.(ok); setPidiendoPin(null); };

    const guardar = (t) => {
        localStorage.setItem(claveTurno(empresaActivaId), JSON.stringify(t));
        localStorage.setItem(claveActividad(empresaActivaId), String(Date.now()));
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
    const salir = () => olvidar(null, true);

    return (
        <OperadorContext.Provider value={{
            turno,
            operador: turno?.operador ?? null,
            esEncargado: rol === 'encargado',
            sinOperadores,
            aviso,
            listo,
            ingresar,
            crearPrimero,
            salir,
        }}>
            {children}
            {pidiendoPin && <ConfirmarEncargado onListo={terminarConfirmacion} />}
        </OperadorContext.Provider>
    );
}

export const useOperador = () => useContext(OperadorContext);
