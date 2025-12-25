
import { MenuItem, TenantId } from '../../types.ts';
import { supabase } from '../supabase.ts';
import { Cache } from '../../utils/cache.ts';

const CACHE_KEY = (tenantId: string) => `menu_${tenantId}`;

export const getMenu = async (tenantId: TenantId): Promise<MenuItem[]> => {
    const cached = Cache.get<MenuItem[]>(CACHE_KEY(tenantId));
    if (cached) return cached;
    
    // Join with item_recipes to get ingredients
    const { data, error } = await supabase
        .from('menu_items')
        .select('*, item_recipes(inventory_item_id, quantity_required)')
        .eq('tenant_id', tenantId);
        
    if (error) return [];
    
    const menu = (data || []).map((m: any) => ({
        id: m.id,
        tenantId: m.tenant_id,
        name: m.name,
        description: m.description,
        price: m.price,
        category: m.category,
        image: m.image,
        inStock: m.in_stock,
        // Map relational recipes to local array structure
        recipe: m.item_recipes?.map((r: any) => ({
            inventoryItemId: r.inventory_item_id,
            quantity: r.quantity_required
        })) || [],
        modifierGroups: m.modifier_groups || []
    }));
    
    Cache.set(CACHE_KEY(tenantId), menu, 600);
    return menu;
};

export const addMenuItem = async (item: MenuItem): Promise<MenuItem> => {
    const dbItem = { 
        id: item.id, 
        tenant_id: item.tenantId, 
        name: item.name, 
        description: item.description, 
        price: item.price, 
        category: item.category, 
        image: item.image, 
        in_stock: item.inStock, 
        modifier_groups: item.modifierGroups || [] 
    };
    
    const { data, error } = await supabase.from('menu_items').insert(dbItem).select().single();
    
    // OFFLINE MODE: Return local fallback if cloud fails
    if (error) {
        if (error.code === 'OFFLINE_MODE' || error.code === '42P01') {
            return { ...item, id: 'local-' + Date.now() };
        }
        throw error;
    }

    // Save Recipes to item_recipes table
    if (item.recipe && item.recipe.length > 0) {
        const recipes = item.recipe.map(r => ({
            menu_item_id: data.id,
            inventory_item_id: r.inventoryItemId,
            quantity_required: r.quantity,
            tenant_id: item.tenantId
        }));
        const { error: recipeError } = await supabase.from('item_recipes').insert(recipes);
        if (recipeError && recipeError.code !== '42P01') console.warn("Failed to save recipe", recipeError);
    }
    
    Cache.remove(CACHE_KEY(item.tenantId));
    return { ...item, tenantId: data.tenant_id, inStock: data.in_stock };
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
    // Note: In a real prod env, we might want diffing, but delete/insert is safe for small recipe lists
    try {
        await supabase.from('item_recipes').delete().eq('menu_item_id', item.id);
        
        if (item.recipe && item.recipe.length > 0) {
            const recipes = item.recipe.map(r => ({
                menu_item_id: item.id,
                inventory_item_id: r.inventoryItemId,
                quantity_required: r.quantity,
                tenant_id: item.tenantId
            }));
            await supabase.from('item_recipes').insert(recipes);
        }
    } catch (e) {
        console.warn("Recipe sync failed (table might be missing in demo mode)", e);
    }

    Cache.remove(CACHE_KEY(item.tenantId));
    return { ...item, inStock: data.in_stock };
};

export const deleteMenuItem = async (itemId: string): Promise<void> => {
    const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
    if (error && error.code !== 'OFFLINE_MODE' && error.code !== '42P01') throw error;
    Cache.invalidate('menu_');
};
