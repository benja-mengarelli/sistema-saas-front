// Ícono para la tarjeta del producto: por tipo (combo) o por palabras de la categoría/nombre.
// Si no coincide nada, no se muestra ícono.
const REGLAS = [
    [/alcohol|cerveza|birra|vino|fernet|stella|quilmes|brahma|corona|heineken|aperitivo|trago/i, '/iconos/alcohol.webp'],
    [/bebida|gaseosa|agua|jugo|coca|sprite|fanta|pepsi|soda|energ|gatorade|powerade|cafe|café/i, '/iconos/bebida.webp'],
    [/minuta|comida|hambur|sangu|sandw|pizza|empanada|papa|pancho|lomo|milanesa|tostado|picada/i, '/iconos/minutas.webp'],
    [/golosina|alfajor|kiosco|chocolate|caramelo|chicle|galletit|snack|turr/i, '/iconos/alfajor.webp'],
];

export function iconoProducto(p) {
    if (p.tipo === 'COMBO') return '/iconos/combo.webp';
    const texto = `${p.categoria || ''} ${p.nombre || ''}`;
    for (const [re, src] of REGLAS) if (re.test(texto)) return src;
    return null;
}
