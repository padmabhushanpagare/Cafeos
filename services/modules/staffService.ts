
import { Employee, TimeEntry, TenantId } from '../../types';
import { supabase } from '../supabase';
import { logger } from '../../utils/logger';

// --- EMPLOYEES ---

export const getEmployees = async (tenantId: TenantId): Promise<Employee[]> => {
    try {
        const { data, error } = await supabase.from('employees').select('*').eq('tenant_id', tenantId);
        
        if (error) {
            // Silently fail if table missing or fetch fails to avoid console noise
            // This is common on fresh installs or RLS restricted anon users
            return [];
        }

        return (data || []).map((e: any) => ({
            id: e.id,
            tenantId: e.tenant_id,
            name: e.name,
            role: e.role,
            pin: e.pin,
            hourlyRate: e.hourly_rate,
            isClockedIn: e.is_clocked_in,
            lastClockIn: e.last_clock_in ? parseInt(e.last_clock_in) : undefined
        }));
    } catch (e) {
        return [];
    }
};

export const addEmployee = async (employee: Omit<Employee, 'id'>): Promise<Employee> => {
    const dbEmp = {
        tenant_id: employee.tenantId,
        name: employee.name,
        role: employee.role,
        pin: employee.pin,
        hourly_rate: employee.hourlyRate,
        is_clocked_in: false,
        last_clock_in: null
    };

    const { data, error } = await supabase.from('employees').insert(dbEmp).select().single();
    if (error) {
        // Fallback for offline mode or missing table
        if (error.code === '42P01' || error.code === 'OFFLINE_MODE') {
             return { ...employee, id: 'local-' + Date.now(), isClockedIn: false };
        }
        throw error;
    }

    return {
        ...employee,
        id: data.id,
        isClockedIn: false
    };
};

export const updateEmployee = async (employee: Employee): Promise<void> => {
    const { error } = await supabase.from('employees').update({
        name: employee.name,
        role: employee.role,
        pin: employee.pin,
        hourly_rate: employee.hourlyRate
    }).eq('id', employee.id);
    
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

export const deleteEmployee = async (id: string): Promise<void> => {
    const { error } = await supabase.from('employees').delete().eq('id', id);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

// --- TIME CLOCK ---

export const clockIn = async (employee: Employee): Promise<void> => {
    const now = Date.now();
    const { error: entryError } = await supabase.from('time_entries').insert({
        tenant_id: employee.tenantId,
        employee_id: employee.id,
        employee_name: employee.name,
        clock_in: now
    });
    // Ignore offline/missing table errors to allow demo to function
    if (entryError && entryError.code !== '42P01' && entryError.code !== 'OFFLINE_MODE') throw entryError;

    const { error: empError } = await supabase.from('employees').update({
        is_clocked_in: true,
        last_clock_in: now
    }).eq('id', employee.id);
    if (empError && empError.code !== '42P01' && empError.code !== 'OFFLINE_MODE') throw empError;
};

export const clockOut = async (employee: Employee): Promise<void> => {
    const now = Date.now();
    const { data: activeEntry } = await supabase
        .from('time_entries')
        .select('*')
        .eq('employee_id', employee.id)
        .is('clock_out', null)
        .order('clock_in', { ascending: false })
        .limit(1)
        .single();

    if (activeEntry) {
        const start = parseInt(activeEntry.clock_in);
        const duration = (now - start) / 1000 / 60; // minutes
        const hours = duration / 60;
        const earned = hours * employee.hourlyRate;

        const { error: updateError } = await supabase.from('time_entries').update({
            clock_out: now,
            duration: Math.round(duration),
            earned: parseFloat(earned.toFixed(2))
        }).eq('id', activeEntry.id);
        
        if (updateError && updateError.code !== '42P01' && updateError.code !== 'OFFLINE_MODE') throw updateError;
    }

    const { error: empError } = await supabase.from('employees').update({
        is_clocked_in: false,
        last_clock_in: null
    }).eq('id', employee.id);
    if (empError && empError.code !== '42P01' && empError.code !== 'OFFLINE_MODE') throw empError;
};

export const getTimeEntries = async (tenantId: TenantId, startTs?: number, endTs?: number): Promise<TimeEntry[]> => {
    let query = supabase
        .from('time_entries')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('clock_in', { ascending: false });

    // Apply date filters if provided, otherwise default limit to avoid fetching entire history
    if (startTs && endTs) {
        query = query.gte('clock_in', startTs).lte('clock_in', endTs);
    } else {
        query = query.limit(100);
    }

    const { data, error } = await query;

    if (error) return [];

    return (data || []).map((t: any) => ({
        id: t.id,
        tenantId: t.tenant_id,
        employeeId: t.employee_id,
        employeeName: t.employee_name,
        clockIn: parseInt(t.clock_in),
        clockOut: t.clock_out ? parseInt(t.clock_out) : undefined,
        duration: t.duration,
        earned: t.earned
    }));
};
