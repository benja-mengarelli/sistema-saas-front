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
    const [errorEmpresas, setErrorEmpresas] = useState(null);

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
    const consultarMiembros = (uid) => supabase
        .from('miembros')
        .select('rol, empresa:empresa_id ( id, nombre, slug )')
        .eq('user_id', uid).eq('activo', true);

    const cargarEmpresas = useCallback(async (uid) => {
        // Al recargar, la sesión puede estar renovando su token: si la consulta falla
        // o vuelve vacía, se espera a la sesión y se reintenta antes de creer que
        // la cuenta no tiene empresas (si no, se mostraría "crear empresa" por error).
        let data = null;
        let error = null;
        for (let intento = 0; intento < 3; intento++) {
            if (intento > 0) {
                await new Promise((r) => setTimeout(r, 600 * intento));
                await supabase.auth.getSession();
            }
            ({ data, error } = await consultarMiembros(uid));
            if (!error && data.length > 0) break;
        }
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
        setErrorEmpresas(null);
        cargarEmpresas(user.id)
            // Un error NO es "no tenés empresas": se muestra el error con Reintentar
            .catch((e) => { console.error('Error al cargar empresas:', e); if (vigente) setErrorEmpresas(e.message || 'No se pudieron cargar tus empresas'); })
            .finally(() => { if (vigente) setEmpresasListas(true); });
        return () => { vigente = false; };
    }, [user, sesionLista, cargarEmpresas]);

    const cambiarEmpresaActiva = (empresaId) => {
        if (user) localStorage.setItem(claveEmpresa(user.id), empresaId);
        setEmpresaActivaId(empresaId);
    };

    const recargarEmpresas = async () => {
        if (!user) return [];
        setErrorEmpresas(null);
        try {
            return await cargarEmpresas(user.id);
        } catch (e) {
            setErrorEmpresas(e.message || 'No se pudieron cargar tus empresas');
            return [];
        }
    };

    const login = async (email, pass) => {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pass });
        if (error) {
            throw new Error(/invalid login credentials/i.test(error.message)
                ? 'Mail o contraseña incorrectos'
                : error.message);
        }
    };

    // Recupero de contraseña: Supabase manda un mail con un link a /restablecer
    const recuperarClave = async (email) => {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
            redirectTo: `${window.location.origin}/restablecer`,
        });
        if (error) throw new Error(/rate limit/i.test(error.message)
            ? 'Se pidieron demasiados mails. Probá de nuevo en un rato.'
            : error.message);
    };

    const cambiarClave = async (pass) => {
        const { error } = await supabase.auth.updateUser({ password: pass });
        if (error) throw new Error(/different from the old/i.test(error.message)
            ? 'La contraseña nueva tiene que ser distinta de la anterior'
            : error.message);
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
                errorEmpresas,
                cargando,
                login,
                logout,
                recuperarClave,
                cambiarClave,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
};

export const useAuth = () => useContext(AuthContext);
