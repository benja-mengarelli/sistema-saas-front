import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { crearProducto } from '../../api/productosApi';

const num = (v) => (v === '' ? 0 : Number(v));

// Alta de producto, alquiler o insumo. Alquileres y servicios no llevan stock.
// Los insumos no se venden: no tienen precio de venta y se miden en unidades, kg o litros.
export default function ProductoForm({ tipo, categorias = [], onGuardado, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const insumo = tipo === 'INSUMO';
    const conStock = tipo === 'PRODUCTO' || insumo;

    const [form, setForm] = useState({
        nombre: '', categoria: '', precioCompra: '', precioVenta: '',
        stockeable: conStock, stock: '', stockMinimo: '', unidad: 'UNIDAD',
    });
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const cambiar = (campo) => (e) => {
        const valor = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        setForm((f) => ({ ...f, [campo]: valor }));
    };

    const enviar = async (e) => {
        e.preventDefault();
        setError(null);

        if (!form.nombre.trim()) return setError('El nombre es obligatorio');
        if (!insumo && (form.precioVenta === '' || num(form.precioVenta) < 0)) return setError('Ingresá un precio de venta válido');
        if (num(form.precioCompra) < 0 || num(form.stock) < 0 || num(form.stockMinimo) < 0) {
            return setError('No se permiten valores negativos');
        }

        const payload = {
            tipo,
            nombre: form.nombre.trim(),
            categoria: form.categoria.trim() || undefined,
            precioCompra: num(form.precioCompra),
            precioVenta: insumo ? 0 : num(form.precioVenta),
            unidad: insumo ? form.unidad : 'UNIDAD',
            stockeable: conStock && form.stockeable,
        };
        if (payload.stockeable) {
            payload.stock = num(form.stock);
            // Cargar un mínimo ya activa el aviso de stock bajo
            payload.avisarStockMinimo = form.stockMinimo !== '';
            payload.stockMinimo = num(form.stockMinimo);
        }

        setGuardando(true);
        onOcupado?.(true);
        try {
            await crearProducto(empresaActivaId, payload);
            avisar(`${tipo === 'ALQUILER' ? 'Alquiler' : insumo ? 'Insumo' : 'Producto'} creado: ${payload.nombre}`);
            onGuardado();
        } catch (err) {
            setError(err.message);
            setGuardando(false);
            onOcupado?.(false);
        }
    };

    return (
        <form className="form" onSubmit={enviar}>
            <fieldset className="form__campos" disabled={guardando}>
                <div className="campo">
                    <label htmlFor="pf-nombre">Nombre</label>
                    <input id="pf-nombre" type="text" value={form.nombre} onChange={cambiar('nombre')} autoFocus />
                </div>

                <div className="fila-campos">
                    {insumo ? (
                        <div className="campo">
                            <label htmlFor="pf-unidad">Se mide en</label>
                            <select id="pf-unidad" value={form.unidad} onChange={cambiar('unidad')}>
                                <option value="UNIDAD">Unidades</option>
                                <option value="KG">Kilos</option>
                                <option value="LITRO">Litros</option>
                            </select>
                        </div>
                    ) : (
                        <div className="campo">
                            <label htmlFor="pf-venta">Precio de venta</label>
                            <input id="pf-venta" type="number" min="0" step="any" inputMode="decimal" value={form.precioVenta} onChange={cambiar('precioVenta')} />
                        </div>
                    )}
                    <div className="campo">
                        <label htmlFor="pf-costo">{insumo ? `Costo por ${form.unidad === 'KG' ? 'kilo' : form.unidad === 'LITRO' ? 'litro' : 'unidad'} (opcional)` : 'Costo (opcional)'}</label>
                        <input id="pf-costo" type="number" min="0" step="any" inputMode="decimal" value={form.precioCompra} onChange={cambiar('precioCompra')} />
                    </div>
                </div>

                <div className="campo">
                    <label htmlFor="pf-categoria">Categoría (opcional)</label>
                    <input id="pf-categoria" type="text" list="pf-categorias" value={form.categoria} onChange={cambiar('categoria')} />
                    <datalist id="pf-categorias">
                        {categorias.map((c) => <option key={c} value={c} />)}
                    </datalist>
                </div>

                {conStock && (
                    <div className="caja-subseccion">
                        <div className="campo campo--check">
                            <input id="pf-stockeable" type="checkbox" checked={form.stockeable} onChange={cambiar('stockeable')} />
                            <label htmlFor="pf-stockeable">Controla stock</label>
                        </div>

                        {form.stockeable && (
                            <div className="fila-campos">
                                <div className="campo">
                                    <label htmlFor="pf-stock">Stock inicial</label>
                                    <input id="pf-stock" type="number" min="0" step="any" inputMode="decimal" value={form.stock} onChange={cambiar('stock')} />
                                </div>
                                <div className="campo">
                                    <label htmlFor="pf-minimo">Avisar al llegar a</label>
                                    <input
                                        id="pf-minimo" type="number" min="0" step="any" inputMode="decimal"
                                        placeholder="Sin aviso" value={form.stockMinimo} onChange={cambiar('stockMinimo')}
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {error && <p className="error-msg">{error}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-prim" disabled={guardando}>
                        {guardando ? 'Guardando…' : 'Guardar'}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
