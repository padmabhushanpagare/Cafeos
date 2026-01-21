
import { TenantId, Tenant, SubOutlet } from '../../types';
import { supabase } from '../supabase';
import { logger } from '../../utils/logger';

// Static Templates for Generic Seeding (Secure & Isolated)
const DEMO_INVENTORY = [
    { name: 'Espresso Beans', quantity: 5, unit: 'kg', threshold: 1, costPerUnit: 800, category: 'Coffee' },
    { name: 'Whole Milk', quantity: 20, unit: 'L', threshold: 5, costPerUnit: 60, category: 'Dairy' },
    { name: 'Sugar', quantity: 10, unit: 'kg', threshold: 2, costPerUnit: 40, category: 'Dry Goods' },
    { name: 'Paper Cups', quantity: 500, unit: 'pcs', threshold: 50, costPerUnit: 2, category: 'Packaging' }
];

const DEMO_MENU = [
    { name: 'Classic Espresso', description: 'Rich and strong single shot', price: 120, category: 'coffee', recipe: [{ ingredient: 'Espresso Beans', qty: 0.02 }] },
    { name: 'Cappuccino', description: 'Espresso with steamed milk foam', price: 180, category: 'coffee', recipe: [{ ingredient: 'Espresso Beans', qty: 0.02 }, { ingredient: 'Whole Milk', qty: 0.15 }] },
    { name: 'House Latte', description: 'Smooth espresso with hot milk', price: 200, category: 'coffee', recipe: [{ ingredient: 'Espresso Beans', qty: 0.02 }, { ingredient: 'Whole Milk', qty: 0.2 }] }
];

export const getTenant = async (tenantId: TenantId): Promise<Tenant | null> => {
    try {
        const { data, error } = await supabase
            .from('tenants')
            .select('*')
            .eq('id', tenantId)
            .single();
        
        if (error || !data) return null;
        
        return {
            id: data.id,
            name: data.name,
            type: data.type || 'Standard',
            themeColor: data.theme_color || 'indigo',
            // Map the config column to subOutlets if it exists
            subOutlets: data.config?.subOutlets
        };
    } catch (e) {
        return null;
    }
};

export const updateTenantSubOutlets = async (tenantId: TenantId, subOutlets: SubOutlet[]): Promise<void> => {
    try {
        // Fetch current config to preserve other settings if any
        const { data } = await supabase.from('tenants').select('config').eq('id', tenantId).single();
        const currentConfig = data?.config || {};
        
        const newConfig = { ...currentConfig, subOutlets };
        
        const { error } = await supabase
            .from('tenants')
            .update({ config: newConfig })
            .eq('id', tenantId);

        if (error) throw error;
        logger.success("SYSTEM", "Sub-outlets updated successfully");
    } catch (e: any) {
        logger.error("SYSTEM", "Failed to update sub-outlets", e);
        throw e;
    }
};

export const wipeTenantData = async (tenantId: TenantId): Promise<void> => {
    logger.warn("SYSTEM", `WIPING ALL DATA FOR TENANT: ${tenantId}`);
    
    const errors: string[] = [];

    // Helper to safely delete with logging
    const safeDelete = async (table: string) => {
        try {
            const { error } = await supabase.from(table).delete().eq('tenant_id', tenantId);
            if (error) {
                // Ignore "relation does not exist" error (42P01) if table is missing
                if (error.code !== '42P01') {
                    errors.push(`Failed to delete ${table}: ${error.message}`);
                    logger.error("SYSTEM", `Delete ${table} failed`, error);
                }
            } else {
                logger.info("SYSTEM", `Deleted ${table}`);
            }
        } catch (e: any) {
            errors.push(`Exception deleting ${table}: ${e.message}`);
        }
    };

    // Delete in order of dependencies (Child -> Parent)
    await safeDelete('time_entries');
    await safeDelete('item_recipes'); // FK to Menu & Inventory
    await safeDelete('inventory_logs');
    await safeDelete('orders');
    await safeDelete('expenses');
    await safeDelete('shifts');
    await safeDelete('reservations');
    await safeDelete('employees');
    await safeDelete('menu_items');
    await safeDelete('inventory');
    await safeDelete('customers');
    
    if (errors.length > 0) {
        logger.error("SYSTEM", "Wipe completed with errors", errors);
        throw new Error(`Wipe completed with errors: ${errors.join(', ')}`);
    } else {
        logger.success("SYSTEM", "Wipe Complete");
    }
};

export const seedDatabase = async (tenantId: TenantId) => {
    logger.info("SYSTEM", "Starting Safe Static Seed...");

    try {
        // 1. Seed Inventory using Local Template
        const invIdMap: Record<string, string> = {}; // Name -> UUID Map for Recipe linking
        
        const invData = DEMO_INVENTORY.map(i => {
            const id = crypto.randomUUID();
            invIdMap[i.name] = id;
            return {
                id,
                tenant_id: tenantId,
                name: i.name,
                quantity: i.quantity,
                unit: i.unit,
                threshold: i.threshold,
                cost_per_unit: i.costPerUnit,
                category: i.category
            };
        });

        if (invData.length > 0) {
            const { error } = await supabase.from('inventory').insert(invData);
            if (error) throw new Error(`Inventory Seed Failed: ${error.message}`);
        }

        // 2. Seed Menu & Recipes using Local Template
        const menuData: any[] = [];
        const recipeData: any[] = [];

        DEMO_MENU.forEach(m => {
            const menuId = crypto.randomUUID();
            menuData.push({
                id: menuId,
                tenant_id: tenantId,
                name: m.name,
                description: m.description,
                price: m.price,
                category: m.category,
                in_stock: true,
                image: 'https://placehold.co/400x400?text=Demo+Item'
            });

            // Link recipes based on the Name->UUID map created above
            m.recipe.forEach(r => {
                const invId = invIdMap[r.ingredient];
                if (invId) {
                    recipeData.push({
                        tenant_id: tenantId,
                        menu_item_id: menuId,
                        inventory_item_id: invId,
                        quantity_required: r.qty
                    });
                }
            });
        });

        if (menuData.length > 0) {
            const { error } = await supabase.from('menu_items').insert(menuData);
            if (error) throw new Error(`Menu Seed Failed: ${error.message}`);
        }

        if (recipeData.length > 0) {
            const { error } = await supabase.from('item_recipes').insert(recipeData);
            if (error && error.code !== '42P01') logger.warn("SYSTEM", `Recipe Seed Failed: ${error.message}`);
        }

        // 3. Seed Default Employee
        const empId = crypto.randomUUID();
        const { error: empError } = await supabase.from('employees').insert({
            id: empId,
            tenant_id: tenantId,
            name: 'Manager',
            role: 'Manager',
            pin: '1234',
            hourly_rate: 100,
            is_clocked_in: false
        });
        if (empError && empError.code !== '42P01') logger.warn("SYSTEM", "Employee seed failed");

        logger.success("SYSTEM", "Database Seeded Successfully with Generic Data");
        return true;
    } catch (e: any) {
        logger.error("SYSTEM", "Seed Failed", e);
        throw e;
    }
};

export const factoryReset = async () => {
    logger.warn("SYSTEM", "Executing Local Factory Reset");
    localStorage.clear();
};
