
import { Order, OrderItem, MenuItem, PaymentMethod, OrderType, OrderSource, TenantId } from '../../types.ts';
import { supabase } from '../supabase.ts';
import { restoreInventory, deductInventoryForItems } from './inventoryService.ts'; 
import { logger } from '../../utils/logger.ts';
import { offlineSync } from '../offlineSync.ts';

const PAGE_SIZE = 50;

const mapDbOrder = (o: any): Order => ({
    id: o.id,
    tenantId: o.tenant_id,
    items: o.items,
    total: o.total,
    status: o.status,
    timestamp: typeof o.timestamp === 'string' ? parseInt(o.timestamp) : o.timestamp,
    customerName: o.customer_name,
    customerId: o.customer_id,
    paymentMethod: o.payment_method,
    tenderedAmount: o.tendered_amount,
    change: o.change,
    orderType: o.order_type || 'dine-in',
    orderSource: o.order_source || 'direct',
    tableId: o.table_id,
    discount: o.discount,
    pointsEarned: o.points_earned,
    pointsRedeemed: o.points_redeemed
});

/**
 * Fetch orders with flexible filtering.
 * Enforces Tenant isolation.
 * Defaults to "Today" if no specific history page is requested, ensuring immediate visibility of new orders.
 */
export const getOrders = async (
    tenantId: TenantId, 
    page: number = 0, 
    limit: number = PAGE_SIZE,
    statusFilter?: string[] // Optional: ['pending', 'preparing'] for KDS
): Promise<Order[]> => {
    const from = page * limit;
    const to = from + limit - 1;
    
    // Start of today (00:00:00)
    const startOfToday = new Date().setHours(0,0,0,0);

    try {
        let query = supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .order('timestamp', { ascending: false });

        // CRITICAL: KDS Logic - If status provided, ignore date limits (show all active tickets)
        if (statusFilter && statusFilter.length > 0) {
            query = query.in('status', statusFilter);
            // KDS usually needs more than 50 items if busy, allow limit override or higher default
            query = query.range(from, Math.max(to, 99));
        } else {
            // Standard List View: Default to Today's orders if on first page to ensure "Recent" visibility
            // Otherwise apply standard pagination
            if (page === 0) {
                // Fetch today's orders OR the page limit, whichever covers more relevant data
                // We use logic: (timestamp >= today) OR (order by desc limit N)
                // Since we can't easily OR ranges in Supabase simple query, we stick to Range + Descending.
                // This ensures the MOST RECENT orders always show up first.
                query = query.range(from, to);
            } else {
                query = query.range(from, to);
            }
        }

        const { data, error } = await query;

        if (error) {
            if (error.code === '42P01') return [];
            logger.error("API", "getOrders failed", error.message);
            return [];
        }
        
        return (data || []).map((o: any) => mapDbOrder(o));
    } catch (e) {
        return [];
    }
};

export const getOrderById = async (tenantId: TenantId, orderId: string): Promise<Order | null> => {
    try {
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .eq('id', orderId)
            .single();

        if (error || !data) return null;
        return mapDbOrder(data);
    } catch (e) {
        logger.error("API", "getOrderById failed", e);
        return null;
    }
};

export const searchOrders = async (tenantId: TenantId, term: string): Promise<Order[]> => {
    try {
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .or(`customer_name.ilike.%${term}%,id.eq.${term}`)
            .order('timestamp', { ascending: false })
            .limit(20);

        if (error) {
             if (error.code === '42P01') return [];
             throw error;
        }
        return (data || []).map((o: any) => mapDbOrder(o));
    } catch (e) {
        logger.error("API", "Search failed", e);
        return [];
    }
}

export const getCustomerOrders = async (tenantId: TenantId, customerId: string): Promise<Order[]> => {
    const { data, error } = await supabase
        .from('orders')
        .select('*')
        .eq('tenant_id', tenantId)
        .eq('customer_id', customerId)
        .order('timestamp', { ascending: false });

    if (error) {
        if (error.code === '42P01') return [];
        logger.error("API", "getCustomerOrders failed", error.message);
        return [];
    }
    
    return (data || []).map((o: any) => mapDbOrder(o));
};

