import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { supabase } from '../config/supabase';

// ---------------------------------------------------------------------------
// Sesión de la CUENTA (la del local, ej. caja-club-telefono@...).
// Supabase Auth guarda la sesión en el navegador y la renueva sola.
// Las empresas de la cuenta salen de la tabla miembros (con RLS: cada cuenta
// solo ve sus propias filas).
// ---------------------------------------------------------------------------

const AuthContext = createContext();

const claveEmpresa = (uid) => `empresaActiva:${uid}`;

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [empresas, setEmpresas] = useState([]);
    const [empresaActivaId, setEmpresaActivaId] = useState(null);
    const [sesionLista, setSesionLista] = useState(false);
    const [empresasListas, setEmpresasListas] = useState(false);

    // 1) Escuchar la sesión. Ojo: dentro de onAuthStateChange no se hacen consultas
    //    a Supabase (puede trabarse); solo se guarda el usuario y el efecto 2 hace el resto.
    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setUser(data.session?.user ?? null);
            setSesionLista(true);
        });
        const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => {
            setUser((previo) => {
                const nuevo = sesion?.user ?? null;
                // Mismo usuario (ej. renovación del token): no se cambia el objeto, así no se recarga todo
                return previo?.id === nuevo?.id ? previo : nuevo;
            });
        });
        return () => data.subscription.unsubscribe();
    }, []);

    // 2) Con un usuario, leer sus empresas
    const cargarEmpresas = useCallback(async (uid) => {
        const { data, error } = await supabase
            .from('miembros')
            .select('rol, empresa:empresa_id ( id, nombre, slug )')
            .eq('user_id', uid).eq('activo', true);
        if (error) throw error;
        const lista = data
            .filter((m) => m.empresa)
            .map((m) => ({ id: m.empresa.id, nombre: m.empresa.nombre, slug: m.empresa.slug, rol: m.rol }))
            .sort((a, b) => a.nombre.localeCompare(b.nombre));
        setEmpresas(lista);
        // Recordar la última empresa elegida en este dispositivo, si sigue siendo válida
        const guardada = localStorage.getItem(claveEmpresa(uid));
        setEmpresaActivaId((actual) => {
            const candidata = actual ?? guardada;
            return lista.some((e) => e.id === candidata) ? candidata : null;
        });
        return lista;
    }, []);

    useEffect(() => {
        if (!sesionLista) return;
        if (!user) {
            setEmpresas([]);
            setEmpresaActivaId(null);
            setEmpresasListas(true);
            return;
        }
        let vigente = true;
        setEmpresasListas(false);
        cargarEmpresas(user.id)
            .catch((e) => { console.error('Error al cargar empresas:', e); if (vigente) setEmpresas([]); })
            .finally(() => { if (vigente) setEmpresasListas(true); });
        return () => { vigente = false; };
    }, [user, sesionLista, cargarEmpresas]);

    const cambiarEmpresaActiva = (empresaId) => {
        if (user) localStorage.setItem(claveEmpresa(user.id), empresaId);
        setEmpresaActivaId(empresaId);
    };

    const recargarEmpresas = () => (user ? cargarEmpresas(user.id) : Promise.resolve([]));

    const login = async (email, pass) => {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (error) {
            throw new Error(/invalid login credentials/i.test(error.message)
                ? 'Mail o contraseña incorrectos'
                : error.message);
        }
    };

    // Al salir de la cuenta se olvidan también los turnos de operador de este dispositivo
    const logout = () => {
        Object.keys(localStorage).filter((k) => k.startsWith('turno:')).forEach((k) => localStorage.removeItem(k));
        return supabase.auth.signOut();
    };

    const empresaActiva = empresas.find((e) => e.id === empresaActivaId) || null;
    const cargando = !sesionLista || (Boolean(user) && !empresasListas);

    return (
        <AuthContext.Provider
            value={{
                user,
                // nombre para mostrar: el de los metadatos de la cuenta o el mail
                datos: user ? { nombre: user.user_metadata?.nombre || user.email } : null,
                empresas,
                empresaActivaId,
                empresaActiva,
                cambiarEmpresaActiva,
                recargarEmpresas,
                cargando,
                login,
                logout,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
