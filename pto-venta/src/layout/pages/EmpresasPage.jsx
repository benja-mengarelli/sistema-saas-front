import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { crearEmpresa } from '../../api/operadoresApi';
import Tarjeta from '../../components/Tarjeta';

// "Club Teléfono" → "club_telefono"
const aSlug = (texto) => texto
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

function NuevaEmpresa({ onCreada }) {
    const [nombre, setNombre] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const enviar = async (e) => {
        e.preventDefault();
        const slug = aSlug(nombre);
        if (!slug) return setError('Escribí el nombre de la empresa');
        setError(null);
        setGuardando(true);
        try {
            const id = await crearEmpresa(nombre.trim(), slug);
            await onCreada(id);
        } catch (err) {
            setError(err.status === 409 || /duplicate|unique/i.test(err.message) ? 'Ya existe una empresa con ese nombre' : err.message);
            setGuardando(false);
        }
    };

    return (
        <form className="form form--angosto" onSubmit={enviar}>
            <p>Esta cuenta todavía no tiene una empresa. Creala para empezar:</p>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="campo">
                    <label htmlFor="ne-nombre">Nombre de la empresa</label>
                    <input id="ne-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
                </div>
                {error && <p className="error-msg">{error}</p>}
                <div className="form__acciones">
                    <button type="submit" className="btn-prim">{guardando ? 'Creando…' : 'Crear empresa'}</button>
                </div>
            </fieldset>
        </form>
    );
}

export default function EmpresasPage() {
    const { datos, empresas, cambiarEmpresaActiva, recargarEmpresas, errorEmpresas, logout } = useAuth();
    const navigate = useNavigate();

    const elegir = (empresaId, reemplazar = false) => {
        cambiarEmpresaActiva(empresaId);
        navigate('/dashboard', { replace: reemplazar });
    };

    // Con una sola empresa no hay nada que elegir: entra directo
    const unica = empresas.length === 1 ? empresas[0].id : null;
    useEffect(() => {
        if (unica) elegir(unica, true);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [unica]);

    if (unica) return null;

    const creada = async (id) => {
        await recargarEmpresas();
        elegir(id, true);
    };

    return (
        <div className="pantalla">
            <header className="pantalla__cabecera">
                <div>
                    <h1>{empresas.length || errorEmpresas ? 'Elegí tu empresa' : 'Bienvenido'}</h1>
                    <p>{datos?.nombre}</p>
                </div>
                <div className="pantalla__acciones">
                    <button type="button" className="btn-sec" onClick={logout}>Salir</button>
                </div>
            </header>

            {errorEmpresas ? (
                <p className="error-msg">
                    No se pudieron cargar tus empresas ({errorEmpresas}).{' '}
                    <button type="button" className="btn-sec" onClick={recargarEmpresas}>Reintentar</button>
                </p>
            ) : empresas.length === 0 ? (
                <NuevaEmpresa onCreada={creada} />
            ) : (
                <main className="tarjetas">
                    {empresas.map((e) => (
                        <Tarjeta key={e.id} icono="🏢" label={e.nombre} onClick={() => elegir(e.id)} />
                    ))}
                </main>
            )}
        </div>
    );
}
