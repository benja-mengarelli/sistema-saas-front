import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { cerrarCaja } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';
import Rendicion from '../cajas/Rendicion';

const Fila = ({ etiqueta, valor, total = false }) => (
    <div className={`resumen-fila${total ? ' resumen-fila--total' : ''}`}>
        <span>{etiqueta}</span>
        <span>{formatoPrecio.format(valor)}</span>
    </div>
);

const textoDiferencia = (d) => (d > 0 ? 'Sobrante' : d < 0 ? 'Faltante' : 'Sin diferencia');
const claseDiferencia = (d) => (d > 0 ? 'dif--mas' : d < 0 ? 'dif--menos' : 'dif--cero');

const num = (v) => (v === '' ? 0 : Number(v));
const valido = (v) => v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0);
const r2 = (n) => Math.round(n * 100) / 100;

export default function CerrarCajaForm({ resumen, onCerrada, onTerminar, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [saldo, setSaldo] = useState('');
    const [retProd, setRetProd] = useState('');
    const [retAlq, setRetAlq] = useState('');
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    if (!resumen) return <p className="vacio">No hay una caja abierta.</p>;

    const { pagos, efectivo, titulares } = resumen;

    const listo = saldo !== '' && valido(saldo) && valido(retProd) && valido(retAlq);
    const retirado = r2(num(retProd) + num(retAlq));
    const contado = listo ? r2(num(saldo) + retirado) : null;
    const diferencia = listo ? r2(contado - efectivo.esperado) : null;

    const enviar = async (e) => {
        e.preventDefault();
        if (guardando) return;
        setError(null);
        if (!listo) return setError('Ingresá el saldo que queda en caja (y lo que retiró cada dueño, si hubo)');

        setGuardando(true);
        onOcupado?.(true);
        try {
            const r = await cerrarCaja(empresaActivaId, {
                efectivoEnCaja: num(saldo),
                retiradoProductos: num(retProd),
                retiradoAlquileres: num(retAlq),
            });
            onOcupado?.(false);
            // La diferencia sale de la caja devuelta: es la que quedó guardada
            const dif = r.caja.efectivo.diferencia;
            avisar(dif === 0 ? 'Caja cerrada sin diferencia' : `Caja cerrada · ${textoDiferencia(dif)}`, {
                tipo: dif < 0 ? 'error' : dif > 0 ? 'info' : 'exito',
                destacado: dif === 0 ? null : formatoPrecio.format(Math.abs(dif)),
                duracion: dif === 0 ? 3500 : 8000,
            });
            onCerrada(); // el padre recarga el estado de la caja
            onTerminar();
        } catch (err) {
            setError(err.message);
            setGuardando(false);
            onOcupado?.(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <div>
                    <h3 className="resumen__titulo">Para cada dueño</h3>
                    <Rendicion titulares={titulares} />
                </div>

                <div className="resumen">
                    <h3 className="resumen__titulo">Cobros (total)</h3>
                    <Fila etiqueta="Efectivo" valor={pagos.efectivo} />
                    <Fila etiqueta="Transferencia" valor={pagos.transferencia} />
                    {pagos.tarjeta > 0 && <Fila etiqueta="Tarjeta" valor={pagos.tarjeta} />}
                    <Fila etiqueta="Total" valor={pagos.total} total />
                </div>

                <div className="resumen">
                    <h3 className="resumen__titulo">Efectivo en caja</h3>
                    <Fila etiqueta="Inicial" valor={efectivo.inicial} />
                    <Fila etiqueta="Cobrado en efectivo" valor={efectivo.cobrado} />
                    {efectivo.ingresos > 0 && <Fila etiqueta="Ingresos" valor={efectivo.ingresos} />}
                    {efectivo.egresos > 0 && <Fila etiqueta="Egresos" valor={-efectivo.egresos} />}
                    {efectivo.retirado > 0 && <Fila etiqueta="Retiros" valor={-efectivo.retirado} />}
                    <Fila etiqueta="Debe haber" valor={efectivo.esperado} total />
                </div>

                <div className="campo">
                    <label htmlFor="cc-saldo">Saldo en caja (efectivo que queda)</label>
                    <input id="cc-saldo" type="number" min="0" step="any" inputMode="decimal"
                        value={saldo} onChange={(e) => setSaldo(e.target.value)} autoFocus />
                </div>
                <div className="fila-campos">
                    <div className="campo">
                        <label htmlFor="cc-ret-prod">Retiro de productos</label>
                        <input id="cc-ret-prod" type="number" min="0" step="any" inputMode="decimal" placeholder="0"
                            value={retProd} onChange={(e) => setRetProd(e.target.value)} />
                        <span className="ayuda">Cobró en efectivo {formatoPrecio.format(titulares?.PRODUCTOS.efectivo || 0)}</span>
                    </div>
                    <div className="campo">
                        <label htmlFor="cc-ret-alq">Retiro de alquileres</label>
                        <input id="cc-ret-alq" type="number" min="0" step="any" inputMode="decimal" placeholder="0"
                            value={retAlq} onChange={(e) => setRetAlq(e.target.value)} />
                        <span className="ayuda">Cobró en efectivo {formatoPrecio.format(titulares?.ALQUILERES.efectivo || 0)}</span>
                    </div>
                </div>

                {listo && (
                    <>
                        <Fila etiqueta="Efectivo contado (saldo + retiros)" valor={contado} />
                        <div className="resumen-fila resumen-fila--total">
                            <span>{textoDiferencia(diferencia)}</span>
                            <span className={claseDiferencia(diferencia)}>{formatoPrecio.format(diferencia)}</span>
                        </div>
                    </>
                )}

                {error && <p className="error-msg">{error}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-peligro" disabled={!listo || guardando}>
                        {guardando ? <><span className="spinner" aria-hidden="true" />Cerrando…</> : 'Cerrar caja'}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}