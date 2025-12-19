
import { InventoryItem, TenantId, OrderItem, InventoryLog } from '../../types.ts';
import { supabase } from '../supabase.ts';
import { logger } from '../../utils/logger.ts';
import { Cache } from '../../utils/cache.ts';

const INV_CACHE_KEY = (tenantId: string) => `inventory_${tenantId}`;

export const getInventory = async (tenantId: TenantId): Promise<InventoryItem[]> => {
    const cached = Cache.get<InventoryItem[]>(INV_CACHE_KEY(tenantId));
    if (cached) return cached;

    const { data, error } = await supabase.from('inventory').select('*').eq('tenant_id', tenantId);
    if (error) {
         logger.error("API", "getInventory failed", error.message);
         return [];
    }
    const inventory = (data || []).map((i: any) => ({
        id: i.id,
        tenantId: i.tenant_id,
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        threshold: i.threshold,
        costPerUnit: i.cost_per_unit
    }));
    Cache.set(INV_CACHE_KEY(tenantId), inventory, 60);
    return inventory;
};

export const updateInventoryItem = async (itemId: string, quantity: number): Promise<void> => {
    const { error } = await supabase.from('inventory').update({ quantity }).eq('id', itemId);
    if (error) throw error;
    Cache.invalidate('inventory_');
};

export const getInventoryLogs = async (tenantId: TenantId, page: number = 0, limit: number = 50): Promise<InventoryLog[]> => {
    const from = page * limit;
    const to = from + limit - 1;
    const { data, error } = await supabase
        .from('inventory_logs')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('timestamp', { ascending: false })
        .range(from, to);
    if (error) return [];
    return (data || []).map((l: any) => ({
        id: l.id,
        tenantId: l.tenant_id,
        itemName: l.item_name,
        qty: l.qty,
        type: l.type,
        timestamp: l.timestamp,
        user: l.user_name,
        supplier: l.supplier || undefined
    }));
};

export const addInventoryLog = async (log: Omit<InventoryLog, 'id' | 'timestamp'> & { supplier?: string }): Promise<void> => {
    const payload: any = {
        tenant_id: log.tenantId,
        item_name: log.itemName,
        qty: log.qty,
        type: log.type,
        user_name: log.user,
        timestamp: new Date().toISOString()
    };
    if (log.supplier) payload.supplier = log.supplier;
    const { error } = await supabase.from('inventory_logs').insert(payload);
    Cache.remove(INV_CACHE_KEY(log.tenantId));
};

export const deductInventoryForItems = async (items: OrderItem[], tenantId: TenantId) => {
    const { data: currentInventory } = await supabase.from('inventory').select('*').eq('tenant_id', tenantId);
    if (currentInventory) {
        const updates: Promise<any>[] = [];
        const logs: any[] = [];
        const timestamp = new Date().toISOString();
        const processRecipe = (recipe: any[], qtyMultiplier: number) => {
            recipe.forEach(ing => {
                const invItem = currentInventory.find((i: any) => i.id === ing.inventoryItemId);
                if (invItem) {
                    const deduction = ing.quantity * qtyMultiplier;
                    const newQty = Math.max(0, invItem.quantity - deduction);
                    updates.push(supabase.from('inventory').update({ quantity: newQty }).eq('id', invItem.id));
                    logs.push({ tenant_id: tenantId, item_name: invItem.name, qty: deduction, type: 'out', user_name: 'System (Sales)', timestamp: timestamp });
                    invItem.quantity = newQty;
                }
            });
        };
        items.forEach(orderItem => {
            if (orderItem.recipe) processRecipe(orderItem.recipe, orderItem.quantity);
            if (orderItem.modifiers) orderItem.modifiers.forEach(mod => { if (mod.recipe) processRecipe(mod.recipe, orderItem.quantity); });
        });
        if (updates.length > 0) await Promise.all(updates);
        if (logs.length > 0) await supabase.from('inventory_logs').insert(logs);
        Cache.remove(INV_CACHE_KEY(tenantId));
    }
};

export const restoreInventory = async (items: OrderItem[], tenantId: TenantId): Promise<void> => {
    if (!items || items.length === 0) return;
    const { data: currentInventory } = await supabase.from('inventory').select('*').eq('tenant_id', tenantId);
    if (!currentInventory) return;
    const updates: Promise<any>[] = [];
    const logs: any[] = [];
    const timestamp = new Date().toISOString();
    const processRecipeRestoration = (recipe: any[], qtyMultiplier: number) => {
        recipe.forEach(ing => {
            const invItem = currentInventory.find((i: any) => i.id === ing.inventoryItemId);
            if (invItem) {
                const restoreAmount = Number(ing.quantity) * Number(qtyMultiplier);
                const restoredQty = Number(invItem.quantity) + restoreAmount;
                updates.push(supabase.from('inventory').update({ quantity: restoredQty }).eq('id', invItem.id));
                logs.push({ tenant_id: tenantId, item_name: invItem.name, qty: restoreAmount, type: 'in', user_name: 'System (Restock)', timestamp: timestamp });
            }
        });
    };
    items.forEach(orderItem => {
         if (orderItem.recipe) processRecipeRestoration(orderItem.recipe, orderItem.quantity);
         if (orderItem.modifiers) orderItem.modifiers.forEach(mod => { if (mod.recipe) processRecipeRestoration(mod.recipe, orderItem.quantity); });
    });
    if (updates.length > 0) await Promise.all(updates);
    if (logs.length > 0) await supabase.from('inventory_logs').insert(logs);
    Cache.remove(INV_CACHE_KEY(tenantId));
};
