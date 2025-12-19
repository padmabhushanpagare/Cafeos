
import { MenuItem, TenantId } from '../../types';
import { supabase } from '../supabase';
import { Cache } from '../../utils/cache';

const CACHE_KEY = (tenantId: string) => `menu_${tenantId}`;

export const getMenu = async (tenantId: TenantId): Promise<MenuItem[]> => {
    // 1. Try Cache
    const cached = Cache.get<MenuItem[]>(CACHE_KEY(tenantId));
    if (cached) return cached;

    // 2. Fetch API
    const { data, error } = await supabase
        .from('menu_items')
        .select('*')
        .eq('tenant_id', tenantId);
    
    if (error) {
        console.error("API Error (getMenu):", error.message);
        return [];
    }
    
    // Map database fields
    const menu = (data || []).map((m: any) => ({
        id: m.id,
        tenantId: m.tenant_id,
        name: m.name,
        description: m.description,
        price: m.price,
        category: m.category,
        image: m.image,
        inStock: m.in_stock,
        recipe: m.recipe || [],
        modifierGroups: m.modifier_groups || []
    }));

    // 3. Set Cache (10 minutes)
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
        recipe: item.recipe || [],
        modifier_groups: item.modifierGroups || []
    };

    const { data, error } = await supabase.from('menu_items').insert(dbItem).select().single();
    if (error) throw error;
    
    // Invalidate Cache
    Cache.remove(CACHE_KEY(item.tenantId));

    return {
        ...item,
        tenantId: data.tenant_id,
        inStock: data.in_stock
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
        recipe: item.recipe || [],
        modifier_groups: item.modifierGroups || []
    };

    const { data, error } = await supabase
        .from('menu_items')
        .update(dbItem)
        .eq('id', item.id)
        .select()
        .single();

    if (error) throw error;
    
    // Invalidate Cache
    Cache.remove(CACHE_KEY(item.tenantId));

    return {
        ...item,
        inStock: data.in_stock
    };
};

export const deleteMenuItem = async (itemId: string): Promise<void> => {
    // We need tenantId to invalidate cache, but delete usually only takes ID.
    // We'll optimistically invalidate all menu caches if we can't find tenant ID, 
    // OR we just rely on client reload. Ideally we fetch item first to get tenantId but that's slow.
    // For now, we'll invalidate by prefix search in Cache util which we added.
    const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
    if (error) throw error;
    
    Cache.invalidate('menu_');
};
