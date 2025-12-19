
import { supabase } from '../supabase';
import { TenantId } from '../../types';

export interface DashboardMetrics {
    revenue: number;
    ordersCount: number;
    avgTicket: number;
    topItems: { name: string; quantity: number; revenue: number }[];
    hourlyTraffic: { hour: string; orders: number; sales: number }[];
    categorySplit: { name: string; value: number }[];
    sourceSplit: { name: string; value: number }[]; // NEW
    typeSplit: { name: string; value: number }[];   // NEW
}

export const getDashboardMetrics = async (tenantId: TenantId, range: 'today' | 'week' | 'month' = 'today'): Promise<DashboardMetrics> => {
    // Determine Time Range
    const now = new Date();
    let startTime = new Date();
    
    if (range === 'today') {
        startTime.setHours(0, 0, 0, 0);
    } else if (range === 'week') {
        startTime.setDate(now.getDate() - 7);
    } else {
        startTime.setDate(now.getDate() - 30);
    }

    // Fetch Orders for the range (fetching only needed fields to save bandwidth)
    const { data: orders, error } = await supabase
        .from('orders')
        .select('id, total, items, timestamp, status, order_source, order_type')
        .eq('tenant_id', tenantId)
        .gte('timestamp', startTime.getTime())
        .neq('status', 'cancelled')
        .neq('status', 'refunded');

    if (error || !orders) {
        console.error("Analytics Error", error);
        return { revenue: 0, ordersCount: 0, avgTicket: 0, topItems: [], hourlyTraffic: [], categorySplit: [], sourceSplit: [], typeSplit: [] };
    }

    // 1. Basic Financials
    const revenue = orders.reduce((sum, o) => sum + o.total, 0);
    const ordersCount = orders.length;
    const avgTicket = ordersCount > 0 ? revenue / ordersCount : 0;

    // 2. Aggregations
    const itemMap: Record<string, { qty: number; rev: number }> = {};
    const catMap: Record<string, number> = {};
    const hourMap: Record<number, { orders: number; sales: number }> = {};
    const sourceMap: Record<string, number> = {};
    const typeMap: Record<string, number> = {};

    // Initialize Hours (9 AM to 11 PM)
    for (let i = 9; i <= 23; i++) {
        hourMap[i] = { orders: 0, sales: 0 };
    }

    orders.forEach(o => {
        // Hourly Traffic
        const date = new Date(o.timestamp);
        const hour = date.getHours();
        if (hourMap[hour]) {
            hourMap[hour].orders += 1;
            hourMap[hour].sales += o.total;
        }

        // Source Split
        const source = o.order_source || 'direct';
        sourceMap[source] = (sourceMap[source] || 0) + o.total;

        // Type Split
        const type = o.order_type || 'dine-in';
        typeMap[type] = (typeMap[type] || 0) + o.total;

        // Items & Categories
        // Note: 'items' is a JSONB column.
        const items = o.items as any[];
        items.forEach(item => {
            const qty = item.quantity || 1;
            const price = item.price || 0;
            const totalItemPrice = price * qty; // simplified

            // Item Rank
            if (!itemMap[item.name]) itemMap[item.name] = { qty: 0, rev: 0 };
            itemMap[item.name].qty += qty;
            itemMap[item.name].rev += totalItemPrice;

            // Category Rank
            const cat = item.category || 'other';
            catMap[cat] = (catMap[cat] || 0) + totalItemPrice;
        });
    });

    // 3. Format Output
    const topItems = Object.entries(itemMap)
        .map(([name, stats]) => ({ name, quantity: stats.qty, revenue: stats.rev }))
        .sort((a, b) => b.quantity - a.quantity)
        .slice(0, 5);

    const categorySplit = Object.entries(catMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);

    const sourceSplit = Object.entries(sourceMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);

    const typeSplit = Object.entries(typeMap)
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value);

    const hourlyTraffic = Object.entries(hourMap)
        .map(([h, stats]) => ({ hour: `${h}:00`, orders: stats.orders, sales: stats.sales }));

    return {
        revenue,
        ordersCount,
        avgTicket,
        topItems,
        hourlyTraffic,
        categorySplit,
        sourceSplit,
        typeSplit
    };
};
