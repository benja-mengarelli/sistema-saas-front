import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import CampoClave from '../../components/CampoClave';

// Destino del link del mail de recupero: Supabase ya inició la sesión con el link,
// acá solo se elige la contraseña nueva.
export default function RestablecerPage() {
    const { user, cargando, cambiarClave } = useAuth();
    const navigate = useNavigate();
    const [pass, setPass] = useState('');
    const [repetida, setRepetida] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const enviar = async (e) => {
        e.preventDefault();
        if (pass.length < 6) return setError('La contraseña tiene que tener al menos 6 caracteres');
        if (pass !== repetida) return setError('Las dos contraseñas no coinciden');
        setError(null);
        setGuardando(true);
        try {
            await cambiarClave(pass);
            navigate('/dashboard', { replace: true });
        } catch (err) {
            setError(err.message);
            setGuardando(false);
        }
    };

    return (
        <div className="login-fondo">
            <div className="login-caja">
                <h1>Contraseña nueva</h1>
                {cargando ? (
                    <p className="ayuda">Verificando el link…</p>
                ) : !user ? (
                    <>
                        <p className="error-msg">El link venció o ya se usó. Pedí otro desde la pantalla de inicio.</p>
                        <button type="button" className="btn-prim" onClick={() => navigate('/', { replace: true })}>Ir al inicio</button>
                    </>
                ) : (
                    <form className="login-caja__form" onSubmit={enviar}>
                        <CampoClave value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Contraseña nueva"
                            autoComplete="new-password" autoFocus required minLength={6} />
                        <CampoClave value={repetida} onChange={(e) => setRepetida(e.target.value)} placeholder="Repetila"
                            autoComplete="new-password" required minLength={6} />
                        {error && <p className="error-msg">{error}</p>}
                        <button type="submit" className="btn-prim btn-grande" disabled={guardando}>
                            {guardando ? 'Guardando…' : 'Guardar y entrar'}
                        </button>
                    </form>
                )}
            </div>
        </div>
    );
}
