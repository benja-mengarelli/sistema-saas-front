import { createClient } from '@supabase/supabase-js';

// Cliente único de Supabase para toda la app.
// La URL y la publishable key son públicas por diseño: lo que protege los datos
// son las reglas RLS y las funciones del lado de la base, no esconder estas dos.
// (La secret / service_role key NUNCA va en el front.)
const url = import.meta.env.VITE_SUPABASE_URL;
const clave = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!url || !clave) {
    throw new Error('Faltan VITE_SUPABASE_URL o VITE_SUPABASE_PUBLISHABLE_KEY en el .env');
}

export const supabase = createClient(url, clave, {
    auth: {
        persistSession: true,     // la sesión de la cuenta sobrevive a recargar la página
        autoRefreshToken: true,   // renueva el token solo, antes de que venza
    },
});
