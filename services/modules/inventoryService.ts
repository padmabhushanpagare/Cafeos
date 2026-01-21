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
    console.group("Inventory Deduction Logic");
    try {
        const { data: currentInventory, error: fetchError } = await supabase.from('inventory').select('*').eq('tenant_id', tenantId);
        
        if (fetchError) {
            console.error("Failed to fetch inventory for deduction:", fetchError);
            console.groupEnd();
            return;
        }

        if (currentInventory) {
            // Map to aggregate changes per inventory item ID
            const inventoryUpdates = new Map<string, { newQty: number, deduction: number, name: string }>();
            const logs: any[] = [];
            const timestamp = new Date().toISOString();

            // Helper to accumulate changes
            const applyDeduction = (invId: string, qty: number) => {
                const invItem = currentInventory.find((i: any) => i.id === invId);
                if (invItem) {
                    // Start from current DB value or already modified value in this batch
                    let currentQty = invItem.quantity;
                    if (inventoryUpdates.has(invId)) {
                        currentQty = inventoryUpdates.get(invId)!.newQty;
                    }

                    // Strict subtraction, allowing negative if necessary or clamping to 0? 
                    // Usually we clamp to 0 to avoid negative stock logic issues, but real life allows negative (overselling).
                    // For now, clamp to 0.
                    const newQty = Math.max(0, currentQty - qty);
                    
                    console.log(`[Deduct] ${invItem.name}: ${currentQty} - ${qty} = ${newQty}`);

                    inventoryUpdates.set(invId, { 
                        newQty, 
                        deduction: (inventoryUpdates.get(invId)?.deduction || 0) + qty,
                        name: invItem.name 
                    });
                } else {
                    console.warn(`[Deduct] Inventory Item ID ${invId} not found in current inventory.`);
                }
            };

            // Process all items and aggregate
            items.forEach(orderItem => {
                const itemQty = orderItem.quantity || 1;
                
                // Recipe Check
                if (orderItem.recipe && orderItem.recipe.length > 0) {
                    orderItem.recipe.forEach(ing => applyDeduction(ing.inventoryItemId, ing.quantity * itemQty));
                } else {
                    console.log(`[Deduct] Item '${orderItem.name}' has no linked recipe.`);
                }

                // Modifiers Check
                if (orderItem.modifiers) {
                    orderItem.modifiers.forEach(mod => {
                        if (mod.recipe && mod.recipe.length > 0) {
                            mod.recipe.forEach(ing => applyDeduction(ing.inventoryItemId, ing.quantity * itemQty));
                        }
                    });
                }
            });

            if (inventoryUpdates.size === 0) {
                console.log("No inventory items matched for deduction.");
                console.groupEnd();
                return;
            }

            // Execute batched updates (One update per inventory item)
            const updatePromises: Promise<any>[] = [];
            
            for (const [invId, data] of inventoryUpdates.entries()) {
                updatePromises.push(
                    supabase.from('inventory').update({ quantity: data.newQty }).eq('id', invId)
                );
                
                logs.push({ 
                    tenant_id: tenantId, 
                    item_name: data.name, 
                    qty: data.deduction, 
                    type: 'out', 
                    user_name: 'System (Sales)', 
                    timestamp: timestamp 
                });
            }
            
            if (updatePromises.length > 0) {
                await Promise.all(updatePromises.map(p => p.catch(e => console.error("Inventory update failed", e))));
                console.log(`Successfully updated ${updatePromises.length} inventory items.`);
            }
            
            if (logs.length > 0) {
                await supabase.from('inventory_logs').insert(logs).catch(e => console.error("Log insert failed", e));
            }
            
            Cache.remove(INV_CACHE_KEY(tenantId));
        }
    } catch (e) {
        console.warn("Inventory deduction skipped:", e);
    } finally {
        console.groupEnd();
    }
};

export const restoreInventory = async (items: OrderItem[], tenantId: TenantId): Promise<void> => {
    if (!items || items.length === 0) return;
    try {
        const { data: currentInventory } = await supabase.from('inventory').select('*').eq('tenant_id', tenantId);
        
        if (currentInventory) {
            const inventoryUpdates = new Map<string, { newQty: number, restoration: number, name: string }>();
            const logs: any[] = [];
            const timestamp = new Date().toISOString();

            const applyRestoration = (invId: string, qty: number) => {
                const invItem = currentInventory.find((i: any) => i.id === invId);
                if (invItem) {
                    let currentQty = invItem.quantity;
                    if (inventoryUpdates.has(invId)) {
                        currentQty = inventoryUpdates.get(invId)!.newQty;
                    }

                    const newQty = currentQty + qty;
                    
                    inventoryUpdates.set(invId, { 
                        newQty, 
                        restoration: (inventoryUpdates.get(invId)?.restoration || 0) + qty,
                        name: invItem.name 
                    });
                }
            };

            items.forEach(orderItem => {
                const itemQty = orderItem.quantity || 1;
                if (orderItem.recipe) {
                    orderItem.recipe.forEach(ing => applyRestoration(ing.inventoryItemId, ing.quantity * itemQty));
                }
                if (orderItem.modifiers) {
                    orderItem.modifiers.forEach(mod => {
                        if (mod.recipe) {
                            mod.recipe.forEach(ing => applyRestoration(ing.inventoryItemId, ing.quantity * itemQty));
                        }
                    });
                }
            });

            const updatePromises: Promise<any>[] = [];
            
            for (const [invId, data] of inventoryUpdates.entries()) {
                updatePromises.push(
                    supabase.from('inventory').update({ quantity: data.newQty }).eq('id', invId)
                );
                
                logs.push({ 
                    tenant_id: tenantId, 
                    item_name: data.name, 
                    qty: data.restoration, 
                    type: 'in', 
                    user_name: 'System (Restock)', 
                    timestamp: timestamp 
                });
            }

            if (updatePromises.length > 0) {
                await Promise.all(updatePromises.map(p => p.catch(e => console.error("Inventory restore failed", e))));
            }
            if (logs.length > 0) {
                await supabase.from('inventory_logs').insert(logs).catch(e => console.error("Log insert failed", e));
            }
            Cache.remove(INV_CACHE_KEY(tenantId));
        }
    } catch (e) {
        console.warn("Inventory restoration skipped:", e);
    }
};