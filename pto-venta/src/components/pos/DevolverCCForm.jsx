import { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { devolverEnCuenta } from '../../api/posApi';
import { nuevaClave } from '../../utils/id';
import { formatoPrecio } from '../../utils/formato';

const r2 = (n) => Math.round(n * 100) / 100;

// Devuelve un producto (todo o parte) de un consumo de la cuenta: baja la deuda y repone el stock
export default function DevolverCCForm({ cuenta, venta, linea, onHecho, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const claveRef = useRef(nuevaClave()); // se conserva si hay timeout: el reintento no duplica
    const [cantidad, setCantidad] = useState(String(linea.cantidad));
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const n = Number(cantidad);
    const monto = n === linea.cantidad ? linea.subtotal : r2((linea.subtotal * n) / linea.cantidad);
    const problema =
        !(n > 0) ? 'Ingresá una cantidad mayor a 0'
        : n > linea.cantidad ? `Como máximo ${linea.cantidad}`
        : r2(cuenta.totalCargos - monto) < cuenta.totalPagado
            ? `La cuenta ya tiene pagos por ${formatoPrecio.format(cuenta.totalPagado)}: no se puede devolver tanto`
            : null;

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando || problema) return;
        setError(null);
        setGuardando(true);
        onOcupado?.(true);
        try {
            await devolverEnCuenta(empresaActivaId, cuenta._id, {
                claveIdempotencia: claveRef.current,
                ventaId: venta._id,
                producto: linea.producto,
                cantidad: n,
            });
            onOcupado?.(false);
            avisar(`Devuelto: ${n} × ${linea.nombre}`, { destacado: `−${formatoPrecio.format(monto)}` });
            onHecho();
        } catch (err) {
            setError(err.timeout ? `${err.message} Podés volver a tocar Devolver: no se duplica.` : err.message);
            setGuardando(false);
            onOcupado?.(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <p><strong>{linea.nombre}</strong> · cargado {linea.cantidad} por {formatoPrecio.format(linea.subtotal)}</p>

                <div className="campo">
                    <label htmlFor="dev-cantidad">Cantidad a devolver</label>
                    <input
                        id="dev-cantidad" type="number" min="0" max={linea.cantidad} step="any" inputMode="decimal"
                        value={cantidad} onChange={(e) => setCantidad(e.target.value)} autoFocus
                    />
                </div>

                <div className="resumen">
                    <div className="resumen-fila"><span>Se descuenta de la cuenta</span><span className="dif--menos">−{formatoPrecio.format(problema ? 0 : monto)}</span></div>
                    <div className="resumen-fila resumen-fila--total"><span>Nuevo saldo</span><span>{formatoPrecio.format(problema ? cuenta.saldo : r2(cuenta.saldo - monto))}</span></div>
                </div>
                <p className="ayuda">Se devuelve al precio con el que se cargó. Si el producto controla stock, se repone.</p>

                {(error || problema) && <p className="error-msg">{error || problema}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-peligro" disabled={guardando || Boolean(problema)}>
                        {guardando ? 'Devolviendo…' : 'Devolver'}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
