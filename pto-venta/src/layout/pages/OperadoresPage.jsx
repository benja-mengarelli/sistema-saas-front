import { useCallback, useEffect, useState } from 'react';
import CampoPin from '../../components/CampoPin';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { useOperador } from '../../context/OperadorContext';
import { listarOperadores, guardarOperador, eliminarOperador } from '../../api/operadoresApi';
import Modal from '../../components/Modal';
import PantallaCarga from '../PantallaCarga';
import { ROLES, etiquetaRol } from '../../utils/roles';
import BotonInicio from '../../components/BotonInicio';
import RolChip from '../../components/RolChip';


function OperadorForm({ operador, onGuardado, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const nuevo = !operador;
    const [nombre, setNombre] = useState(operador?.nombre ?? '');
    const [rol, setRol] = useState(operador?.rol ?? 'cajero');
    const [pin, setPin] = useState('');
    const [activo, setActivo] = useState(operador?.activo ?? true);
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);
    const [confirmarBorrado, setConfirmarBorrado] = useState(false);

    const eliminar = async () => {
        if (!confirmarBorrado) return setConfirmarBorrado(true); // primer toque: pide confirmar
        setError(null);
        setGuardando(true);
        onOcupado(true);
        try {
            await eliminarOperador(empresaActivaId, operador.id);
            avisar(`Operador eliminado: ${operador.nombre}`, { tipo: 'info' });
            onGuardado();
        } catch (err) {
            setError(err.message);
            setGuardando(false);
            setConfirmarBorrado(false);
            onOcupado(false);
        }
    };

    const enviar = async (e) => {
        e.preventDefault();
        if (!nombre.trim()) return setError('Escribí el nombre');
        if ((nuevo || pin) && !/^\d{4,6}$/.test(pin)) return setError('El PIN tiene que ser de 4 a 6 números');
        setError(null);
        setGuardando(true);
        onOcupado(true);
        try {
            await guardarOperador(empresaActivaId, { id: operador?.id, nombre: nombre.trim(), rol, pin: pin || null, activo });
            avisar(nuevo ? `Operador creado: ${nombre.trim()}` : 'Operador actualizado');
            onGuardado();
        } catch (err) {
            setError(err.message);
            setGuardando(false);
            onOcupado(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="campo">
                    <label htmlFor="op-nombre">Nombre</label>
                    <input id="op-nombre" type="text" value={nombre} onChange={(e) => setNombre(e.target.value)} autoFocus />
                </div>
                <div className="campo">
                    <label htmlFor="op-rol">Rol</label>
                    <select id="op-rol" value={rol} onChange={(e) => setRol(e.target.value)}>
                        {ROLES.map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                    </select>
                    <p className="ayuda">{ROLES.find((r) => r.id === rol)?.ayuda}</p>
                </div>
                <div className="campo">
                    <label htmlFor="op-pin">{nuevo ? 'PIN (4 a 6 números)' : 'PIN nuevo (vacío = no cambia)'}</label>
                    <CampoPin id="op-pin" valor={pin} onCambio={setPin} />
                </div>
                {!nuevo && (
                    <label className="campo campo--check">
                        <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
                        Activo (si lo desactivás, no puede entrar y se le cierra el turno)
                    </label>
                )}
                {error && <p className="error-msg">{error}</p>}
                {confirmarBorrado && (
                    <p className="error-msg">
                        ¿Eliminar a {operador.nombre}? No va a poder entrar más y su PIN queda libre.
                        Sus ventas y cajas siguen mostrando su nombre.
                    </p>
                )}
                <div className="form__acciones">
                    {!nuevo && (
                        <button type="button" className="btn-sec btn-suave-peligro" onClick={eliminar}>
                            {confirmarBorrado ? 'Sí, eliminar' : 'Eliminar operador'}
                        </button>
                    )}
                    <button type="button" className="btn-sec" onClick={confirmarBorrado ? () => setConfirmarBorrado(false) : onCancelar}>
                        {confirmarBorrado ? 'No' : 'Cancelar'}
                    </button>
                    <button type="submit" className="btn-prim">{guardando ? 'Guardando…' : 'Guardar'}</button>
                </div>
            </fieldset>
        </form>
    );
}

export default function OperadoresPage() {
    const { empresaActiva, empresaActivaId } = useAuth();
    const { esEncargado } = useOperador();
    const navigate = useNavigate();
    const [operadores, setOperadores] = useState(null);
    const [error, setError] = useState(null);
    const [editando, setEditando] = useState(undefined); // undefined = cerrado, null = nuevo, objeto = editar
    const [ocupado, setOcupado] = useState(false);

    const cargar = useCallback(async () => {
        try {
            setError(null);
            setOperadores(await listarOperadores(empresaActivaId));
        } catch (e) {
            setError(e.message);
        }
    }, [empresaActivaId]);

    useEffect(() => { cargar(); }, [cargar]);

    const cerrar = () => { setOcupado(false); setEditando(undefined); };
    const guardado = () => { cerrar(); cargar(); };

    if (!operadores && !error) return <PantallaCarga />;

    return (
        <div className="pantalla">
            <header className="pantalla__cabecera">
                <div className="cabecera__izq">
                    <BotonInicio onClick={() => navigate('/dashboard')} />
                    <div>
                        <h1>Operadores</h1>
                        <p>{empresaActiva?.nombre}</p>
                    </div>
                </div>
                <div className="pantalla__acciones">
                    {esEncargado && <button type="button" className="btn-prim" onClick={() => setEditando(null)}>+ Nuevo operador</button>}
                </div>
            </header>

            {!esEncargado && <p className="ayuda">Solo un encargado puede crear o modificar operadores.</p>}
            {error && <p className="error-msg">{error} <button type="button" className="btn-sec" onClick={cargar}>Reintentar</button></p>}

            {operadores && (
                <ul className="cc-lista">
                    {operadores.map((o) => (
                        <li key={o.id}>
                            <button type="button" className={`cc-card op-card op-card--${o.rol}${o.activo ? '' : ' op-card--inactivo'}`} disabled={!esEncargado} onClick={() => setEditando(o)}>
                                <strong>{o.nombre}</strong>
                                <RolChip rol={o.rol} />
                                <span className={o.activo ? 'cc-card__saldo' : 'cc-card__saldo dif--menos'}>{o.activo ? 'Activo' : 'Inactivo'}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {editando !== undefined && (
                <Modal titulo={editando ? `Editar ${editando.nombre}` : 'Nuevo operador'} cerrable={!ocupado} onCerrar={cerrar}>
                    <OperadorForm operador={editando} onGuardado={guardado} onCancelar={cerrar} onOcupado={setOcupado} />
                </Modal>
            )}
        </div>
    );
}
