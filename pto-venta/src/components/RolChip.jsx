import { etiquetaRol } from '../utils/roles';

// Rol del operador en mayúscula y con su color (encargado, cajero, mozo)
export default function RolChip({ rol }) {
    return <span className={`rol rol--${rol}`}>{etiquetaRol(rol)}</span>;
}
