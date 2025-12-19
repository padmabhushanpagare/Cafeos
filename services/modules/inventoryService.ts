
import { InventoryItem, TenantId, OrderItem, InventoryLog } from '../../types';
import { supabase } from '../supabase';
import { logger } from '../../utils/logger';
import { Cache } from '../../utils/cache';

const INV_CACHE_KEY = (tenantId: string) => `inventory_${tenantId}`;

export const getInventory = async (tenantId: TenantId): Promise<InventoryItem[]> => {
    // Short cache for inventory (1 minute) to reduce load but keep relative freshness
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

    Cache.set(INV_CACHE_KEY(tenantId), inventory, 60); // 60s cache
    return inventory;
};

export const updateInventoryItem = async (itemId: string, quantity: number): Promise<void> => {
    const { error } = await supabase.from('inventory').update({ quantity }).eq('id', itemId);
    if (error) throw error;
    
    // We can't easily know tenantId here without fetching, so invalidate all inventory caches
    // In a multi-tenant app on same client, this is rare.
    Cache.invalidate('inventory_');
};

export const getInventoryLogs = async (tenantId: TenantId, page: number = 0, limit: number = 50): Promise<InventoryLog[]> => {
    const from = page * limit;
    const to = from + limit - 1;

    // Logs are not cached usually as they are historical and paginated
    const { data, error } = await supabase
        .from('inventory_logs')
        .select('*')
        .eq('tenant_id', tenantId)
        .order('timestamp', { ascending: false })
        .range(from, to);

    if (error) {
        if (error.message.includes('Could not find the table') || error.code === '42P01') {
            return [];
        }
        logger.error("API", "getInventoryLogs failed", error.message);
        return [];
    }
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
    
    if (log.supplier) {
        payload.supplier = log.supplier;
    }

    const { error } = await supabase.from('inventory_logs').insert(payload);
    if (error && error.code !== '42P01') {
        logger.error("API", "addInventoryLog failed", error.message);
    }
    
    // Invalidate inventory cache as stock likely changed
    Cache.remove(INV_CACHE_KEY(log.tenantId));
};

export const deductInventoryForItems = async (items: OrderItem[], tenantId: TenantId) => {
    logger.info("INVENTORY", "Deducting stock for items", items.length);
    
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
                    
                    updates.push(
                        supabase.from('inventory').update({ quantity: newQty }).eq('id', invItem.id)
                    );

                    logs.push({
                        tenant_id: tenantId,
                        item_name: invItem.name,
                        qty: deduction,
                        type: 'out',
                        user_name: 'System (Sales)',
                        timestamp: timestamp
                    });
                    
                    invItem.quantity = newQty;
                }
            });
        };

        items.forEach(orderItem => {
            if (orderItem.recipe && orderItem.recipe.length > 0) {
                processRecipe(orderItem.recipe, orderItem.quantity);
            }
            if (orderItem.modifiers && orderItem.modifiers.length > 0) {
                orderItem.modifiers.forEach(mod => {
                    if (mod.recipe && mod.recipe.length > 0) {
                        processRecipe(mod.recipe, orderItem.quantity);
                    }
                });
            }
        });
        
        if (updates.length > 0) await Promise.all(updates);
        
        if (logs.length > 0) {
            const { error } = await supabase.from('inventory_logs').insert(logs);
            if (error && error.code !== '42P01') {
                logger.error("INVENTORY", "Failed to log deduction", error);
            }
        }
        
        // Invalidate cache after deduction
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
                
                updates.push(
                    supabase.from('inventory').update({ quantity: restoredQty }).eq('id', invItem.id)
                );

                logs.push({
                    tenant_id: tenantId,
                    item_name: invItem.name,
                    qty: restoreAmount,
                    type: 'in',
                    user_name: 'System (Restock)',
                    timestamp: timestamp
                });
            }
        });
    };

    items.forEach(orderItem => {
         if (orderItem.recipe && orderItem.recipe.length > 0) {
             processRecipeRestoration(orderItem.recipe, orderItem.quantity);
         }
         if (orderItem.modifiers && orderItem.modifiers.length > 0) {
             orderItem.modifiers.forEach(mod => {
                 if (mod.recipe && mod.recipe.length > 0) {
                     processRecipeRestoration(mod.recipe, orderItem.quantity);
                 }
             });
         }
    });

    if (updates.length > 0) await Promise.all(updates);
    
    if (logs.length > 0) {
        await supabase.from('inventory_logs').insert(logs);
    }
    
    Cache.remove(INV_CACHE_KEY(tenantId));
};
