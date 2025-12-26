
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
         if (error.code !== 'OFFLINE_MODE') logger.error("API", "getInventory failed", error.message);
         return [];
    }
    const inventory = (data || []).map((i: any) => ({
        id: i.id,
        tenantId: i.tenant_id,
        name: i.name,
        quantity: i.quantity,
        unit: i.unit,
        threshold: i.threshold,
        costPerUnit: i.cost_per_unit,
        category: i.category // Optional mapping
    }));
    Cache.set(INV_CACHE_KEY(tenantId), inventory, 60);
    return inventory;
};

export const createInventoryItem = async (item: Omit<InventoryItem, 'id'>): Promise<InventoryItem> => {
    const newId = crypto.randomUUID();
    const dbItem = {
        id: newId,
        tenant_id: item.tenantId,
        name: item.name,
        quantity: item.quantity,
        unit: item.unit,
        threshold: item.threshold,
        cost_per_unit: item.costPerUnit,
        category: item.category
    };

    const { error } = await supabase.from('inventory').insert(dbItem);
    
    if (error) {
        if (error.code === 'OFFLINE_MODE' || error.code === '42P01') {
            return { ...item, id: newId };
        }
        throw new Error(`Failed to create item: ${error.message}`);
    }

    Cache.invalidate('inventory_');
    return { ...item, id: newId };
};

export const updateInventoryItem = async (itemId: string, quantity: number): Promise<void> => {
    const { error } = await supabase.from('inventory').update({ quantity }).eq('id', itemId);
    if (error && error.code !== 'OFFLINE_MODE') throw error;
    Cache.invalidate('inventory_');
};

/**
 * Performs a Stock In operation with Weighted Average Cost (WAC) calculation.
 * Formula: ((CurrentQty * CurrentCost) + (AddedQty * BuyPrice)) / (CurrentQty + AddedQty)
 */
export const stockInItem = async (itemId: string, addedQty: number, buyPrice: number): Promise<void> => {
    // 1. Fetch latest state to ensure atomic-like accuracy
    const { data: currentItem, error: fetchError } = await supabase
        .from('inventory')
        .select('quantity, cost_per_unit')
        .eq('id', itemId)
        .single();

    if (fetchError || !currentItem) throw new Error("Failed to fetch current inventory state.");

    const currentQty = currentItem.quantity || 0;
    const currentCost = currentItem.cost_per_unit || 0;

    // 2. Calculate Weighted Average Cost
    const totalNewQty = currentQty + addedQty;
    let newCostPerUnit = currentCost;

    if (totalNewQty > 0) {
        const currentValue = currentQty * currentCost;
        const newValue = addedQty * buyPrice;
        newCostPerUnit = (currentValue + newValue) / totalNewQty;
    }

    // 3. Update Database
    const { error: updateError } = await supabase
        .from('inventory')
        .update({ 
            quantity: totalNewQty,
            cost_per_unit: newCostPerUnit
        })
        .eq('id', itemId);

    if (updateError && updateError.code !== 'OFFLINE_MODE') throw updateError;
    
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
    // Ignore OFFLINE_MODE errors for logging
    if (error && error.code !== 'OFFLINE_MODE' && error.code !== '42P01') {
        logger.warn("INV", "Failed to log inventory change", error);
    }
    Cache.remove(INV_CACHE_KEY(log.tenantId));
};

export const deductInventoryForItems = async (items: OrderItem[], tenantId: TenantId) => {
    try {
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
            
            // Execute updates, ignoring errors in offline mode (handled by individual calls if needed, but Promise.all might reject)
            if (updates.length > 0) await Promise.all(updates.map(p => p.catch(e => e)));
            if (logs.length > 0) await supabase.from('inventory_logs').insert(logs).catch(e => {});
            
            Cache.remove(INV_CACHE_KEY(tenantId));
        }
    } catch (e) {
        // Silently ignore inventory deduction errors in offline/demo mode to prevent order flow blocking
        console.warn("Inventory deduction skipped:", e);
    }
};

export const restoreInventory = async (items: OrderItem[], tenantId: TenantId): Promise<void> => {
    if (!items || items.length === 0) return;
    try {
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
        if (updates.length > 0) await Promise.all(updates.map(p => p.catch(e => e)));
        if (logs.length > 0) await supabase.from('inventory_logs').insert(logs).catch(e => {});
        Cache.remove(INV_CACHE_KEY(tenantId));
    } catch (e) {
        console.warn("Inventory restoration skipped:", e);
    }
};
