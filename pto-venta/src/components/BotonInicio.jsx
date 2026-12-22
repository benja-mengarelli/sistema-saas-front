import { useNavigate } from 'react-router-dom';

// Vuelve al inicio (dashboard). Ícono de casa para no confundirlo con las otras flechas.
export default function BotonInicio({ onClick }) {
    const navigate = useNavigate();
    return (
        <button type="button" className="btn-sec btn-inicio" onClick={onClick ?? (() => navigate('/dashboard'))}
            aria-label="Ir al inicio" title="Inicio">
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor"
                strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
            </svg>
        </button>
    );
}
