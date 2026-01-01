
import { supabase } from '../supabase.ts';
import { TenantId } from '../../types.ts';

export interface DashboardMetrics {
    revenue: number;
    ordersCount: number;
    avgTicket: number;
    topItems: { name: string; quantity: number; revenue: number }[];
    weeklySales: { day: string; revenue: number }[];
    categorySplit: { name: string; value: number }[];
    sourceSplit: { name: string; value: number }[];
    typeSplit: { name: string; value: number }[];
}

export const getDashboardMetrics = async (tenantId: TenantId, range: 'today' | 'week' | 'month' = 'today'): Promise<DashboardMetrics> => {
    const now = new Date();
    let startTime = new Date();
    if (range === 'today') startTime.setHours(0, 0, 0, 0);
    else if (range === 'week') startTime.setDate(now.getDate() - 7);
    else startTime.setDate(now.getDate() - 30);

    // 1. Fetch Key Stats & Top Items (Raw fetch still required for specifics until further RPC optimization)
    // We optimize by selecting only needed fields
    const { data: orders, error } = await supabase
        .from('orders')
        .select('total, items, status, order_source, order_type')
        .eq('tenant_id', tenantId)
        .gte('timestamp', startTime.getTime())
        .neq('status', 'cancelled')
        .neq('status', 'refunded');

    // 2. Fetch Chart Data via RPC (Server-Side Aggregation)
    let weeklySales: { day: string; revenue: number }[] = [];
    try {
        const { data: chartData, error: chartError } = await supabase.rpc('get_weekly_sales', { p_tenant_id: tenantId });
        if (!chartError && chartData) {
            weeklySales = chartData;
        }
    } catch (e) {
        console.warn("RPC get_weekly_sales failed (likely missing function), falling back to empty chart.");
    }

    if (error || !orders) return { revenue: 0, ordersCount: 0, avgTicket: 0, topItems: [], weeklySales: [], categorySplit: [], sourceSplit: [], typeSplit: [] };

    const revenue = orders.reduce((sum, o) => sum + o.total, 0);
    const itemMap: Record<string, { qty: number; rev: number }> = {};
    const catMap: Record<string, number> = {};
    const sourceMap: Record<string, number> = {};
    const typeMap: Record<string, number> = {};

    orders.forEach(o => {
        sourceMap[o.order_source || 'direct'] = (sourceMap[o.order_source || 'direct'] || 0) + o.total;
        typeMap[o.order_type || 'dine-in'] = (typeMap[o.order_type || 'dine-in'] || 0) + o.total;
        (o.items as any[]).forEach(item => {
            const total = (item.price || 0) * (item.quantity || 1);
            if (!itemMap[item.name]) itemMap[item.name] = { qty: 0, rev: 0 };
            itemMap[item.name].qty += (item.quantity || 1);
            itemMap[item.name].rev += total;
            catMap[item.category || 'other'] = (catMap[item.category || 'other'] || 0) + total;
        });
    });

    return {
        revenue,
        ordersCount: orders.length,
        avgTicket: orders.length > 0 ? revenue / orders.length : 0,
        topItems: Object.entries(itemMap).map(([name, stats]) => ({ name, quantity: stats.qty, revenue: stats.rev })).sort((a,b) => b.quantity - a.quantity).slice(0, 5),
        weeklySales, // From RPC
        categorySplit: Object.entries(catMap).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value),
        sourceSplit: Object.entries(sourceMap).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value),
        typeSplit: Object.entries(typeMap).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value)
    };
};

export const getRawReportData = async (tenantId: TenantId, startDate: Date, endDate: Date) => {
    const start = startDate.getTime();
    const end = endDate.getTime();

    // Fetch Orders
    const { data: orders } = await supabase
        .from('orders')
        .select('*')
        .eq('tenant_id', tenantId)
        .gte('timestamp', start)
        .lte('timestamp', end)
        .order('timestamp', { ascending: false });

    // Fetch Inventory
    const { data: inventory } = await supabase
        .from('inventory')
        .select('*')
        .eq('tenant_id', tenantId);

    return {
        orders: orders || [],
        inventory: inventory || []
    };
};
