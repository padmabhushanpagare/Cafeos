import { Customer, TenantId } from '../../types';
import { supabase } from '../supabase';
import { Cache } from '../../utils/cache';

const CUST_CACHE_KEY = (tenantId: string) => `customers_${tenantId}`;

export const getCustomers = async (tenantId: TenantId): Promise<Customer[]> => {
    const cached = Cache.get<Customer[]>(CUST_CACHE_KEY(tenantId));
    if (cached) return cached;

    const { data, error } = await supabase.from('customers').select('*').eq('tenant_id', tenantId);
    
    if (error) {
        // Silently fail in offline/demo mode
        if (error.code !== 'OFFLINE_MODE') console.error("API Error (getCustomers):", error.message);
        return [];
    }
    const customers = (data || []).map((c: any) => ({
        id: c.id,
        tenantId: c.tenant_id,
        name: c.name,
        phone: c.phone,
        totalVisits: c.total_visits,
        totalSpent: c.total_spent,
        lastVisit: parseInt(c.last_visit),
        loyaltyPoints: c.loyalty_points || 0
    }));

    Cache.set(CUST_CACHE_KEY(tenantId), customers, 300); // 5 min cache
    return customers;
};

export const addCustomer = async (customer: Customer): Promise<Customer> => {
    const dbCust = {
        id: customer.id,
        tenant_id: customer.tenantId,
        name: customer.name,
        phone: customer.phone,
        total_visits: 0,
        total_spent: 0,
        last_visit: Date.now(),
        loyalty_points: 0
    };
    
    const { error } = await supabase.from('customers').insert(dbCust);
    
    // OFFLINE MODE: Return local fallback if cloud fails
    if (error) {
        if (error.code === 'OFFLINE_MODE' || error.code === '42P01') {
            return { ...customer, loyaltyPoints: 0 };
        }
        console.error("API Error (addCustomer):", error.message);
        throw error;
    }

    Cache.remove(CUST_CACHE_KEY(customer.tenantId));
    return { ...customer, loyaltyPoints: 0 };
};

export const deleteAllCustomers = async (tenantId: TenantId): Promise<void> => {
    // 1. Unlink orders first
    await supabase.from('orders').update({ customer_id: null }).eq('tenant_id', tenantId).not('customer_id', 'is', null);

    // 2. Delete customers
    const { error } = await supabase.from('customers').delete().eq('tenant_id', tenantId);
    if (error && error.code !== 'OFFLINE_MODE' && error.code !== '42P01') throw error;
    
    Cache.remove(CUST_CACHE_KEY(tenantId));
};