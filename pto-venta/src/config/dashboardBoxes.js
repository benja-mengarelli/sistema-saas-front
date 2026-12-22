// roles: qué operadores ven la tarjeta. La base igual valida cada acción:
// esto solo evita mostrar secciones que el rol no va a poder usar.
// tam (solo en PC): grande = 2x2, ancho = 2x1, alto = 1x2, normal = 1x1.
// color: borde y acento de la tarjeta.
const TODOS = ['encargado', 'cajero', 'mozo'];
export const BOXES = [
    { id: 'punto-venta',       label: 'Punto de venta',       imagen: '/iconos/pto-venta.webp',  icono: '🧾', path: '/punto-venta',       roles: TODOS,                  tam: 'grande', color: '#16a34a' },
    { id: 'productos',         label: 'Productos',            imagen: '/iconos/producto.webp',   icono: '📦', path: '/productos',         roles: TODOS,                  tam: 'ancho',  color: '#2563eb' },
    { id: 'cajas',             label: 'Cajas',                imagen: '/iconos/cajas.webp',      icono: '🗄️', path: '/cajas',             roles: ['encargado', 'cajero'], tam: 'alto',   color: '#d97706' },
    { id: 'compras',           label: 'Compras',              imagen: '/iconos/compras.webp',    icono: '🛒', path: '/compras',           roles: ['encargado'],          tam: 'normal', color: '#7c3aed' },
    { id: 'movimientos-stock', label: 'Movimientos de stock',                                    icono: '🔄', path: '/movimientos-stock', roles: ['encargado'],          tam: 'ancho',  color: '#0891b2' },
    { id: 'operadores',        label: 'Operadores',           imagen: '/iconos/operadores.webp', icono: '👥', path: '/operadores',        roles: ['encargado'],          tam: 'normal', color: '#db2777' },
];
