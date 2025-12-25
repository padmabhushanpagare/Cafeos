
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
    // STEP 1: Insert the menu_item into Supabase
    const dbItem = { 
        tenant_id: item.tenantId, 
        name: item.name, 
        description: item.description, 
        price: item.price, 
        category: item.category, 
        image: item.image, 
        in_stock: item.inStock, 
        modifier_groups: item.modifierGroups || [] 
    };
    
    const { data: newItemData, error: itemError } = await supabase
        .from('menu_items')
        .insert(dbItem)
        .select()
        .single();
    
    // STEP 2: Check response. If failed, STOP and throw error.
    if (itemError) {
        // Fallback for offline mode/demo environment
        if (itemError.code === 'OFFLINE_MODE' || itemError.code === '42P01') {
            console.warn("Offline/Demo Mode: Adding item locally.");
            return { ...item, id: 'local-' + Date.now() };
        }
        // Critical: Throw exact error for UI to catch
        throw new Error(`DB Insert Failed: ${itemError.message} (${itemError.code})`);
    }

    if (!newItemData) {
        throw new Error("Critical: Item insert succeeded but returned no data ID.");
    }

    // STEP 3: Insert Recipes (Bulk)
    // Only proceed if we have a valid newItemData.id
    if (item.recipe && item.recipe.length > 0) {
        const recipePayload = item.recipe.map(r => ({
            menu_item_id: newItemData.id,
            inventory_item_id: r.inventoryItemId,
            quantity_required: r.quantity,
            tenant_id: item.tenantId
        }));

        const { error: recipeError } = await supabase
            .from('item_recipes')
            .insert(recipePayload);

        if (recipeError) {
            // Warn but do not fail the whole operation if just the recipe link fails (e.g. missing table)
            console.warn("Recipe Link Failed (Non-Critical):", recipeError.message);
            if (recipeError.code !== '42P01') {
                 // For non-missing-table errors, we might want to alert, but keeping item is better than crash
            }
        }
    }
    
    Cache.remove(CACHE_KEY(item.tenantId));
    
    // Return constructed object with the REAL DB ID
    return { 
        ...item, 
        id: newItemData.id, 
        tenantId: newItemData.tenant_id, 
        inStock: newItemData.in_stock 
    };
};

export const updateMenuItem = async (item: MenuItem): Promise<MenuItem> => {
    const dbItem = { 
        name: item.name, 
        description: item.description, 
        price: item.price, 
        category: item.category, 
        image: item.image, 
        in_stock: item.inStock, 
        modifier_groups: item.modifierGroups || [] 
    };
    
    const { data, error } = await supabase.from('menu_items').update(dbItem).eq('id', item.id).select().single();
    if (error) throw error;

    // Sync Recipes: Delete old, Insert new
    try {
        // We use a try/catch block here specifically to handle 42P01 (missing table) gracefully
        // If item_recipes doesn't exist, we skip recipe sync but allow item update
        const { error: delError } = await supabase.from('item_recipes').delete().eq('menu_item_id', item.id);
        
        if (delError && delError.code === '42P01') {
            console.warn("Skipping recipe sync: item_recipes table missing.");
        } else if (item.recipe && item.recipe.length > 0) {
            const recipes = item.recipe.map(r => ({
                menu_item_id: item.id,
                inventory_item_id: r.inventoryItemId,
                quantity_required: r.quantity,
                tenant_id: item.tenantId
            }));
            await supabase.from('item_recipes').insert(recipes);
        }
    } catch (e) {
        console.warn("Recipe sync failed", e);
    }

    Cache.remove(CACHE_KEY(item.tenantId));
    return { ...item, inStock: data.in_stock };
};

export const deleteMenuItem = async (itemId: string): Promise<void> => {
    const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
    if (error && error.code !== 'OFFLINE_MODE' && error.code !== '42P01') throw error;
    Cache.invalidate('menu_');
};
