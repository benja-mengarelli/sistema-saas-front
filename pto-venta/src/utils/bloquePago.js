import { cent } from './pagos';

// Estado de un bloque de cobro (una parte: productos o alquileres)
let contador = 0;
export const filaPago = (tipoPago, monto) => ({ key: `bp-${++contador}`, tipoPago, monto });

export const bloqueInicial = (monto) => ({
    monto: String(monto),   // a cobrar (se puede redondear)
    ajustando: false,
    medio: 'EFECTIVO',
    pagaCon: '',            // solo efectivo; vacío = paga justo
    dividido: false,
    filas: [],
});

// Pagos y resultado de un bloque, dado lo que hay que pagar en él (centavos).
// Cada bloque tiene su propio vuelto: sale de su efectivo, como lo calcula la base.
export function calcularBloque(b, aPagarC) {
    const pagos = aPagarC <= 0 ? []
        : b.dividido
            ? b.filas.map((f) => ({ tipoPago: f.tipoPago, c: cent(f.monto) }))
            : [{ tipoPago: b.medio, c: b.medio === 'EFECTIVO' && b.pagaCon !== '' ? cent(b.pagaCon) : aPagarC }];
    const entregadoC = pagos.reduce((s, p) => s + p.c, 0);
    const efectivoC = pagos.filter((p) => p.tipoPago === 'EFECTIVO').reduce((s, p) => s + p.c, 0);
    const faltaC = Math.max(aPagarC - entregadoC, 0);
    const vueltoC = Math.max(entregadoC - aPagarC, 0);
    const problema = faltaC > 0 ? 'faltan' : vueltoC > efectivoC ? 'vuelto' : null;
    return { pagos: pagos.filter((p) => p.c > 0), faltaC, vueltoC, problema };
}

// Redondeos sugeridos a la centena (hacia abajo y hacia arriba)
export const redondeos = (totalC) => {
    const paso = 10000; // $100 en centavos
    if (totalC < paso || totalC % paso === 0) return [];
    return [Math.floor(totalC / paso) * paso, Math.ceil(totalC / paso) * paso];
};
