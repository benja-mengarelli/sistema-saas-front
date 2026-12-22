export default function Tarjeta({ icono, imagen, label, tam, color, bloqueado = false, peligro = false, onClick }) {
    const clases = ['tarjeta', tam && `tarjeta--${tam}`, bloqueado && 'tarjeta--bloqueada', peligro && 'tarjeta--peligro']
        .filter(Boolean)
        .join(' ');

    return (
        <button type="button" className={clases} onClick={onClick} disabled={bloqueado} style={color ? { '--color': color } : undefined}>
            {imagen
                ? <img className="tarjeta__imagen" src={imagen} alt="" width="128" height="128" loading="lazy" />
                : <span className="tarjeta__icono" aria-hidden="true">{icono}</span>}
            <span>{label}</span>
            {bloqueado && <span className="tarjeta__candado" aria-label="Bloqueado">🔒</span>}
        </button>
    );
}
