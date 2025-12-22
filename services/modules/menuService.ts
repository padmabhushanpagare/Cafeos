import { MenuItem, TenantId } from '../../types.ts';
import { supabase } from '../supabase.ts';
import { Cache } from '../../utils/cache.ts';

const CACHE_KEY = (tenantId: string) => `menu_${tenantId}`;

export const getMenu = async (tenantId: TenantId): Promise<MenuItem[]> => {
    const cached = Cache.get<MenuItem[]>(CACHE_KEY(tenantId));
    if (cached) return cached;
    const { data, error } = await supabase.from('menu_items').select('*').eq('tenant_id', tenantId);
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
        recipe: m.recipe || [],
        modifierGroups: m.modifier_groups || []
    }));
    Cache.set(CACHE_KEY(tenantId), menu, 600);
    return menu;
};

export const addMenuItem = async (item: MenuItem): Promise<MenuItem> => {
    const dbItem = { id: item.id, tenant_id: item.tenantId, name: item.name, description: item.description, price: item.price, category: item.category, image: item.image, in_stock: item.inStock, recipe: item.recipe || [], modifier_groups: item.modifierGroups || [] };
    const { data, error } = await supabase.from('menu_items').insert(dbItem).select().single();
    
    // OFFLINE MODE: Return local fallback if cloud fails
    if (error) {
        if (error.code === 'OFFLINE_MODE' || error.code === '42P01') {
            return { ...item, id: 'local-' + Date.now() };
        }
        throw error;
    }
    
    Cache.remove(CACHE_KEY(item.tenantId));
    return { ...item, tenantId: data.tenant_id, inStock: data.in_stock };
};

export const updateMenuItem = async (item: MenuItem): Promise<MenuItem> => {
    const dbItem = { name: item.name, description: item.description, price: item.price, category: item.category, image: item.image, in_stock: item.inStock, recipe: item.recipe || [], modifier_groups: item.modifierGroups || [] };
    const { data, error } = await supabase.from('menu_items').update(dbItem).eq('id', item.id).select().single();
    if (error) throw error;
    Cache.remove(CACHE_KEY(item.tenantId));
    return { ...item, inStock: data.in_stock };
};

export const deleteMenuItem = async (itemId: string): Promise<void> => {
    const { error } = await supabase.from('menu_items').delete().eq('id', itemId);
    if (error && error.code !== 'OFFLINE_MODE' && error.code !== '42P01') throw error;
    Cache.invalidate('menu_');
};