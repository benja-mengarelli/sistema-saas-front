import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useOperador } from '../context/OperadorContext';
import PantallaCarga from '../layout/PantallaCarga';
import PantallaPin from './PantallaPin';

// Solo para usuarios sin sesión (login). Si ya hay sesión, va a elegir empresa.
export function RutaPublica() {
    const { user, cargando } = useAuth();
    if (cargando) return <PantallaCarga />;
    if (user) return <Navigate to="/empresas" replace />;
    return <Outlet />;
}

// Requiere sesión; con requiereEmpresa, además una empresa elegida y un operador con turno.
export function RutaProtegida({ requiereEmpresa = false }) {
    const { user, empresaActivaId, cargando } = useAuth();
    const { turno, listo } = useOperador();
    if (cargando) return <PantallaCarga />;
    if (!user) return <Navigate to="/" replace />;
    if (!requiereEmpresa) return <Outlet />;
    if (!empresaActivaId) return <Navigate to="/empresas" replace />;
    if (!listo) return <PantallaCarga />;
    return (
        <>
            <Outlet />
            {/* Sin turno, el PIN se pide encima: la pantalla de abajo (y su carrito) no se pierde */}
            {!turno && <PantallaPin />}
        </>
    );
}
