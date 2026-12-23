import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useAvisos } from '../../context/AvisosContext';
import { crearVenta } from '../../api/posApi';
import { formatoPrecio } from '../../utils/formato';

// Invitar: la venta se registra en $0 (el stock baja igual). Lo autoriza un encargado:
// si quien atiende no lo es, la app pide el PIN sola.
export default function BotonInvitar({ lineas, total, clave, onVendida, onOcupado, onError, deshabilitado }) {
    const { empresaActivaId } = useAuth();
    const { avisar } = useAvisos();
    const [confirmando, setConfirmando] = useState(false);
    const [enviando, setEnviando] = useState(false);

    const invitar = async () => {
        if (!confirmando) return setConfirmando(true);
        setEnviando(true);
        onOcupado?.(true);
        try {
            await crearVenta(empresaActivaId, {
                claveIdempotencia: clave,
                items: lineas.map((l) => ({ producto: l.producto, cantidad: l.cantidad })),
                invitacion: true,
            });
            onOcupado?.(false);
            avisar('Invitación registrada', { destacado: `${formatoPrecio.format(total)} a precio de lista` });
            onVendida();
        } catch (err) {
            onError?.(err.message);
            setEnviando(false);
            setConfirmando(false);
            onOcupado?.(false);
        }
    };

    return (
        <button
            type="button" className={`btn-sec btn-invitar${confirmando ? ' btn-invitar--confirmar' : ''}`}
            onClick={invitar} disabled={deshabilitado || enviando}
            onBlur={() => !enviando && setConfirmando(false)}
        >
            {enviando ? 'Invitando…' : confirmando ? '¿Confirmás? Queda en $0' : '🎁 Invitar'}
        </button>
    );
}
