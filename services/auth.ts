
import { AuthCredentials, SignupCredentials, User, Tenant, TenantId } from '../types';
import { supabase } from './supabase';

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

export const authService = {
  login: async ({ email, password }: AuthCredentials): Promise<User> => {
    try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email,
          password,
        });

        if (error) throw error;
        if (!data.user) throw new Error('No user data returned');

        // Clear demo session if real login succeeds
        localStorage.removeItem('verve_demo_session');
        return mapSupabaseUser(data.user);

    } catch (error: any) {
        // --- BACKDOOR FOR DEMO ACCESS ---
        // If Supabase fails (invalid creds, email not verified, or network error),
        // allow the specific demo account to pass through locally.
        if (email.trim().toLowerCase() === 'demo@verve.com' && password === 'password') {
            console.warn("Verve OS: Using Local Demo Session (Bypassing Supabase)");
            localStorage.setItem('verve_demo_session', JSON.stringify(DEMO_USER));
            return DEMO_USER;
        }
        throw error;
    }
  },

  signup: async ({ email, password, name, role, tenantId }: SignupCredentials): Promise<User> => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          name,
          role,
          tenantId
        }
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
    await supabase.auth.signOut();
  },

  getCurrentSession: async (): Promise<User | null> => {
    // 1. Check for Local Demo Session first (specific button)
    const demoSession = localStorage.getItem('verve_demo_session');
    if (demoSession) {
        return JSON.parse(demoSession) as User;
    }

    // 2. Check Real/Mock Supabase Session
    try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error || !session?.user) return null;
        return mapSupabaseUser(session.user);
    } catch (e) {
        return null;
    }
  },

  getTenantDetails: (tenantId: TenantId): Tenant | undefined => {
      return TENANTS.find(t => t.id === tenantId);
  }
};

// Helper to transform Supabase User to App User
const mapSupabaseUser = (sbUser: any): User => {
    const metadata = sbUser.user_metadata || {};
    return {
        id: sbUser.id,
        email: sbUser.email,
        name: metadata.name || sbUser.email?.split('@')[0] || 'User',
        role: metadata.role || 'counter',
        tenantId: metadata.tenantId || 'buzz',
        token: sbUser.access_token
    };
};
