
import { AuthCredentials, SignupCredentials, User, Tenant, TenantId } from '../types.ts';
import { supabase } from './supabase.ts';

// Static tenant definitions for UI theming only.
// The actual ID comes from the DB employees table.
export const TENANTS: Tenant[] = [
  { id: 'buzz', name: 'Buzz Café', type: 'Cafe & Fast Food', themeColor: 'orange' },
  { id: 'hnt', name: 'Hunger N Thirst', type: 'Cafe, Chaat & Tiffins', themeColor: 'emerald' },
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

  signup: async ({ email, password, name }: SignupCredentials): Promise<void> => {
    // 1. Just create the Auth User.
    // The SQL Trigger `handle_new_user` will automatically:
    // - Generate a new tenant_id
    // - Create the 'Owner' employee record linked to this user
    const redirectTo = typeof window !== 'undefined' ? `${window.location.origin}/` : undefined;
    
    const { error } = await supabase.auth.signUp({ 
        email, 
        password, 
        options: { 
            data: { name }, // Passed to trigger via raw_user_meta_data
            emailRedirectTo: redirectTo
        } 
    });
    
    if (error) throw error;
    // We don't return the user here because we want them to verify email or login explicitly
    // to trigger the employee fetch flow.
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
      // Since we are now using generated UUIDs, we create a display object.
      // In a full app, we would fetch the 'tenants' table details.
      // For now, we return a generic wrapper if not in the static list.
      const staticTenant = TENANTS.find(t => t.id === tenantId);
      if (staticTenant) return staticTenant;

      return {
          id: tenantId,
          name: 'My Workspace', // Default name for new tenants
          type: 'Generic',
          themeColor: 'indigo'
      };
  }
};
