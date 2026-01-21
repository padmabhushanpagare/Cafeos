
import { AuthCredentials, SignupCredentials, User, Tenant, TenantId } from '../types.ts';
import { supabase } from './supabase.ts';

// Static tenant definitions for UI theming only.
// The actual ID comes from the DB employees table.
export const TENANTS: Tenant[] = [
  { id: 'buzz', name: 'Buzz Café', type: 'Cafe & Fast Food', themeColor: 'orange' },
  { 
    id: 'hnt', 
    name: 'Hunger N Thirst', 
    type: 'Cafe, Chaat & Tiffins', 
    themeColor: 'emerald',
    subOutlets: [
        {
            id: 'hnt_main',
            name: 'HNT Cafe',
            categories: ['coffee', 'tea', 'pastry', 'food', 'chinese', 'pizza', 'burger', 'chaat', 'tobacco', 'beverage'],
            themeColor: 'emerald'
        },
        {
            id: 'mmb',
            name: "Mom's Meal Box",
            categories: ['meal-box', 'beverage', 'pastry'], // Categories allowed for this brand
            receiptHeader: "MOM'S MEAL BOX",
            receiptSubHeader: "(Powered by HNT)",
            themeColor: 'rose'
        }
    ]
  },
];

export const authService = {
  login: async ({ email, password }: AuthCredentials): Promise<User> => {
    // 1. Authenticate with Supabase Auth
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.user) throw new Error('No user data returned');

    // 2. Resolve Tenant & Role from Employees Table (The Source of Truth)
    // We look for the employee record linked to this user_id
    const { data: employeeRecord, error: empError } = await supabase
        .from('employees')
        .select('tenant_id, role, name')
        .eq('user_id', data.user.id)
        .single();

    if (empError || !employeeRecord) {
        throw new Error("Account exists but no employee record found. Please contact support.");
    }

    // 3. Construct User Object
    return {
        id: data.user.id,
        email: data.user.email,
        name: employeeRecord.name,
        role: employeeRecord.role as any,
        tenantId: employeeRecord.tenant_id, // UUID from DB
        token: data.session?.access_token
    };
  },

  signup: async ({ email, password, name, workspaceName, role }: SignupCredentials) => {
    // 1. Just create the Auth User.
    // The SQL Trigger `handle_new_user` will automatically:
    // - Generate a new tenant_id (using workspaceName)
    // - Create the 'Owner' employee record linked to this user
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
    
    const { data, error } = await supabase.auth.signUp({ 
        email, 
        password, 
        options: { 
            data: { name, workspaceName, role: role || 'owner' }, // Passed to trigger via raw_user_meta_data
            emailRedirectTo: redirectTo
        } 
    });
    
    if (error) throw error;
    return data;
  },

  logout: async () => {
    localStorage.removeItem('verve_last_view');
    try {
        await supabase.auth.signOut();
    } catch (e) {
        // Ignore network errors during logout
    }
  },

  getCurrentSession: async (): Promise<User | null> => {
    try {
        const { data: { session }, error } = await supabase.auth.getSession();
        if (error || !session?.user) return null;

        // Re-verify employee status on reload
        const { data: employeeRecord } = await supabase
            .from('employees')
            .select('tenant_id, role, name')
            .eq('user_id', session.user.id)
            .single();

        if (!employeeRecord) return null;

        return {
            id: session.user.id,
            email: session.user.email,
            name: employeeRecord.name,
            role: employeeRecord.role as any,
            tenantId: employeeRecord.tenant_id,
            token: session.access_token
        };
    } catch (e) { 
        return null; 
    }
  },

  getTenantDetails: (tenantId: TenantId): Tenant => {
      // Dynamic Tenant ID handling (UUIDs)
      const staticTenant = TENANTS.find(t => t.id === tenantId);
      if (staticTenant) return staticTenant;

      // Return generic wrapper for DB tenants
      // In a real app, this would be fetched from the 'tenants' table
      return {
          id: tenantId,
          name: 'My Workspace', // Default display name until fetched
          type: 'Generic',
          themeColor: 'indigo'
      };
  }
};
