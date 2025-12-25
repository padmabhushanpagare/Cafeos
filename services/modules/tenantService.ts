
import { TenantId } from '../../types';
import { supabase } from '../supabase';
import { SEED_MENU, SEED_INVENTORY, SEED_CUSTOMERS, SEED_EMPLOYEES } from '../db';
import { logger } from '../../utils/logger';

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
    logger.info("SYSTEM", "Starting Database Seed...");
    
    try {
        // 1. Seed Inventory
        const invData = SEED_INVENTORY.filter(i => i.tenantId === tenantId).map(i => ({
          id: i.id,
          tenant_id: i.tenantId,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          threshold: i.threshold,
          cost_per_unit: i.costPerUnit
        }));
        if (invData.length > 0) {
          const { error: invError } = await supabase.from('inventory').upsert(invData);
          if (invError) throw new Error(`Inventory Seed Failed: ${invError.message}`);
        }

        // 2. Seed Menu Items (Excluding recipe array which is not a column)
        const rawMenuData = SEED_MENU.filter(i => i.tenantId === tenantId);
        
        const menuData = rawMenuData.map(i => ({
          id: i.id,
          tenant_id: i.tenantId,
          name: i.name,
          description: i.description,
          price: i.price,
          category: i.category,
          image: i.image,
          in_stock: i.inStock
        }));
        
        if (menuData.length > 0) {
          const { error: menuError } = await supabase.from('menu_items').upsert(menuData);
          if (menuError) throw new Error(`Menu Seed Failed: ${menuError.message}`);
        }

        // 3. Seed Recipes (Into item_recipes)
        const recipeData = [];
        for (const item of rawMenuData) {
            if (item.recipe && item.recipe.length > 0) {
                for (const ing of item.recipe) {
                    recipeData.push({
                        tenant_id: tenantId,
                        menu_item_id: item.id,
                        inventory_item_id: ing.inventoryItemId,
                        quantity_required: ing.quantity
                    });
                }
            }
        }
        
        if (recipeData.length > 0) {
            // We ignore duplicates or just insert. Since item_recipes usually has auto-generated ID, we assume clean slate or append.
            // For seed stability, we might want to delete old recipes for these items first? 
            // But upserting purely is hard without known recipe IDs. 
            // We'll rely on wipeTenantData being called before seed generally, or just insert.
            const { error: recipeError } = await supabase.from('item_recipes').insert(recipeData);
            if (recipeError && recipeError.code !== '42P01') {
                 logger.warn("SYSTEM", `Recipe Seed Failed: ${recipeError.message}`);
            }
        }

        // 4. Seed Employees
        const empData = SEED_EMPLOYEES.filter(i => i.tenantId === tenantId).map(i => ({
            id: i.id,
            tenant_id: i.tenantId,
            name: i.name,
            role: i.role,
            pin: i.pin,
            hourly_rate: i.hourlyRate,
            is_clocked_in: false
        }));
        if (empData.length > 0) {
            const { error: empError } = await supabase.from('employees').upsert(empData);
            if (empError && empError.code !== '42P01') {
                logger.warn("SYSTEM", `Employee Seed Failed (Likely missing table): ${empError.message}`);
            }
        }

        // 5. Seed Customers
        const custData = SEED_CUSTOMERS.filter(i => i.tenantId === tenantId).map(i => ({
          id: i.id,
          tenant_id: i.tenantId,
          name: i.name,
          phone: i.phone,
          total_visits: i.totalVisits,
          total_spent: i.totalSpent,
          last_visit: i.lastVisit
        }));
        if (custData.length > 0) {
          const { error: custError } = await supabase.from('customers').upsert(custData);
          if (custError) throw new Error(`Customer Seed Failed: ${custError.message}`);
        }
        
        logger.success("SYSTEM", "Database Seeded Successfully");
        return true;
    } catch (e) {
        logger.error("SYSTEM", "Seed Failed", e);
        throw e;
    }
};

export const factoryReset = async () => {
    logger.warn("SYSTEM", "Executing Local Factory Reset");
    localStorage.clear();
};
