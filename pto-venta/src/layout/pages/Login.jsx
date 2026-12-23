import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import CampoClave from '../../components/CampoClave';

// Login de la cuenta del local (mail + contraseña de Supabase Auth).
// No hay registro: las cuentas se crean desde el panel de Supabase.
export default function LoginPage() {
    const { login, recuperarClave } = useAuth();
    const [email, setEmail] = useState('');
    const [pass, setPass] = useState('');
    const [error, setError] = useState(null);
    const [aviso, setAviso] = useState(null);
    const [entrando, setEntrando] = useState(false);
    const [recuperando, setRecuperando] = useState(false); // muestra el formulario de "olvidé mi contraseña"

    const enviar = async (e) => {
        e.preventDefault();
        if (entrando) return;
        setError(null);
        setEntrando(true);
        try {
            if (recuperando) {
                await recuperarClave(email);
                setAviso('Si el mail tiene una cuenta, te llegó un link para elegir una contraseña nueva.');
                setRecuperando(false);
                setEntrando(false);
                return;
            }
            await login(email, pass);
            // No hace falta navegar: al cambiar la sesión, RutaPublica redirige sola
        } catch (err) {
            setError(err.message);
            setEntrando(false);
        }
    };

    const alternar = () => { setRecuperando((r) => !r); setError(null); setAviso(null); };

    return (
        <div className="login-fondo">
            <div className="login-caja">
                <img className="login-caja__logo" src="/pwa-192x192.png" alt="" width="64" height="64" />
                <h1>Punto de venta</h1>
                <p className="ayuda">{recuperando ? 'Te mandamos un link a tu mail para elegir otra contraseña.' : 'Entrá con la cuenta del local.'}</p>
                <form className="login-caja__form" onSubmit={enviar}>
                    <input
                        type="email" placeholder="Mail" autoComplete="username"
                        value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus
                    />
                    {!recuperando && (
                        <CampoClave value={pass} onChange={(e) => setPass(e.target.value)} required minLength={6} />
                    )}
                    {error && <p className="error-msg">{error}</p>}
                    {aviso && <p className="login-caja__aviso">{aviso}</p>}
                    <button type="submit" className="btn-prim btn-grande" disabled={entrando}>
                        {recuperando ? (entrando ? 'Enviando…' : 'Enviar link') : (entrando ? 'Entrando…' : 'Entrar')}
                    </button>
                    <button type="button" className="btn-link" onClick={alternar}>
                        {recuperando ? 'Volver a iniciar sesión' : '¿Olvidaste tu contraseña?'}
                    </button>
                </form>
            </div>
        </div>
    );
}
