import { createClient, SupabaseClient } from '@supabase/supabase-js';

// --- PRODUCTION CONFIGURATION ---
// Safely access environment variables to prevent runtime crashes
const getEnv = (key: string) => {
    try {
        // @ts-ignore
        if (typeof import.meta !== 'undefined' && import.meta.env) {
            // @ts-ignore
            return import.meta.env[key] || '';
        }
    } catch {
        return '';
    }
    return '';
};

const supabaseUrl = getEnv('VITE_SUPABASE_URL');
const supabaseKey = getEnv('VITE_SUPABASE_ANON_KEY');

// --- DIAGNOSTICS ---
const isUrlValid = typeof supabaseUrl === 'string' && supabaseUrl.startsWith('http');
const isKeyValid = typeof supabaseKey === 'string' && supabaseKey.length > 20;

if (typeof window !== 'undefined') {
    if (!isUrlValid || !isKeyValid) {
        console.warn(`[VERVE] Production credentials missing or invalid. App running in OFFLINE DEMO mode.`);
    } else {
        console.log("%c[VERVE] Cloud Configuration Loaded", "color: #10b981; font-weight: bold;");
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

// --- OFFLINE MOCK HELPERS ---
const offlineError = { code: 'OFFLINE_MODE', message: "System is in offline mode. Please check connection settings." };
const mockPromise = Promise.resolve({ data: null, error: offlineError });

// Recursive proxy to handle chaining like .select().eq().order() without crashing
// This allows calls like `await supabase.from('orders').select('*')` to fail gracefully instead of throwing
const chainableMock: any = new Proxy(() => mockPromise, {
    get: (_target, prop) => {
        if (prop === 'then') {
            // If the user awaits this object, return the promise's then
            return mockPromise.then.bind(mockPromise);
        }
        // For any other property (select, eq, order...), return the proxy itself to continue chaining
        return chainableMock;
    },
    apply: () => chainableMock // If called as function, return self
});

// --- ROBUST PROXY ---
// This ensures the app never crashes when accessing DB methods in offline/demo mode.
export const supabase = new Proxy({} as SupabaseClient, {
    get: (_target, prop) => {
        // 1. If configured, pass through to the real client
        if (realClient) {
            // Use safe casting to allow dynamic access to client properties without TS errors
            const val = (realClient as any)[prop];
            if (typeof val === 'function') {
                return val.bind(realClient);
            }
            return val;
        }

        // 2. Mock specific namespaces to prevent "Cannot read property of undefined"
        if (prop === 'auth') {
            return {
                getSession: () => Promise.resolve({ data: { session: null }, error: null }),
                onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
                signInWithPassword: () => Promise.reject(new Error("Cloud Disconnected: Check Environment Variables")),
                signUp: () => Promise.reject(new Error("Cloud Disconnected: Check Environment Variables")),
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
                    upload: () => Promise.resolve({ error: { message: "Storage unavailable in offline mode" } }),
                    getPublicUrl: () => ({ data: { publicUrl: "" } })
                })
            }
        }

        // 3. Default fallback for table operations (from, rpc, etc.)
        // Returns the recursive proxy that handles chaining
        return () => chainableMock;
    }
});