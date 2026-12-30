import { useRegisterSW } from 'virtual:pwa-register/react';

const CADA_MS = 15 * 60 * 1000; // cada cuánto se busca una versión nueva

/*
 * Cuando se publica una versión nueva (deploy en Vercel), el service worker la
 * descarga en segundo plano y queda esperando. Acá aparece una barra arriba que
 * avisa y pide recargar: la app nunca se recarga sola, así no corta una venta.
 */
export default function ActualizacionDisponible() {
    const { needRefresh: [hayNueva, setHayNueva], updateServiceWorker } = useRegisterSW({
        onRegisteredSW(url, registro) {
            if (!registro) return;
            const buscar = () => {
                if (navigator.onLine && document.visibilityState === 'visible') registro.update().catch(() => {});
            };
            // Busca cada tanto y cada vez que se vuelve a la app (PWA abierta todo el día)
            setInterval(buscar, CADA_MS);
            document.addEventListener('visibilitychange', buscar);
        },
    });

    if (!hayNueva) return null;

    return (
        <div className="actualizacion" role="status">
            <span>Hay una versión nueva de la app.</span>
            <button type="button" className="btn-prim btn-chico" onClick={() => updateServiceWorker(true)}>
                Actualizar ahora
            </button>
            <button type="button" className="btn-sec btn-chico" onClick={() => setHayNueva(false)} aria-label="Más tarde">
                Más tarde
            </button>
        </div>
    );
}
