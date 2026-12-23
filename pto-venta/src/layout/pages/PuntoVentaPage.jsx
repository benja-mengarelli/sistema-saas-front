import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useOperador } from '../../context/OperadorContext';
import { useCaja } from '../../hooks/useCaja';
import { useProductos } from '../../hooks/useProductos';
import { useCarrito } from '../../hooks/useCarrito';
import { useCuentasCorrientes } from '../../hooks/useCuentasCorrientes';
import { stockDisponible } from '../../utils/stock';
import { nuevaClave } from '../../utils/id';
import { conPunteroFino } from '../../utils/dispositivo';
import BarraCaja from '../../components/pos/BarraCaja';
import GrillaProductos from '../../components/pos/GrillaProductos';
import CarritoPanel from '../../components/pos/CarritoPanel';
import CobrarForm from '../../components/pos/CobrarForm';
import CobroMixtoForm from '../../components/pos/CobroMixtoForm';
import { totalesPorTitular } from '../../utils/titulares';
import AgregarACCForm from '../../components/pos/AgregarACCForm';
import CuentasCorrientes from '../../components/pos/CuentasCorrientes';
import Modal from '../../components/Modal';
import PantallaCarga from '../PantallaCarga';
import VentasCaja from '../../components/pos/VentaCaja';
import BotonInicio from '../../components/BotonInicio';
import RolChip from '../../components/RolChip';

