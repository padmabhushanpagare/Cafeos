
import { Shift, TenantId, User, Expense } from '../../types';
import { supabase } from '../supabase';
import { logger } from '../../utils/logger';

export const getActiveShift = async (tenantId: TenantId): Promise<Shift | null> => {
    // Legacy support or quick check
    return checkActiveShift(tenantId, '');
};

// NEW: Explicit hydration check with strict error handling
export const checkActiveShift = async (tenantId: TenantId, userId: string): Promise<Shift | null> => {
    try {
        if (!tenantId) return null;

        // Query for an open shift (where end_time is NULL). 
        const { data, error } = await supabase
            .from('shifts')
            .select('*')
            .eq('tenant_id', tenantId)
            .is('end_time', null) 
            .maybeSingle();

        if (error) {
             console.warn("Shift check DB error:", error.message);
             return null;
        }
        
        return data ? mapDbShift(data) : null;
    } catch (e) {
        console.warn("Shift check exception:", e);
        return null;
    }
};

export interface ShiftStats {
    cashSales: number;
    totalSales: number;
    orderCount: number;
    expectedCash: number;
    totalExpenses: number;
}

export const getShiftStats = async (tenantId: TenantId, startTime: number, openingFloat: number, endTime: number = Date.now(), shiftId?: string): Promise<ShiftStats> => {
    try {
        const { data: orders, error: orderError } = await supabase
            .from('orders')
            .select('total, payment_method, status')
            .eq('tenant_id', tenantId)
            .gte('timestamp', startTime)
            .lte('timestamp', endTime)
            .neq('status', 'cancelled')
            .neq('status', 'refunded');

        let totalExpenses = 0;
        if (shiftId) {
            const { data: expenses, error: expError } = await supabase
                .from('expenses')
                .select('amount')
                .eq('shift_id', shiftId);
            
            if (!expError && expenses) {
                totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
            }
        }

        if (orderError) {
            return { cashSales: 0, totalSales: 0, orderCount: 0, expectedCash: openingFloat, totalExpenses: 0 };
        }

        const validOrders = orders || [];
        const totalSales = validOrders.reduce((sum, o) => sum + o.total, 0);
        const cashSales = validOrders
            .filter((o: any) => o.payment_method === 'cash')
            .reduce((sum, o) => sum + o.total, 0);
        
        return {
            cashSales,
            totalSales,
            orderCount: validOrders.length,
            totalExpenses,
            expectedCash: openingFloat + cashSales - totalExpenses
        };

    } catch (e) {
        return { cashSales: 0, totalSales: 0, orderCount: 0, expectedCash: openingFloat, totalExpenses: 0 };
    }
};

export const startShift = async (tenantId: TenantId, user: User, openingFloat: number): Promise<Shift> => {
    const shiftPayload: any = {
        tenant_id: tenantId,
        opened_by: user.name,
        start_time: Date.now(),
        opening_float: openingFloat,
        status: 'open',
        cash_sales: 0,
        end_time: null // Explicitly null for new shifts
    };

    try {
        const { data, error } = await supabase.from('shifts').insert(shiftPayload).select().single();
        
        if (error) {
            if (error.code === '42P01' || error.message?.toLowerCase().includes('not found') || error.code === '42501') {
                logger.warn("SHIFT", "Cloud unavailable or forbidden, creating local session.");
                return createLocalShift(tenantId, user, openingFloat);
            }
            throw error;
        }

        if (!data) {
            logger.warn("SHIFT", "Insert succeeded but no data returned. Using fallback object.");
            return {
                id: 'db-' + Date.now(),
                tenantId,
                openedBy: user.name,
                startTime: shiftPayload.start_time,
                openingFloat,
                cashSales: 0,
                expectedCash: openingFloat,
                status: 'open'
            };
        }

        return mapDbShift(data);
    } catch (e: any) {
        if (e.message?.includes('fetch') || e.message?.includes('network')) {
            logger.warn("SHIFT", "Network failure, creating local session.");
            return createLocalShift(tenantId, user, openingFloat);
        }
        throw e;
    }
};

