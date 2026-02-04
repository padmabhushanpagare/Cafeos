
import { Order, OrderItem, MenuItem, PaymentMethod, OrderType, OrderSource, TenantId } from '../../types.ts';
import { supabase } from '../supabase.ts';
import { restoreInventory, deductInventoryForItems } from './inventoryService.ts'; 
import { logger } from '../../utils/logger.ts';
import { offlineSync } from '../offlineSync.ts';

const PAGE_SIZE = 50;

const mapDbOrder = (o: any): Order => ({
    id: o.id,
    orderNumber: o.order_number,
    tenantId: o.tenant_id,
    userId: o.user_id,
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

export const getOrders = async (
    tenantId: TenantId, 
    page: number = 0, 
    limit: number = PAGE_SIZE,
    statusFilter?: string[]
): Promise<Order[]> => {
    const from = page * limit;
    const to = from + limit - 1;

    try {
        let query = supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .order('timestamp', { ascending: false });

        if (statusFilter && statusFilter.length > 0) {
            query = query.in('status', statusFilter);
            query = query.range(from, Math.max(to, 99)); 
        } else {
            query = query.range(from, to);
        }

        const { data, error } = await query;

        if (error) {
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
        return null;
    }
};

export const searchOrders = async (tenantId: TenantId, term: string): Promise<Order[]> => {
    try {
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .eq('tenant_id', tenantId)
            .or(`customer_name.ilike.%${term}%,order_number.ilike.%${term}%,id.eq.${term}`)
            .order('timestamp', { ascending: false })
            .limit(20);

        if (error) throw error;
        return (data || []).map((o: any) => mapDbOrder(o));
    } catch (e) {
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

    if (error) return [];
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
    shiftId?: string, 
    overrides?: { id?: string, timestamp?: number }
): Promise<Order> => {
    
    // 1. Get current user for attribution
    const { data: { user } } = await supabase.auth.getUser();

    // SANITIZATION:
    // If item.isCustom is true, we force ID to be NULL to satisfy the Foreign Key constraint
    const sanitizedItems: OrderItem[] = items.map(i => {
        const isCustom = (i as any).isCustom;
        return {
            ...i, 
            id: isCustom ? null as any : i.id, // FORCE NULL ID for Custom Items
            image: undefined, 
            description: undefined,
            quantity: (i as any).quantity || 1, 
            modifiers: (i as any).modifiers || [], 
            notes: (i as any).notes,
            // Preserve recipe for logic
            recipe: i.recipe,
            modifierGroups: i.modifierGroups
        };
    });

    const total = sanitizedItems.reduce((sum, item) => sum + ((item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity), 0);
    
    let finalTotal = total;
    if (discount) {
        if (discount.type === 'percent') {
            finalTotal = total * (1 - discount.value / 100);
        } else {
            finalTotal = Math.max(0, total - discount.value);
        }
    }
    
    const pointsEarned = customerId ? Math.floor(finalTotal / 10) : 0;
    const pointsRedeemed = (discount?.reason === 'Loyalty Redemption') ? discount.value : 0; 

    const timestamp = overrides?.timestamp || Date.now();
    const tempId = overrides?.id || "ord-" + Math.random().toString(36).substr(2, 9);

    if (!navigator.onLine && !overrides) {
        offlineSync.addToQueue('create_order', {
            id: tempId, tenantId, items: items, customerName, paymentMethod, orderType, tableId, customerId, orderSource, tendered, change, discount, shiftId, timestamp
        });
        return {
            id: tempId, tenantId, userId: user?.id, items: sanitizedItems, total: finalTotal, status: 'pending', timestamp, customerName, customerId, paymentMethod, orderType, orderSource, tableId, discount, tenderedAmount: tendered, change
        };
    }

    try {
        console.log('🚀 Sending Order Payload:', { items: sanitizedItems.length, total: finalTotal, method: paymentMethod });
        
        // Use v2 to avoid ambiguity with older function definitions in user's DB
        const { data, error } = await supabase.rpc('place_order_v2', {
            p_org_id: tenantId, 
            p_user_id: user?.id || null, 
            p_table_number: tableId || (orderType === 'dine-in' ? 'Counter' : orderType),
            p_items: sanitizedItems, 
            p_total: finalTotal,
            p_payment_method: paymentMethod,
            p_order_source: orderSource || 'direct',
            p_shift_id: shiftId || null
        });

        if (error) {
            console.error("X RPC Error:", error);
            throw new Error(`Order Failed: ${error.message}`);
        }

        const rawId = data?.order_id;
        const readableId = data?.order_number;
        
        if (!rawId) { 
            throw new Error('Order placed, but no ID was returned from the database.'); 
        }

        // --- UPDATE ORDER WITH EXTRA FIELDS ---
        // Since place_order_v2 RPC might not accept discount/tendered params yet, we do a quick update
        // This is safe because the order is created.
        if (discount || tendered !== undefined || change !== undefined) {
             await supabase.from('orders').update({
                 discount: discount,
                 tendered_amount: tendered,
                 change: change,
                 customer_id: customerId,
                 points_earned: pointsEarned,
                 points_redeemed: pointsRedeemed
             }).eq('id', rawId);
        }

        // --- CRITICAL: INVENTORY DEDUCTION ---
        // Awaiting this ensures we catch errors and log them.
        try {
            await deductInventoryForItems(sanitizedItems, tenantId);
            console.log("Inventory Deduction Completed.");
        } catch(invErr) {
            console.error("Inventory Deduction Failed (Order still placed):", invErr);
        }

        // --- POST-PROCESSING: CUSTOMER CRM UPDATE ---
        if (customerId) {
            const { data: cust } = await supabase.from('customers').select('total_visits, total_spent, loyalty_points').eq('id', customerId).single();
            
            if (cust) {
                const newVisits = (cust.total_visits || 0) + 1;
                const newSpent = (cust.total_spent || 0) + finalTotal;
                const newPoints = Math.max(0, (cust.loyalty_points || 0) + pointsEarned - pointsRedeemed);

                await supabase.from('customers').update({
                    total_visits: newVisits,
                    total_spent: newSpent,
                    loyalty_points: newPoints,
                    last_visit: Date.now() 
                }).eq('id', customerId);
            }
        }

        return { 
            id: rawId,
            orderNumber: readableId,
            tenantId,
            userId: user?.id,
            items: sanitizedItems,
            total: finalTotal,
            status: 'pending',
            timestamp: Date.now(),
            customerName,
            customerId,
            paymentMethod,
            tenderedAmount: tendered,
            change,
            orderType,
            orderSource: orderSource || 'direct',
            tableId,
            discount,
            pointsEarned,
            pointsRedeemed
        };

    } catch (e: any) {
        console.error('Order Service Failed:', e.message);
        throw e;
    }
};

export const updateOrderStatus = async (orderId: string, status: Order['status']): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status }).eq('id', orderId);
    if (error) throw error;
};

export const refundOrder = async (orderId: string): Promise<void> => {
    const { error } = await supabase.from('orders').update({ status: 'refunded' }).eq('id', orderId);
    if (error) throw error;
};

export const deleteOrder = async (orderId: string): Promise<void> => {
    const { error } = await supabase.from('orders').delete().eq('id', orderId);
    if (error) throw error;
};

export const cancelOrder = async (orderId: string, items: OrderItem[], tenantId: TenantId, restoreStock: boolean = true): Promise<void> => {
    if (restoreStock) {
        try { await restoreInventory(items, tenantId); } catch (invError) { logger.warn("Inventory", "Failed to restore stock", invError); }
    }
    const { error } = await supabase.from('orders').update({ status: 'cancelled' }).eq('id', orderId);
    if (error) throw error;
};

export const remakeOrder = async (orderId: string, items: OrderItem[], tenantId: TenantId): Promise<void> => {
    try { await deductInventoryForItems(items, tenantId); } catch (e) {}
    
    const { error } = await supabase.from('orders').update({ status: 'preparing' }).eq('id', orderId);
    if (error) throw error;
};

export const settleTableOrders = async (tenantId: TenantId, tableId: string, paymentMethod: PaymentMethod, orderIds?: string[]): Promise<void> => {
    let query = supabase.from('orders').update({ status: 'completed', payment_method: paymentMethod })
        .eq('tenant_id', tenantId).eq('table_id', tableId).in('status', ['pending', 'preparing', 'ready']);
    
    if (orderIds && orderIds.length > 0) query = query.in('id', orderIds);
    await query;
};
