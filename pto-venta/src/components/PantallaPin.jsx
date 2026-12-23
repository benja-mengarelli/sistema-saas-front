import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOperador } from '../context/OperadorContext';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'borrar', '0', 'ok'];
const PIN_VALIDO = /^\d{4,6}$/;

// Teclado numérico: sirve con el dedo en táctil y con el teclado físico en PC
// (el input recibe las teclas; los botones son para la pantalla táctil).
export function TecladoPin({ valor, onCambio, onEnviar, deshabilitado, etiqueta }) {
    const tocar = (t) => {
        if (t === 'borrar') return onCambio(valor.slice(0, -1));
        if (t === 'ok') return onEnviar();
        if (valor.length < 6) onCambio(valor + t);
    };
    return (
        <>
            <input
                className="pin__input" type="password" inputMode="numeric" autoComplete="off"
                aria-label={etiqueta} placeholder="••••" maxLength={6} autoFocus
                value={valor} disabled={deshabilitado}
                onChange={(e) => onCambio(e.target.value.replace(/\D/g, '').slice(0, 6))}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onEnviar(); } }}
            />
            <div className="pin__teclado">
                {TECLAS.map((t) => (
                    <button
                        key={t} type="button" disabled={deshabilitado}
                        className={t === 'ok' ? 'btn-prim pin__tecla' : 'btn-sec pin__tecla'}
                        onClick={() => tocar(t)}
                        aria-label={t === 'borrar' ? 'Borrar' : t === 'ok' ? 'Entrar' : t}
                    >
                        {t === 'borrar' ? '⌫' : t === 'ok' ? 'Entrar' : t}
                    </button>
                ))}
            </div>
        </>
    );
}

// Empresa sin operadores todavía: se crea el primer encargado
function PrimerEncargado() {
    const { crearPrimero } = useOperador();
    const [nombre, setNombre] = useState('');
    const [pin, setPin] = useState('');
    const [repetido, setRepetido] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const enviar = async (e) => {
        e.preventDefault();
        if (!nombre.trim()) return setError('Escribí tu nombre');
        if (!PIN_VALIDO.test(pin)) return setError('El PIN tiene que ser de 4 a 6 números');
        if (pin !== repetido) return setError('Los dos PIN no coinciden');
        setError(null);
        setGuardando(true);
        try {
            await crearPrimero(nombre.trim(), pin);
        } catch (err) {
            setError(err.message);
            setGuardando(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <p className="ayuda">
                Es la primera vez que se usa esta empresa. Creá el operador <strong>encargado</strong>: con su PIN se
                abren cajas, se anulan ventas y se dan de alta los demás (cajeros, mozos).
            </p>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="campo">
                    <label htmlFor="pe-nombre">Nombre</label>
                    <input id="pe-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
                </div>
                <div className="campo">
                    <label htmlFor="pe-pin">PIN (4 a 6 números)</label>
                    <input id="pe-pin" type="password" inputMode="numeric" maxLength={6} value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))} />
                </div>
                <div className="campo">
                    <label htmlFor="pe-pin2">Repetí el PIN</label>
                    <input id="pe-pin2" type="password" inputMode="numeric" maxLength={6} value={repetido}
                        onChange={(e) => setRepetido(e.target.value.replace(/\D/g, ''))} />
                </div>
                {error && <p className="error-msg">{error}</p>}
                <div className="form__acciones">
                    <button type="submit" className="btn-prim">{guardando ? 'Creando…' : 'Crear y entrar'}</button>
                </div>
            </fieldset>
        </form>
    );
}

function IngresoPin() {
    const { ingresar, aviso } = useOperador();
    const [pin, setPin] = useState('');
    const [error, setError] = useState(null);
    const [enviando, setEnviando] = useState(false);

    const enviar = async () => {
        if (enviando) return;
        if (!PIN_VALIDO.test(pin)) return setError('El PIN tiene de 4 a 6 números');
        setError(null);
        setEnviando(true);
        try {
            const ok = await ingresar(pin);
            if (!ok) { setError('PIN incorrecto'); setPin(''); }
        } catch (err) {
            setError(err.message);
            setPin('');
        } finally {
            setEnviando(false);
        }
    };

    return (
        <div className="pin">
            {aviso && <p className="ayuda">{aviso}</p>}
            <TecladoPin valor={pin} onCambio={(v) => { setPin(v); setError(null); }} onEnviar={enviar}
                deshabilitado={enviando} etiqueta="PIN de operador" />
            {error && <p className="error-msg">{error}</p>}
        </div>
    );
}

// Se muestra encima de la pantalla (sin desmontarla) cuando no hay un turno abierto
export default function PantallaPin() {
    const { empresaActiva, empresas, logout } = useAuth();
    const { sinOperadores } = useOperador();
    const navigate = useNavigate();

    return (
        <div className="modal-fondo">
            <div className="modal modal--pin" role="dialog" aria-modal="true" aria-label="Ingreso de operador">
                <header className="modal__cabecera">
                    <div>
                        <h2>{sinOperadores ? 'Primer encargado' : '¿Quién atiende?'}</h2>
                        <p className="ayuda">{empresaActiva?.nombre}</p>
                    </div>
                </header>
                {sinOperadores ? <PrimerEncargado /> : <IngresoPin />}
                <div className="pin__pie">
                    {empresas.length > 1 && (
                        <button type="button" className="btn-link" onClick={() => navigate('/empresas', { state: { elegir: true } })}>Cambiar empresa</button>
                    )}
                    <button type="button" className="btn-link" onClick={logout}>Cerrar sesión de la cuenta</button>
                </div>
            </div>
        </div>
    );
}
