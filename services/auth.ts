
import { AuthCredentials, SignupCredentials, User, Tenant, TenantId } from '../types.ts';
import { supabase } from './supabase.ts';

export const TENANTS: Tenant[] = [
  { id: 'buzz', name: 'Buzz Café', type: 'Cafe & Fast Food', themeColor: 'orange' },
  { id: 'hnt', name: 'Hunger N Thirst', type: 'Cafe, Chaat & Tiffins', themeColor: 'emerald' },
];

const DEMO_USER: User = {
    id: 'demo-owner-1',
    email: 'demo@verve.com',
    name: 'Demo Owner',
    role: 'owner',
    tenantId: 'buzz',
    token: 'demo-token-123'
};

const DEMO_USER_HNT: User = {
    id: 'demo-owner-hnt',
    email: 'hnt@verve.com',
    name: 'HnT Owner',
    role: 'owner',
    tenantId: 'hnt',
    token: 'demo-token-hnt'
};

export const authService = {
  login: async ({ email, password }: AuthCredentials): Promise<User> => {
    try {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (!data.user) throw new Error('No user data returned');
        localStorage.removeItem('verve_demo_session');
        return mapSupabaseUser(data.user);
    } catch (error: any) {
        // Fallback for Demo Users in Local/Offline Mode
        if (password === 'password') {
            if (email.trim().toLowerCase() === 'demo@verve.com') {
                localStorage.setItem('verve_demo_session', JSON.stringify(DEMO_USER));
                return DEMO_USER;
            }
            if (email.trim().toLowerCase() === 'hnt@verve.com') {
                localStorage.setItem('verve_demo_session', JSON.stringify(DEMO_USER_HNT));
                return DEMO_USER_HNT;
            }
        }
        throw error;
    }
  },

  signup: async ({ email, password, name, role, tenantId, organizationName }: SignupCredentials): Promise<User> => {
    // Dynamically determine the redirect URL based on the current window location
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
    
    const { data, error } = await supabase.auth.signUp({ 
        email, 
        password, 
        options: { 
            data: { name, role, tenantId, organizationName },
            emailRedirectTo: redirectTo
        } 
    });
    
    if (error) throw error;
    if (!data.user) throw new Error('No user created');
    return mapSupabaseUser(data.user);
  },

  logout: async () => {
    localStorage.removeItem('verve_demo_session');
    localStorage.removeItem('verve_mock_session');
    localStorage.removeItem('verve_last_view');
    try {
        await supabase.auth.signOut();
    } catch (e) {
        // Ignore network errors during logout
    }
  },

  getCurrentSession: async (): Promise<User | null> => {
    try {
        const demoSession = localStorage.getItem('verve_demo_session');
        if (demoSession) return JSON.parse(demoSession) as User;
        
        const { data, error } = await supabase.auth.getSession();
        if (error || !data.session?.user) return null;
        return mapSupabaseUser(data.session.user);
    } catch (e) { 
        console.warn("Session check failed", e);
        return null; 
    }
  },

  getTenantDetails: (tenantId: TenantId): Tenant | undefined => TENANTS.find(t => t.id === tenantId)
};

const mapSupabaseUser = (sbUser: any): User => {
    const metadata = sbUser.user_metadata || {};
    return {
        id: sbUser.id,
        email: sbUser.email,
        name: metadata.name || sbUser.email?.split('@')[0] || 'User',
        role: metadata.role || 'counter',
        tenantId: metadata.tenantId || 'buzz',
        organizationName: metadata.organizationName, // Capture the dynamic name
        token: sbUser.access_token
    };
};
