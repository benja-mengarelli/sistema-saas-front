import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { actualizarProducto } from '../../api/productosApi';
import { formatoPrecio } from '../../utils/formato';

// Edita nombre, precio de venta y categoría. Las ventas ya hechas conservan el nombre
// y el precio de ese momento; el cambio aplica a las ventas nuevas.
export default function EditarProductoForm({ producto, categorias = [], onGuardado, onCancelar, onOcupado }) {
    const { empresaActivaId } = useAuth();
    const [form, setForm] = useState({
        nombre: producto.nombre,
        precioVenta: String(producto.precioVenta),
        categoria: producto.categoria || '',
    });
    const [error, setError] = useState(null);
    const [guardando, setGuardando] = useState(false);

    const cambiar = (campo) => (e) => setForm((f) => ({ ...f, [campo]: e.target.value }));

    const precio = Number(form.precioVenta);
    const sinCambios =
        form.nombre.trim() === producto.nombre &&
        precio === producto.precioVenta &&
        form.categoria.trim() === (producto.categoria || '');

    const enviar = async (e) => {
        e.preventDefault();
        setError(null);
        if (!form.nombre.trim()) return setError('El nombre es obligatorio');
        if (form.precioVenta === '' || !Number.isFinite(precio) || precio < 0) return setError('Ingresá un precio de venta válido');

        setGuardando(true);
        onOcupado?.(true);
        try {
            await actualizarProducto(empresaActivaId, producto._id, {
                nombre: form.nombre.trim(),
                precioVenta: precio,
                categoria: form.categoria.trim(),
            });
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
                    <label htmlFor="ep-nombre">Nombre</label>
                    <input id="ep-nombre" type="text" value={form.nombre} onChange={cambiar('nombre')} autoFocus />
                </div>

                <div className="campo">
                    <label htmlFor="ep-venta">Precio de venta</label>
                    <input id="ep-venta" type="number" min="0" step="any" inputMode="decimal" value={form.precioVenta} onChange={cambiar('precioVenta')} />
                    {precio !== producto.precioVenta && Number.isFinite(precio) && form.precioVenta !== '' && (
                        <span className="ayuda">Antes: {formatoPrecio.format(producto.precioVenta)}</span>
                    )}
                </div>

                <div className="campo">
                    <label htmlFor="ep-categoria">Categoría (vacío = sin categoría)</label>
                    <input id="ep-categoria" type="text" list="ep-categorias" value={form.categoria} onChange={cambiar('categoria')} />
                    <datalist id="ep-categorias">
                        {categorias.map((c) => <option key={c} value={c} />)}
                    </datalist>
                </div>

                <p className="ayuda">Las ventas ya registradas mantienen el nombre y el precio que tenían.</p>

                {error && <p className="error-msg">{error}</p>}

                <div className="form__acciones">
                    <button type="button" className="btn-sec" onClick={onCancelar}>Cancelar</button>
                    <button type="submit" className="btn-prim" disabled={guardando || sinCambios}>
                        {guardando ? 'Guardando…' : 'Guardar cambios'}
                    </button>
                </div>
            </fieldset>
        </form>
    );
}
