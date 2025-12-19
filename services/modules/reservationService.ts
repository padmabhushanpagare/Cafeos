
import { Reservation, TenantId } from '../../types';
import { supabase } from '../supabase';

export const getReservations = async (tenantId: TenantId): Promise<Reservation[]> => {
    // Get reservations for the next 24 hours
    const now = Date.now();
    const tomorrow = now + 24 * 60 * 60 * 1000;
    
    try {
        const { data, error } = await supabase
            .from('reservations')
            .select('*')
            .eq('tenant_id', tenantId)
            .gte('time', now)
            .lte('time', tomorrow)
            .neq('status', 'cancelled')
            .order('time', { ascending: true });

        if (error) {
            // Fallback for missing table (42P01) or connection issues
            if (error.code === '42P01' || error.message?.includes('Could not find the table')) {
                // Silently return empty array for missing table to allow app to function in partial mode
                return [];
            }
            console.warn("API Warning (getReservations):", error.message);
            return [];
        }

        return (data || []).map((r: any) => ({
            id: r.id,
            tenantId: r.tenant_id,
            customerName: r.customer_name,
            phone: r.phone,
            tableId: r.table_id,
            guests: r.guests,
            time: parseInt(r.time),
            notes: r.notes,
            status: r.status
        }));
    } catch (e) {
        console.warn("[VERVE] Reservations fetch exception:", e);
        return [];
    }
};

export const addReservation = async (reservation: Omit<Reservation, 'id'>): Promise<Reservation> => {
    const dbRes = {
        tenant_id: reservation.tenantId,
        customer_name: reservation.customerName,
        phone: reservation.phone,
        table_id: reservation.tableId,
        guests: reservation.guests,
        time: reservation.time,
        notes: reservation.notes,
        status: reservation.status
    };

    try {
        const { data, error } = await supabase.from('reservations').insert(dbRes).select().single();
        
        // Handle missing table by returning mock
        if (error) {
            if (error.code === '42P01' || error.message?.includes('Could not find the table')) {
                console.warn("[VERVE] Reservations table missing. Using mock data for session.");
                return { ...reservation, id: 'local-' + Math.random().toString(36).substr(2, 9) };
            }
            throw error;
        }

        return {
            ...reservation,
            id: data.id
        };
    } catch (e) {
        // Return optimistic response so UI doesn't break
        return { ...reservation, id: 'local-' + Math.random().toString(36).substr(2, 9) };
    }
};

export const updateReservationStatus = async (id: string, status: Reservation['status']): Promise<void> => {
    try {
        // Skip update if it's a local-only reservation (from fallback above)
        if (id.startsWith('local-')) return;

        const { error } = await supabase.from('reservations').update({ status }).eq('id', id);
        if (error && (error.code === '42P01' || error.message?.includes('Could not find the table'))) {
            return;
        }
        if (error) throw error;
    } catch (e) {
        console.warn("[VERVE] Failed to update reservation status:", e);
    }
};
