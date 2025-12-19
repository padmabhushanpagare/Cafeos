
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
    timestamp: parseInt(o.timestamp),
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

export const getOrders = async (tenantId: TenantId, page: number = 0, limit: number = PAGE_SIZE): Promise<Order[]> => {
    const from = page * limit;
    const to = from + limit - 1;

    try {
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .order('timestamp', { ascending: false })
            .range(from, to);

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

export const searchOrders = async (tenantId: TenantId, term: string): Promise<Order[]> => {
    try {
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .or(`customer_name.ilike.%${term}%,id.eq.${term}`)
            .order('timestamp', { ascending: false })
            .limit(20);

        if (error) throw error;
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
    
    const orderItems: OrderItem[] = items.map(i => ({
        ...i, 
        quantity: (i as any).quantity || 1, 
        modifiers: (i as any).modifiers, 
        notes: (i as any).notes
    }));

    const total = orderItems.reduce((sum, item) => sum + ((item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity), 0);
    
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
    const id = overrides?.id || Math.random().toString(36).substr(2, 6);

    const dbOrderPayload = {
        id,
        tenantId,
        customerName,
        customerId: customerId || null, 
        paymentMethod,
        orderType,
        orderSource: orderSource || 'direct',
        discount: discount || null,
        tableId,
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
        items: orderItems, 
        tenantId
    };

    if (!navigator.onLine && !overrides) {
        offlineSync.addToQueue('create_order', {
            ...dbOrderPayload, 
            items: orderItems,
            tendered
        });
        return finalOrderObject;
    }

    try {
        logger.info("ORDER", "Attempting Atomic Transaction...", id);
        const { data, error: rpcError } = await supabase.rpc('create_order_transaction', {
            p_tenant_id: tenantId,
            p_order_data: dbOrderPayload,
            p_items: orderItems
        });

        if (rpcError) throw rpcError;
        logger.success("ORDER", "Transaction Complete", id);
        return finalOrderObject;

    } catch (error: any) {
        if (error.code === '42883' || error.code === 'PGRST202' || error.message?.includes('function')) {
            return createOrderLegacy(tenantId, orderItems, dbOrderPayload);
        }
        if (!overrides && (error.message?.includes('fetch') || error.message?.includes('network'))) {
             offlineSync.addToQueue('create_order', { ...dbOrderPayload, items: orderItems, tendered });
            return finalOrderObject;
        }
        throw error;
    }
};

const createOrderLegacy = async (tenantId: string, orderItems: OrderItem[], dbOrderPayload: any) => {
    const dbObject = {
        id: dbOrderPayload.id,
        tenant_id: tenantId,
        items: orderItems,
        total: dbOrderPayload.total,
        status: 'pending',
        timestamp: dbOrderPayload.timestamp,
        customer_name: dbOrderPayload.customerName,
        customer_id: dbOrderPayload.customerId,
        payment_method: dbOrderPayload.paymentMethod,
        order_type: dbOrderPayload.orderType,
        order_source: dbOrderPayload.orderSource,
        discount: dbOrderPayload.discount,
        table_id: dbOrderPayload.tableId,
        tendered_amount: dbOrderPayload.tenderedAmount,
        change: dbOrderPayload.change,
        points_earned: dbOrderPayload.pointsEarned,
        points_redeemed: dbOrderPayload.pointsRedeemed
    };

    const { error: orderError } = await supabase.from('orders').insert(dbObject);
    if (orderError) throw orderError;
    try {
        await deductInventoryForItems(orderItems, tenantId as TenantId);
    } catch (e) {}
    return { ...dbOrderPayload, items: orderItems };
}

export const updateOrderStatus = async (orderId: string, status: Order['status']): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId);
    if (error && error.code !== '42P01') throw error;
};

export const refundOrder = async (orderId: string): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status: 'refunded' }).eq('id', orderId);
    if (error && error.code !== '42P01') throw error;
};

export const deleteOrder = async (orderId: string): Promise<void> => {
    const { error } = await supabase.from('orders').delete().eq('id', orderId);
    if (error && error.code !== '42P01') throw error;
};

export const cancelOrder = async (orderId: string, items: OrderItem[], tenantId: TenantId): Promise<void> => {
    try { await restoreInventory(items, tenantId); } catch (invError) {}
    const { error } = await supabase.from('orders').update({ status: 'cancelled' }).eq('id', orderId);
    if (error && error.code !== '42P01') throw error;
};

export const remakeOrder = async (orderId: string, items: OrderItem[], tenantId: TenantId): Promise<void> => {
    await deductInventoryForItems(items, tenantId);
    const { error } = await supabase.from('orders').update({ status: 'preparing' }).eq('id', orderId);
    if (error && error.code !== '42P01') throw error;
};

export const settleTableOrders = async (tenantId: TenantId, tableId: string, paymentMethod: PaymentMethod, orderIds?: string[]): Promise<void> => {
    let query = supabase
        .from('orders')
        .select('id, total')
        .eq('tenant_id', tenantId)
        .eq('table_id', tableId)
        .in('status', ['pending', 'preparing', 'ready']);

    if (orderIds && orderIds.length > 0) query = query.in('id', orderIds);
    const { data: orders } = await query;
    if (!orders || orders.length === 0) return;
    const ids = orders.map((o: any) => o.id);
    const { error } = await supabase.from('orders').update({ status: 'completed', payment_method: paymentMethod }).in('id', ids);
    if (error) throw error;
};
