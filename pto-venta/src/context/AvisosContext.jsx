import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

// Avisos flotantes: un cartel de color arriba de la pantalla que se desvanece solo.
// tipo: 'exito' | 'error' | 'info'. "destacado" es un dato grande (ej. el vuelto).
const AvisosContext = createContext({ avisar: () => {} });

const DURACION_MS = 3500;
const SALIDA_MS = 300; // lo que dura la animación de desvanecerse
let contador = 0;

export function AvisosProvider({ children }) {
    const [avisos, setAvisos] = useState([]);
    const timers = useRef(new Map());

    const quitar = useCallback((id) => {
        setAvisos((as) => as.map((a) => (a.id === id ? { ...a, saliendo: true } : a)));
        const t = setTimeout(() => {
            setAvisos((as) => as.filter((a) => a.id !== id));
            timers.current.delete(id);
        }, SALIDA_MS);
        timers.current.set(id, t);
    }, []);

    const avisar = useCallback((texto, { tipo = 'exito', destacado = null, duracion = DURACION_MS } = {}) => {
        const id = ++contador;
        // Máximo 3 a la vez: el más viejo se va
        setAvisos((as) => [...as.slice(-2), { id, texto, tipo, destacado, saliendo: false }]);
        timers.current.set(id, setTimeout(() => quitar(id), duracion));
    }, [quitar]);

    useEffect(() => {
        const mapa = timers.current;
        return () => mapa.forEach(clearTimeout);
    }, []);

    return (
        <AvisosContext.Provider value={{ avisar }}>
            {children}
            <div className="avisos" aria-live="polite">
                {avisos.map((a) => (
                    <button
                        key={a.id} type="button"
                        className={`aviso aviso--${a.tipo}${a.saliendo ? ' aviso--saliendo' : ''}`}
                        onClick={() => quitar(a.id)} title="Cerrar"
                    >
                        <span>{a.texto}</span>
                        {a.destacado && <strong className="aviso__destacado">{a.destacado}</strong>}
                    </button>
                ))}
            </div>
        </AvisosContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAvisos = () => useContext(AvisosContext);
