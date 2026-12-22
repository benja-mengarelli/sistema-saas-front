import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';

// Login de la cuenta del local (mail + contraseña de Supabase Auth).
// No hay registro: las cuentas se crean desde el panel de Supabase.
export default function LoginPage() {
    const { login } = useAuth();
    const [email, setEmail] = useState('');
    const [pass, setPass] = useState('');
    const [error, setError] = useState(null);
    const [entrando, setEntrando] = useState(false);

    const enviar = async (e) => {
        e.preventDefault();
        if (entrando) return;
        setError(null);
        setEntrando(true);
        try {
            await login(email, pass);
            // No hace falta navegar: al cambiar la sesión, RutaPublica redirige sola
        } catch (err) {
            setError(err.message);
            setEntrando(false);
        }
    };

    return (
        <div className="login-fondo">
            <div className="login-caja">
                <img className="login-caja__logo" src="/pwa-192x192.png" alt="" width="64" height="64" />
                <h1>Punto de venta</h1>
                <p className="ayuda">Entrá con la cuenta del local.</p>
                <form className="login-caja__form" onSubmit={enviar}>
                    <input
                        type="email" placeholder="Mail" autoComplete="username"
                        value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus
                    />
                    <input
                        type="password" placeholder="Contraseña" autoComplete="current-password"
                        value={pass} onChange={(e) => setPass(e.target.value)} required minLength={6}
                    />
                    {error && <p className="error-msg">{error}</p>}
                    <button type="submit" className="btn-prim btn-grande" disabled={entrando}>
                        {entrando ? 'Entrando…' : 'Entrar'}
                    </button>
                </form>
            </div>
        </div>
    );
}