const createLocalShift = (tenantId: TenantId, user: User, openingFloat: number): Shift => ({
    id: 'local-shift-' + Date.now(),
    tenantId,
    openedBy: user.name,
    startTime: Date.now(),
    openingFloat,
    cashSales: 0,
    expectedCash: openingFloat,
    status: 'open'
});

export const addExpense = async (tenantId: TenantId, shiftId: string, amount: number, reason: string, category: string, userName: string): Promise<Expense> => {
    const expense = {
        tenant_id: tenantId,
        shift_id: shiftId,
        amount,
        reason,
        category,
        user_name: userName,
        timestamp: Date.now()
    };

    const { data, error } = await supabase.from('expenses').insert(expense).select().single();
    if (error) {
        if (error.code === '42P01' || error.message?.toLowerCase().includes('not found')) {
            return {
                id: 'local-exp-' + Date.now(),
                tenantId,
                shiftId,
                amount,
                reason,
                category: category as any,
                timestamp: Date.now(),
                userName
            };
        }
        throw error;
    }
    
    return {
        id: data.id,
        tenantId: data.tenant_id,
        shiftId: data.shift_id,
        amount: data.amount,
        reason: data.reason,
        category: data.category,
        timestamp: parseInt(data.timestamp),
        userName: data.user_name
    };
};

export const endShift = async (tenantId: TenantId, shiftId: string, actualCash: number, notes: string): Promise<Shift> => {
    const endTime = Date.now();
    
    // Handle Local / Offline Shift
    if (shiftId.startsWith('local-shift-')) {
         if (!tenantId) throw new Error("Tenant ID is required to close a local shift.");
         
         const startTime = parseInt(shiftId.split('-')[2]);
         
         return {
            id: shiftId,
            tenantId: tenantId, // Use passed ID, no hardcoding
            openedBy: 'Local User',
            startTime: isNaN(startTime) ? Date.now() : startTime,
            endTime,
            openingFloat: 0,
            cashSales: 0,
            expectedCash: 0,
            actualCash,
            variance: 0,
            status: 'closed',
            notes,
            totalSales: 0,
            orderCount: 0,
            totalExpenses: 0
         };
    }

    const { data: currentShift } = await supabase.from('shifts').select('*').eq('id', shiftId).single();
    if (!currentShift) throw new Error("Shift record not found in database.");

    const stats = await getShiftStats(
        currentShift.tenant_id, 
        currentShift.start_time, 
        currentShift.opening_float, 
        endTime,
        shiftId
    );

    const variance = actualCash - stats.expectedCash;

    const updateData = {
        end_time: endTime,
        actual_cash: actualCash,
        cash_sales: stats.cashSales,
        expected_cash: stats.expectedCash,
        variance: variance,
        status: 'closed',
        notes: notes
    };

    const { data, error } = await supabase.from('shifts').update(updateData).eq('id', shiftId).select().single();
    if (error) throw error;
    
    const mappedBase = data ? mapDbShift(data) : {
        id: shiftId,
        tenantId: currentShift.tenant_id,
        openedBy: currentShift.opened_by,
        startTime: parseInt(currentShift.start_time),
        endTime: endTime,
        openingFloat: currentShift.opening_float,
        cashSales: stats.cashSales,
        expectedCash: stats.expectedCash,
        actualCash,
        variance,
        status: 'closed' as const,
        notes
    };

    return {
        ...mappedBase,
        totalSales: stats.totalSales,
        orderCount: stats.orderCount,
        totalExpenses: stats.totalExpenses
    };
};

const mapDbShift = (s: any): Shift => {
    if (!s) throw new Error("Cannot map null shift data");
    return {
        id: s.id,
        tenantId: s.tenant_id,
        openedBy: s.opened_by,
        startTime: typeof s.start_time === 'string' ? parseInt(s.start_time) : s.start_time,
        endTime: s.end_time ? (typeof s.end_time === 'string' ? parseInt(s.end_time) : s.end_time) : undefined,
        openingFloat: s.opening_float,
        cashSales: s.cash_sales,
        expectedCash: s.expected_cash,
        actualCash: s.actual_cash,
        variance: s.variance,
        status: s.status,
        notes: s.notes
    };
};
