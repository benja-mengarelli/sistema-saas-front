// Carga: un anillo sutil con el color de la app y, si se pasa, un texto corto
export default function PantallaCarga({ mensaje = 'Cargando…' }) {
    return (
        <div className="overlay-carga" role="status" aria-live="polite" aria-busy="true">
            <div className="carga">
                <span className="carga__anillo" aria-hidden="true" />
                <span>{mensaje}</span>
            </div>
        </div>
    );
}
