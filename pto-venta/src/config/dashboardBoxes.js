// roles: qué operadores ven la tarjeta. La base igual valida cada acción:
// esto solo evita mostrar secciones que el rol no va a poder usar.
const TODOS = ['encargado', 'cajero', 'mozo'];
export const BOXES = [
    { id: 'punto-venta',       label: 'Punto de venta',       icono: '🧾', path: '/punto-venta',       roles: TODOS },
    { id: 'productos',         label: 'Productos',            icono: '📦', path: '/productos',         roles: TODOS },
    { id: 'cajas',             label: 'Cajas',                icono: '🗄️', path: '/cajas',             roles: ['encargado', 'cajero'] },
    { id: 'compras',           label: 'Compras',              icono: '🛒', path: '/compras',           roles: ['encargado'] },
    { id: 'movimientos-stock', label: 'Movimientos de stock', icono: '🔄', path: '/movimientos-stock', roles: ['encargado'] },
    { id: 'operadores',        label: 'Operadores',           icono: '👥', path: '/operadores',        roles: ['encargado'] },
];