export default function PuntoVentaPage() {
    const { empresaActiva, empresaActivaId } = useAuth();
    const { operador, salir } = useOperador();
    const navigate = useNavigate();
    const { caja, resumen, primeraCarga: cargandoCaja, error: errorCaja, recargar: recargarCaja } = useCaja();
    const { productos, primeraCarga: cargandoProductos, error: errorProductos, recargar: recargarProductos } = useProductos();
    const { cuentas, mesas, cargando: cargandoCuentas, error: errorCuentas, recargar: recargarCuentas } = useCuentasCorrientes(empresaActivaId);

    const porId = useMemo(() => new Map(productos.map((p) => [p._id, p])), [productos]);
    const carrito = useCarrito(empresaActivaId, porId);

    const [modo, setModo] = useState('VENTA'); // 'VENTA' | 'CC'
    const [panelAbierto, setPanelAbierto] = useState(false);
    const [cobrando, setCobrando] = useState(false);
    const [agregandoCC, setAgregandoCC] = useState(false);
    const [ocupado, setOcupado] = useState(false);
    const [verVentas, setVerVentas] = useState(false);

    const claveRef = useRef(null);   // cobro: se conserva hasta que la venta se concreta
    const claveCCRef = useRef(null); // agregar a CC: ídem
    const buscadorRef = useRef(null);
    const [ultimoId, setUltimoId] = useState(null); // último producto agregado: lo mueven + y −

    const enCarrito = useMemo(() => new Map(carrito.lineas.map((l) => [l.producto, l.cantidad])), [carrito.lineas]);

    const puedeCobrar = Boolean(caja) && carrito.lineas.length > 0;
    const hayModal = cobrando || agregandoCC || verVentas;

    const disponible = (p) => stockDisponible(p, porId);

    // En PC el foco vuelve al buscador después de cada acción, para seguir tecleando
    const volverAlBuscador = (siempre = false) => {
        if (siempre || conPunteroFino()) requestAnimationFrame(() => buscadorRef.current?.focus());
    };

    const agregarAlCarrito = (p, cantidad = 1) => {
        carrito.agregar(p._id, disponible(p), cantidad);
        setUltimoId(p._id);
    };
    const ultimaLinea = () =>
        carrito.lineas.find((l) => l.producto === ultimoId) ?? carrito.lineas.at(-1);
    const sumarUltimo = () => { const l = ultimaLinea(); if (l) agregarAlCarrito(l.p); };
    const restarUltimo = () => { const l = ultimaLinea(); if (l) carrito.restar(l.producto); };

    const abrirCobro = () => {
        if (!puedeCobrar) return;
        claveRef.current ??= nuevaClave();
        setCobrando(true);
    };
    const cerrarCobro = () => { setOcupado(false); setCobrando(false); volverAlBuscador(); };
    const alVender = () => {
        claveRef.current = null;
        carrito.vaciar();
        setUltimoId(null);
        setPanelAbierto(false);
        cerrarCobro(); // el resultado (y el vuelto) se muestra en un aviso, sin pantalla intermedia
        recargarCaja(); // el stock no se recarga: la venta ya devolvió los stocks que cambiaron
    };

    const abrirAgregarCC = () => {
        if (!puedeCobrar) return;
        claveCCRef.current ??= nuevaClave();
        setAgregandoCC(true);
    };
    const cerrarAgregarCC = () => { setOcupado(false); setAgregandoCC(false); volverAlBuscador(); };
    const alAgregarCC = () => {
        claveCCRef.current = null;
        carrito.vaciar();
        setUltimoId(null);
        setPanelAbierto(false);
        recargarCuentas(); // el stock ya llegó actualizado con la respuesta
        cerrarAgregarCC();
    };

    // Atajos globales del punto de venta. Se apagan mientras hay un modal abierto
    // (también los de la barra de caja o de cuentas corrientes, que viven más abajo).
    // Sin dependencias a propósito: se vuelve a registrar en cada render con los valores al día.
    useEffect(() => {
        const alTeclear = (e) => {
            if (hayModal || document.querySelector('.modal-fondo')) return;
            const acciones = {
                F2: () => { setModo('VENTA'); volverAlBuscador(true); },
                F4: () => setModo((m) => (m === 'VENTA' ? 'CC' : 'VENTA')),
                F8: () => modo === 'VENTA' && abrirAgregarCC(),
                F12: () => modo === 'VENTA' && abrirCobro(),
            };
            if (!acciones[e.key]) return;
            e.preventDefault();
            acciones[e.key]();
        };
        window.addEventListener('keydown', alTeclear);
        return () => window.removeEventListener('keydown', alTeclear);
    });

    if (cargandoCaja || cargandoProductos) return <PantallaCarga />;

    const hayError = errorCaja || errorProductos;
    const teclado = conPunteroFino();
    const totales = totalesPorTitular(carrito.lineas);

    return (
        <div className="pantalla">
            <header className="pantalla__cabecera">
                <div className="cabecera__izq">
                    <BotonInicio onClick={() => navigate('/dashboard')} />
                    <div>
                        <h1>Punto de venta</h1>
                        <p>{empresaActiva?.nombre || empresaActiva?.id}</p>
                    </div>
                </div>
                {operador && (
                    <button type="button" className="btn-sec operador-chip" onClick={salir} title="Cambiar operador">
                        👤 {operador.nombre} <RolChip rol={operador.rol} />
                    </button>
                )}
                <div className="modo" role="group" aria-label="Modo">
                    <button type="button" className={`modo__btn modo__btn--venta${modo === 'VENTA' ? ' modo__btn--on' : ''}`}
                        aria-pressed={modo === 'VENTA'} onClick={() => setModo('VENTA')}>
                        Venta {teclado && <kbd>F2</kbd>}
                    </button>
                    <button type="button" className={`modo__btn modo__btn--cc${modo === 'CC' ? ' modo__btn--on' : ''}`}
                        aria-pressed={modo === 'CC'} onClick={() => setModo('CC')}>
                        Cuentas y mesas{cuentas.length > 0 && ` (${cuentas.length})`} {teclado && <kbd>F4</kbd>}
                    </button>
                </div>
            </header>

            {hayError && (
                <p className="error-msg">
                    {hayError}{' '}
                    <button type="button" className="btn-sec" onClick={() => { recargarCaja(); recargarProductos(); }}>Reintentar</button>
                </p>
            )}

            {/* Sin caja: el aviso va arriba porque bloquea el cobro. Con caja abierta, "Cerrar caja" queda abajo. */}
            {!errorCaja && !caja && <BarraCaja caja={caja} resumen={resumen} onCambio={recargarCaja} />}

            {modo === 'VENTA' ? (
                <>
                    <div className="pv">
                        <section>
                            <GrillaProductos
                                productos={productos}
                                disponible={disponible}
                                enCarrito={enCarrito}
                                onAgregar={agregarAlCarrito}
                                buscadorRef={buscadorRef}
                                onEnterVacio={abrirCobro}
                                onSumarUltimo={sumarUltimo}
                                onRestarUltimo={restarUltimo}
                            />
                        </section>

                        <aside className={`pv__carrito${panelAbierto ? ' pv__carrito--abierto' : ''}`}>
                            <CarritoPanel
                                lineas={carrito.lineas}
                                total={carrito.total}
                                cantidadTotal={carrito.cantidadTotal}
                                abierto={panelAbierto}
                                hayCaja={Boolean(caja)}
                                disponible={disponible}
                                onSumar={(p) => agregarAlCarrito(p)}
                                onRestar={carrito.restar}
                                onQuitar={carrito.quitar}
                                onVaciar={carrito.vaciar}
                                onCobrar={abrirCobro}
                                onAgregarCC={abrirAgregarCC}
                                onAlternarPanel={() => setPanelAbierto((o) => !o)}
                                onVerVentas={() => setVerVentas(true)}
                                teclado={teclado}
                            />
                        </aside>
                    </div>

                    {/* Solo en celular (CSS): tocar afuera baja el carrito */}
                    {panelAbierto && <div className="pv-fondo" onClick={() => setPanelAbierto(false)} aria-hidden="true" />}
                </>
            ) : (
                <CuentasCorrientes
                    cuentas={cuentas}
                    mesas={mesas}
                    productos={productos}
                    porId={porId}
                    disponible={disponible}
                    cargando={cargandoCuentas}
                    error={errorCuentas}
                    onRecargar={recargarCuentas}
                    hayCaja={Boolean(caja)}
                    onCajaCambio={recargarCaja}
                />
            )}

            {!errorCaja && caja && <BarraCaja caja={caja} resumen={resumen} onCambio={recargarCaja} />}

            {cobrando && (
                <Modal titulo="Cobrar" ancho={totales.PRODUCTOS > 0 && totales.ALQUILERES > 0} cerrable={!ocupado} onCerrar={cerrarCobro}>
                    {totales.PRODUCTOS > 0 && totales.ALQUILERES > 0 ? (
                        // Productos y alquileres: un bloque de cobro por dueño
                        <CobroMixtoForm
                            lineas={carrito.lineas}
                            total={carrito.total}
                            totales={totales}
                            clave={claveRef.current}
                            onVendida={alVender}
                            onCancelar={cerrarCobro}
                            onOcupado={setOcupado}
                        />
                    ) : (
                        <CobrarForm
                            lineas={carrito.lineas}
                            total={carrito.total}
                            clave={claveRef.current}
                            onVendida={alVender}
                            onCancelar={cerrarCobro}
                            onOcupado={setOcupado}
                        />
                    )}
                </Modal>
            )}

            {agregandoCC && (
                <Modal titulo="Agregar a cuenta corriente" cerrable={!ocupado} onCerrar={cerrarAgregarCC}>
                    <AgregarACCForm
                        lineas={carrito.lineas}
                        total={carrito.total}
                        cuentas={cuentas}
                        clave={claveCCRef.current}
                        onAgregado={alAgregarCC}
                        onCancelar={cerrarAgregarCC}
                        onOcupado={setOcupado}
                    />
                </Modal>
            )}
            {verVentas && (
                <Modal
                    titulo="Ventas de la caja" ancho cerrable={!ocupado}
                    onCerrar={() => { setOcupado(false); setVerVentas(false); }}
                >
                    <VentasCaja onOcupado={setOcupado} onCambio={() => { recargarCaja(); recargarCuentas(); }} />
                </Modal>
            )}
        </div>
    );
}