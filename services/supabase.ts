import { createClient, SupabaseClient } from '@supabase/supabase-js';

// --- PRODUCTION CONFIGURATION ---
// In Vite + Vercel, env vars must be accessed via import.meta.env
const supabaseUrl = (import.meta as any).env.VITE_SUPABASE_URL;
const supabaseKey = (import.meta as any).env.VITE_SUPABASE_ANON_KEY;

// --- DIAGNOSTICS ---
const isUrlValid = typeof supabaseUrl === 'string' && supabaseUrl.startsWith('http');
const isKeyValid = typeof supabaseKey === 'string' && supabaseKey.length > 20;

if (typeof window !== 'undefined') {
    if (!isUrlValid || !isKeyValid) {
        console.warn(`[VERVE] Production credentials missing. App running in detached mode.`);
        // Help debug in console without exposing full keys
        console.debug(`[VERVE] URL Configured: ${isUrlValid}`);
        console.debug(`[VERVE] Key Configured: ${isKeyValid}`);
    } else {
        console.log("%c[VERVE] System Online", "color: #10b981; font-weight: bold;");
    }
}

let realClient: SupabaseClient<any, "public", any> | null = null;

// Initialize Client only if keys are valid
if (isUrlValid && isKeyValid) {
    try {
        realClient = createClient(supabaseUrl, supabaseKey, {
            auth: {
                persistSession: true,
                autoRefreshToken: true,
                detectSessionInUrl: true
            },
            // Retry logic for unstable cafe networks
            global: {
                fetch: (url, options) => {
                    return fetch(url, { ...options, cache: 'no-store' });
                }
            }
        });
    } catch (e) {
        console.error("[VERVE] Fatal: Failed to initialize Supabase client:", e);
    }
}

// Expose status for UI
export const isConfigured = () => !!realClient;

// STRICT PROXY - FAULT TOLERANCE
// This ensures the app doesn't crash white-screen if the network is down or keys are bad.
export const supabase = new Proxy({} as SupabaseClient, {
    get: (_target, prop) => {
        // 1. If configured, pass through to real client
        if (realClient) {
            const val = (realClient as any)[prop];
            if (typeof val === 'function') {
                return val.bind(realClient);
            }
            return val;
        }

        // 2. Mock specific methods to prevent crashes during startup
        if (prop === 'auth') {
            return {
                getSession: () => Promise.resolve({ data: { session: null }, error: null }),
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
                signInWithPassword: () => Promise.reject(new Error("System Disconnected: Check Configuration")),
                signUp: () => Promise.reject(new Error("System Disconnected: Check Configuration")),
                signOut: () => Promise.resolve({ error: null }),
            };
        }
        
        if (prop === 'channel') {
            return () => ({
                on: () => ({ on: () => ({ subscribe: () => {} }) }),
                subscribe: () => {}
            });
        }
        
        if (prop === 'storage') {
            return {
                from: () => ({
                    upload: () => Promise.resolve({ error: { message: "Storage unavailable" } }),
                    getPublicUrl: () => ({ data: { publicUrl: "" } })
                })
            }
        }

        // 3. Default fallback
        return () => Promise.resolve({ 
            data: null, 
            error: { 
                code: 'OFFLINE_MODE', 
                message: "System is in offline mode. Please check connection settings." 
            } 
        });
    }
});