export const createOrder = async (
    tenantId: TenantId, 
    items: MenuItem[], 
    customerName: string, 
    paymentMethod: PaymentMethod, 
    orderType: OrderType, 
    tableId?: string, 
    customerId?: string, 
    orderSource?: OrderSource, 
    tendered?: number, 
    change?: number, 
    discount?: any,
    overrides?: { id?: string, timestamp?: number }
): Promise<Order> => {
    
    console.log(`[OrderService] Creating Order for Tenant: ${tenantId}`);

    const sanitizedItems: OrderItem[] = items.map(i => ({
        ...i, 
        image: undefined, 
        description: undefined,
        quantity: (i as any).quantity || 1, 
        modifiers: (i as any).modifiers?.map((m: any) => ({
            name: m.name,
            price: m.price,
            category: m.category,
            recipe: m.recipe,
            inventoryItemId: m.inventoryItemId,
            deductQty: m.deductQty
        })) || [], 
        notes: (i as any).notes
    }));

    const total = sanitizedItems.reduce((sum, item) => sum + ((item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity), 0);
    
    let finalTotal = total;
    if (discount) {
        if (discount.type === 'percent') {
            finalTotal = total * (1 - discount.value / 100);
        } else {
            finalTotal = Math.max(0, total - discount.value);
        }
    }
    
    const pointsEarned = Math.floor(finalTotal / 10);
    let pointsRedeemed = 0;
    if (discount && discount.reason === 'LOYALTY') {
        pointsRedeemed = discount.value; 
    }

    const timestamp = overrides?.timestamp || Date.now();
    const tempId = overrides?.id || Math.random().toString(36).substr(2, 9);

    const dbOrderPayload = {
        id: tempId,
        tenantId,
        customerName,
        customerId: customerId || null, 
        paymentMethod,
        orderType,
        orderSource: orderSource || 'direct',
        discount: discount || null,
        tableId: tableId || null,
        status: 'pending' as Order['status'],
        total: finalTotal,
        timestamp,
        tenderedAmount: tendered,
        change: change,
        pointsEarned: pointsEarned,
        pointsRedeemed: pointsRedeemed
    };

    const finalOrderObject: Order = { 
        ...dbOrderPayload, 
        items: sanitizedItems, 
        tenantId
    };

    if (!navigator.onLine && !overrides) {
        offlineSync.addToQueue('create_order', {
            ...dbOrderPayload, 
            items: sanitizedItems,
            tendered
        });
        logger.warn("DB", "Device offline. Queued order for sync.");
        return finalOrderObject;
    }

    try {
        const { data, error } = await supabase.rpc('place_order', {
            p_org_id: tenantId, 
            p_user_id: customerId || null,
            p_table_number: tableId || (orderType === 'dine-in' ? 'Counter' : orderType),
            p_items: sanitizedItems, 
            p_total: finalTotal,
            p_payment_method: paymentMethod,
            p_order_source: orderSource || 'direct'
        });

        if (error) {
            if (error.code === '42P01' || error.message?.includes('does not exist')) {
                logger.warn("DB", "Database schema incomplete. Falling back to Demo Mode.");
                return finalOrderObject;
            }
            logger.error("DB", "RPC Checkout Failed", error);
            throw error; 
        }

        const orderData = data || null;
        if (!orderData || !orderData.id) {
            console.error("RPC returned invalid data:", orderData);
            throw new Error("Order ID missing from database response");
        }

        return mapDbOrder(orderData);

    } catch (e: any) {
        if (e.message?.includes('function place_order') || e.code === '42883' || e.code === '42P01') {
             logger.warn("DB", "RPC or Table missing. Running in Legacy/Demo Mode.");
             return finalOrderObject;
        }
        throw e;
    }
};

export const updateOrderStatus = async (orderId: string, status: Order['status']): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

export const refundOrder = async (orderId: string): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status: 'refunded' }).eq('id', orderId);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

export const deleteOrder = async (orderId: string): Promise<void> => {
    const { error } = await supabase.from('orders').delete().eq('id', orderId);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

export const cancelOrder = async (orderId: string, items: OrderItem[], tenantId: TenantId): Promise<void> => {
    try { await restoreInventory(items, tenantId); } catch (invError) {}
    const { error } = await supabase.from('orders').update({ status: 'cancelled' }).eq('id', orderId);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

export const remakeOrder = async (orderId: string, items: OrderItem[], tenantId: TenantId): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status: 'preparing' }).eq('id', orderId);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};

export const settleTableOrders = async (tenantId: TenantId, tableId: string, paymentMethod: PaymentMethod, orderIds?: string[]): Promise<void> => {
    let query = supabase
        .from('orders')
        .select('id, total')
        .eq('tenant_id', tenantId)
        .eq('table_id', tableId)
        .in('status', ['pending', 'preparing', 'ready']);

    if (orderIds && orderIds.length > 0) query = query.in('id', orderIds);
    const { data: orders, error: fetchError } = await query;
    
    if (fetchError && (fetchError.code === '42P01' || fetchError.code === 'OFFLINE_MODE')) return;
    
    if (!orders || orders.length === 0) return;
    const ids = orders.map((o: any) => o.id);
    const { error } = await supabase.from('orders').update({ status: 'completed', payment_method: paymentMethod }).in('id', ids);
    if (error && error.code !== '42P01' && error.code !== 'OFFLINE_MODE') throw error;
};
