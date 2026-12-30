import { formatoPrecio } from '../../utils/formato';
import { TITULARES } from '../../utils/titulares';

const $ = (n) => formatoPrecio.format(n || 0);

// Rendición por dueño: qué plata le entró a cada uno, por qué medio,
// qué descuentos se hicieron sobre lo suyo y qué se invitó.
export default function Rendicion({ titulares }) {
    if (!titulares) return null;
    return (
        <div className="rendicion">
            {TITULARES.map((t) => {
                const r = titulares[t.id];
                return (
                    <section key={t.id} className={`rendicion__parte rendicion__parte--${t.id.toLowerCase()}`}>
                        <h4>{t.label}</h4>
                        <div className="resumen-fila"><span>Efectivo</span><strong>{$(r.efectivo)}</strong></div>
                        <div className="resumen-fila"><span>Transferencia</span><strong>{$(r.transferencia)}</strong></div>
                        {r.tarjeta > 0 && <div className="resumen-fila"><span>Tarjeta</span><strong>{$(r.tarjeta)}</strong></div>}
                        <div className="resumen-fila resumen-fila--total"><span>Total cobrado</span><span>{$(r.cobrado)}</span></div>
                        {r.descuentos > 0 && (
                            <div className="resumen-fila"><span>Descuentos</span><span className="dif--menos">−{$(r.descuentos)}</span></div>
                        )}
                        {r.recargos > 0 && (
                            <div className="resumen-fila"><span>Recargos</span><span className="dif--mas">+{$(r.recargos)}</span></div>
                        )}
                        {r.retirado != null && (
                            <div className="resumen-fila"><span>Retiró en efectivo</span><strong>{$(r.retirado)}</strong></div>
                        )}
                        {r.invitado > 0 && (
                            <div className="resumen-fila"><span>Invitado (precio de lista)</span><span className="dif--cero">{$(r.invitado)}</span></div>
                        )}
                    </section>
                );
            })}
        </div>
    );
}
