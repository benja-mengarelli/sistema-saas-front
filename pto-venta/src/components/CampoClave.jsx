import { useState } from 'react';

// Input de contraseña con botón para mostrarla u ocultarla
export default function CampoClave({ value, onChange, placeholder = 'Contraseña', autoComplete = 'current-password', ...resto }) {
    const [visible, setVisible] = useState(false);
    return (
        <div className="campo-clave">
            <input
                type={visible ? 'text' : 'password'} placeholder={placeholder} autoComplete={autoComplete}
                value={value} onChange={onChange} {...resto}
            />
            <button
                type="button" className="campo-clave__ojo" onClick={() => setVisible((v) => !v)}
                aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={visible}
            >
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor"
                    strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
                    <circle cx="12" cy="12" r="3" />
                    {visible && <path d="M3 3l18 18" />}
                </svg>
            </button>
        </div>
    );
}
