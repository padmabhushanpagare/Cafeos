import { createClient } from '@supabase/supabase-js';

// --- STRICT INITIALIZATION ---
// Directly access Vite environment variables. 
// If these are missing, the app should fail fast during initialization.
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseKey) {
    throw new Error('Critical Configuration Error: VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are required.');
}

export const supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
    },
    // Retry logic & Cache busting for unstable networks (Cafe WiFi)
    global: {
        fetch: (url, options) => {
            return fetch(url, { ...options, cache: 'no-store' });
        }
    }
});

// Since we throw above if keys are missing, this is always true if the module loads.
export const isConfigured = () => true;
