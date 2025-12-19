
import { Shift, TenantId, User, Expense } from '../../types';
import { supabase } from '../supabase';
import { logger } from '../../utils/logger';

export const getActiveShift = async (tenantId: TenantId): Promise<Shift | null> => {
    try {
        const { data, error } = await supabase
            .from('shifts')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('status', 'open')
            .single();

        if (error) {
             if (error.code === 'PGRST116') return null;
             // Suppress missing table error
             if (error.code === '42P01' || error.message?.includes('Could not find the table')) return null;
             logger.warn("SHIFT", "Error fetching active shift", error.message);
             return null;
        }
        
        return mapDbShift(data);
    } catch (e) {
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
        // 1. Fetch Orders
        const { data: orders, error: orderError } = await supabase
            .from('orders')
            .select('total, payment_method, status')
            .eq('tenant_id', tenantId)
            .gte('timestamp', startTime)
            .lte('timestamp', endTime)
            .neq('status', 'cancelled')
            .neq('status', 'refunded');

        // 2. Fetch Expenses (if shiftId provided)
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
            if (orderError.code === '42P01' || orderError.message?.includes('Could not find the table')) {
                return { cashSales: 0, totalSales: 0, orderCount: 0, expectedCash: openingFloat, totalExpenses: 0 };
            }
            console.warn("[VERVE] Shift Stats fetch error:", orderError.message);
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
        console.error("Shift Stats Exception", e);
        return { cashSales: 0, totalSales: 0, orderCount: 0, expectedCash: openingFloat, totalExpenses: 0 };
    }
};

export const startShift = async (tenantId: TenantId, user: User, openingFloat: number): Promise<Shift> => {
    const shift: any = {
        tenant_id: tenantId,
        opened_by: user.name,
        start_time: Date.now(),
        opening_float: openingFloat,
        status: 'open',
        cash_sales: 0
    };

    try {
        const { data, error } = await supabase.from('shifts').insert(shift).select().single();
        if (error) {
            if (error.code === '42P01' || error.message?.includes('Could not find the table')) {
                console.warn("[VERVE] Shifts table missing. Starting local session.");
                return {
                    id: 'local-shift-' + Date.now(),
                    tenantId,
                    openedBy: user.name,
                    startTime: Date.now(),
                    openingFloat,
                    cashSales: 0,
                    expectedCash: openingFloat,
                    status: 'open'
                };
            }
            logger.error("SHIFT", "Failed to start shift", error);
            throw error;
        }
        return mapDbShift(data);
    } catch (e: any) {
        if (!e.id) throw e;
        throw e;
    }
};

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
        // Fallback for missing table
        if (error.code === '42P01' || error.message?.includes('Could not find the table')) {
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

export const endShift = async (shiftId: string, actualCash: number, notes: string): Promise<Shift> => {
    const endTime = Date.now();
    
    if (shiftId.startsWith('local-shift-')) {
         return {
            id: shiftId,
            tenantId: 'buzz',
            openedBy: 'Local User',
            startTime: parseInt(shiftId.split('-')[2]),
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

    try {
        const { data: currentShift } = await supabase.from('shifts').select('*').eq('id', shiftId).single();
        if (!currentShift) throw new Error("Shift not found");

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
        
        return {
            ...mapDbShift(data),
            totalSales: stats.totalSales,
            orderCount: stats.orderCount,
            totalExpenses: stats.totalExpenses
        };
    } catch (e) {
        throw e;
    }
};

const mapDbShift = (s: any): Shift => ({
    id: s.id,
    tenantId: s.tenant_id,
    openedBy: s.opened_by,
    startTime: s.start_time,
    endTime: s.end_time,
    openingFloat: s.opening_float,
    cashSales: s.cash_sales,
    expectedCash: s.expected_cash,
    actualCash: s.actual_cash,
    variance: s.variance,
    status: s.status,
    notes: s.notes
});
