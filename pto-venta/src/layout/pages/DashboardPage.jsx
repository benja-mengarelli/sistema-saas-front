import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOperador } from '../../context/OperadorContext';
import Tarjeta from '../../components/Tarjeta';
import { BOXES } from '../../config/dashboardBoxes';
import RolChip from '../../components/RolChip';

export default function DashboardPage() {
    const { empresas, empresaActiva, logout } = useAuth();
    const { operador, salir } = useOperador();
    const navigate = useNavigate();

    const rol = operador?.rol;
    const visibles = BOXES.filter((b) => !rol || b.roles.includes(rol));

    return (
        <div className="pantalla">
            <header className="pantalla__cabecera">
                <div>
                    <h1>{empresaActiva?.nombre}</h1>
                    {operador && <p className="operador-linea">{operador.nombre} <RolChip rol={rol} /></p>}
                </div>
                <div className="pantalla__acciones">
                    {operador && <button type="button" className="btn-sec" onClick={salir}>Cambiar operador</button>}
                    {(empresas.length > 1 || empresaActiva?.rol === 'dueno') && (
                        <button type="button" className="btn-sec" onClick={() => navigate('/empresas', { state: { elegir: true } })}>
                            {empresas.length > 1 ? 'Cambiar empresa' : 'Mis empresas'}
                        </button>
                    )}
                    <button type="button" className="btn-sec" onClick={logout}>Salir</button>
                </div>
            </header>

            <main className="tarjetas tarjetas--inicio">
                {visibles.map((box) => (
                    <Tarjeta key={box.id} icono={box.icono} imagen={box.imagen} label={box.label} tam={box.tam} color={box.color}
                        onClick={() => navigate(box.path)} />
                ))}
            </main>
        </div>
    );
}
