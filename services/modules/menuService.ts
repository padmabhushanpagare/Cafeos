
import { MenuItem, TenantId } from '../../types.ts';
import { supabase } from '../supabase.ts';
import { Cache } from '../../utils/cache.ts';

const CACHE_KEY = (tenantId: string) => `menu_${tenantId}`;

export const getMenu = async (tenantId: TenantId): Promise<MenuItem[]> => {
    const cached = Cache.get<MenuItem[]>(CACHE_KEY(tenantId));
    if (cached) return cached;
    
    // Join with item_recipes to get ingredients
    try {
        const { data, error } = await supabase
            .from('menu_items')
            .select('*, item_recipes(inventory_item_id, quantity_required)')
            .eq('tenant_id', tenantId);
            
        if (error) {
            // If relational fetch fails (e.g. missing table), try fetch flat menu_items
            if (error.code === '42P01' || error.code === 'PGRST100') {
                const { data: flatData, error: flatError } = await supabase
                    .from('menu_items')
                    .select('*')
                    .eq('tenant_id', tenantId);
                
                if (flatError) return [];
                const menu = (flatData || []).map((m: any) => mapDbMenuItem(m, []));
                return menu;
            }
            return [];
        }
        
        const menu = (data || []).map((m: any) => mapDbMenuItem(m, m.item_recipes));
        Cache.set(CACHE_KEY(tenantId), menu, 600);
        return menu;
    } catch (e) {
        return [];
    }
};

const mapDbMenuItem = (m: any, recipes: any[]): MenuItem => ({
    id: m.id,
    tenantId: m.tenant_id,
    outletId: m.outlet_id, // Map database outlet_id to local property
    name: m.name,
    description: m.description,
    price: m.price,
    category: m.category,
    image: m.image,
    inStock: m.in_stock,
    // Map relational recipes to local array structure
    recipe: recipes?.map((r: any) => ({
        inventoryItemId: r.inventory_item_id,
        quantity: r.quantity_required
    })) || [],
    modifierGroups: m.modifier_groups || []
});

export const addMenuItem = async (item: MenuItem): Promise<MenuItem> => {
    // 0. Validation: Ensure Tenant ID is present
    if (!item.tenantId) {
        throw new Error("System Error: Tenant ID is missing for new Menu Item.");
    }

    // Generate ID client-side to ensure it is not null and available for Step 3 immediately
    const newId = crypto.randomUUID();

    // STEP 1: Insert the menu_item into Supabase with explicit ID
    const dbItem = { 
        id: newId,
        tenant_id: item.tenantId, 
        outlet_id: item.outletId || null, // Allow linking to specific outlet
        name: item.name, 
        description: item.description, 
        price: item.price, 
        category: item.category, 
        image: item.image, 
        in_stock: item.inStock, 
        modifier_groups: item.modifierGroups || [] 
    };
    
    const { error: itemError } = await supabase
        .from('menu_items')
        .insert(dbItem);
    
    // STEP 2: Check response. If failed, STOP and throw error.
    if (itemError) {
        // Fallback for offline mode/demo environment
        if (itemError.code === 'OFFLINE_MODE' || itemError.code === '42P01') {
            console.warn("Offline/Demo Mode: Adding item locally.");
            return { ...item, id: newId };
        }
        // Critical: Throw exact error for UI to catch
        throw new Error(`Item Insert Failed: ${itemError.message} (Code: ${itemError.code})`);
    }

    // STEP 3: Insert Recipes (Bulk) using the pre-generated newId
    if (item.recipe && item.recipe.length > 0) {
        const recipePayload = item.recipe.map(r => ({
            menu_item_id: newId,
            inventory_item_id: r.inventoryItemId,
            quantity_required: r.quantity,
            tenant_id: item.tenantId // CRITICAL: This field is typically Not Null in DB schema
        }));

        const { error: recipeError } = await supabase
            .from('item_recipes')
            .insert(recipePayload);

        if (recipeError) {
            console.error("Recipe Link Failed:", recipeError);
            
            // ROLLBACK: Delete the orphan item to ensure atomicity
            await supabase.from('menu_items').delete().eq('id', newId);

            // Fail loudly so the user knows something went wrong
            throw new Error(`Recipe Creation Failed: ${recipeError.message}. Item was not saved.`);
        }
    }
    
    Cache.remove(CACHE_KEY(item.tenantId));
    
    // Return constructed object with the ID we generated
    return { 
        ...item, 
        id: newId, 
        tenantId: item.tenantId, 
        inStock: item.inStock 
    };
};

export const updateMenuItem = async (item: MenuItem): Promise<MenuItem> => {
    if (!item.tenantId) {
        throw new Error("System Error: Tenant ID is missing during update.");
    }

    const dbItem = { 
        name: item.name, 
        description: item.description, 
        price: item.price, 
        category: item.category, 
        image: item.image, 
        in_stock: item.inStock, 
        modifier_groups: item.modifierGroups || [],
        outlet_id: item.outletId || null
    };
    
    const { data, error } = await supabase.from('menu_items').update(dbItem).eq('id', item.id).select().single();
    if (error) throw new Error(`Update Failed: ${error.message}`);

    // Sync Recipes: Delete old, Insert new
    try {
        const { error: delError } = await supabase.from('item_recipes').delete().eq('menu_item_id', item.id);
        if (delError && delError.code !== '42P01') throw delError;
        
        if (item.recipe && item.recipe.length > 0) {
            const recipes = item.recipe.map(r => ({
                menu_item_id: item.id,
                inventory_item_id: r.inventoryItemId,
                quantity_required: r.quantity,
                tenant_id: item.tenantId
            }));
            const { error: insertError } = await supabase.from('item_recipes').insert(recipes);
            if (insertError) throw insertError;
        }
    } catch (e: any) {
        // If just recipe sync fails on update, we warn but don't crash the whole update
        console.warn("Recipe sync failed during update:", e.message);
    }

    Cache.remove(CACHE_KEY(item.tenantId));
    return { ...item, inStock: data.in_stock };
};

export const deleteMenuItem = async (itemId: string): Promise<void> => {
    // 1. Safe Delete: Remove recipes first to avoid FK constraint issues if cascade is missing in DB schema
    await supabase.from('item_recipes').delete().eq('menu_item_id', itemId);

    // 2. Delete the item
    const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
    if (error && error.code !== 'OFFLINE_MODE' && error.code !== '42P01') throw error;
    
    Cache.invalidate('menu_');
};
