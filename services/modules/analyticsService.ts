
import { supabase } from '../supabase.ts';
import { TenantId } from '../../types.ts';

export interface DashboardMetrics {
    revenue: number;
    ordersCount: number;
    avgTicket: number;
    topItems: { name: string; quantity: number; revenue: number }[];
    hourlyTraffic: { hour: string; orders: number; sales: number }[];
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

    const { data: orders, error } = await supabase
        .from('orders')
        .select('id, total, items, timestamp, status, order_source, order_type')
        .eq('tenant_id', tenantId)
        .gte('timestamp', startTime.getTime())
        .neq('status', 'cancelled')
        .neq('status', 'refunded');

    if (error || !orders) return { revenue: 0, ordersCount: 0, avgTicket: 0, topItems: [], hourlyTraffic: [], categorySplit: [], sourceSplit: [], typeSplit: [] };

    const revenue = orders.reduce((sum, o) => sum + o.total, 0);
    const itemMap: Record<string, { qty: number; rev: number }> = {};
    const catMap: Record<string, number> = {};
    const hourMap: Record<number, { orders: number; sales: number }> = {};
    const sourceMap: Record<string, number> = {};
    const typeMap: Record<string, number> = {};

    for (let i = 9; i <= 23; i++) hourMap[i] = { orders: 0, sales: 0 };

    orders.forEach(o => {
        const hour = new Date(o.timestamp).getHours();
        if (hourMap[hour]) { hourMap[hour].orders += 1; hourMap[hour].sales += o.total; }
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
        hourlyTraffic: Object.entries(hourMap).map(([h, stats]) => ({ hour: `${h}:00`, orders: stats.orders, sales: stats.sales })),
        categorySplit: Object.entries(catMap).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value),
        sourceSplit: Object.entries(sourceMap).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value),
        typeSplit: Object.entries(typeMap).map(([name, value]) => ({ name, value })).sort((a,b) => b.value - a.value)
    };
};
