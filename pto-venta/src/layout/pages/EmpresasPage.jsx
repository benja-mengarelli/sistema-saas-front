import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { crearEmpresa, miCuenta } from '../../api/operadoresApi';
import Tarjeta from '../../components/Tarjeta';

// "Club Teléfono" → "club_telefono"
const aSlug = (texto) => texto
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');

function NuevaEmpresa({ onCreada, primera, onCancelar }) {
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
            <p>{primera ? 'Esta cuenta todavía no tiene una empresa. Creala para empezar:' : 'Nueva empresa:'}</p>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="campo">
                    <label htmlFor="ne-nombre">Nombre de la empresa</label>
                    <input id="ne-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
                </div>
                {error && <p className="error-msg">{error}</p>}
                <div className="form__acciones">
                    {onCancelar && <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>}
                    <button type="submit" className="btn-prim">{guardando ? 'Creando…' : 'Crear empresa'}</button>
                </div>
            </fieldset>
        </form>
    );
}

export default function EmpresasPage() {
    const { datos, empresas, cambiarEmpresaActiva, recargarEmpresas, errorEmpresas, logout } = useAuth();
    const navigate = useNavigate();
    // Desde el inicio, "Mis empresas" llega con { elegir: true }: ahí no se entra directo
    const quiereElegir = Boolean(useLocation().state?.elegir);
    const [cuenta, setCuenta] = useState(null); // { max_empresas, empresas_propias }
    const [creando, setCreando] = useState(false);

    useEffect(() => {
        let vigente = true;
        miCuenta().then((c) => { if (vigente) setCuenta(c); }).catch(() => { if (vigente) setCuenta({ max_empresas: 0, empresas_propias: 0 }); });
        return () => { vigente = false; };
    }, []);
    const puedeCrear = cuenta && cuenta.empresas_propias < cuenta.max_empresas;

    const elegir = (empresaId, reemplazar = false) => {
        cambiarEmpresaActiva(empresaId);
        navigate('/dashboard', { replace: reemplazar });
    };

    // Con una sola empresa no hay nada que elegir: entra directo
    const unica = empresas.length === 1 && !quiereElegir ? empresas[0].id : null;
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
                !cuenta ? <p className="ayuda">Cargando…</p>
                    : puedeCrear ? <NuevaEmpresa primera onCreada={creada} />
                    : <p className="vacio">Esta cuenta todavía no tiene empresas asignadas. Pedile acceso al administrador.</p>
            ) : (
                <>
                    <main className="tarjetas">
                        {empresas.map((e) => (
                            <Tarjeta key={e.id} icono="🏢" label={e.nombre} onClick={() => elegir(e.id)} />
                        ))}
                        {puedeCrear && !creando && (
                            <Tarjeta icono="➕" label="Nueva empresa" onClick={() => setCreando(true)} />
                        )}
                    </main>
                    {cuenta?.max_empresas > 0 && (
                        <p className="ayuda">Empresas de tu plan: {cuenta.empresas_propias} de {cuenta.max_empresas}</p>
                    )}
                    {creando && <NuevaEmpresa onCreada={creada} onCancelar={() => setCreando(false)} />}
                </>
            )}
        </div>
    );
}
