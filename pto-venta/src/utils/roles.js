// Roles de operador. Los permisos reales los define la base (privado.permisos):
// esto es solo lo que se muestra en pantalla.
export const ROLES = [
    { id: 'encargado', label: 'Encargado', ayuda: 'Puede hacer todo: anular, editar productos, ajustar stock, gestionar operadores.' },
    { id: 'cajero', label: 'Cajero', ayuda: 'Abre y cierra caja, cobra y maneja cuentas corrientes.' },
    { id: 'mozo', label: 'Mozo', ayuda: 'Toma pedidos: vende y carga a cuentas corrientes.' },
];
export const etiquetaRol = (id) => ROLES.find((r) => r.id === id)?.label ?? id;
