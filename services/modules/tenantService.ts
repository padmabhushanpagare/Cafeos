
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

    // 1. Delete Time Entries (FK to Employees)
    await safeDelete('time_entries');

    // 2. Delete Employees
    await safeDelete('employees');

    // 3. Delete Inventory Logs
    await safeDelete('inventory_logs');

    // 4. Delete Orders
    await safeDelete('orders');

    // 5. Delete Menu
    await safeDelete('menu_items');

    // 6. Delete Inventory
    await safeDelete('inventory');

    // 7. Delete Customers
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

        // 2. Seed Menu
        const menuData = SEED_MENU.filter(i => i.tenantId === tenantId).map(i => ({
          id: i.id,
          tenant_id: i.tenantId,
          name: i.name,
          description: i.description,
          price: i.price,
          category: i.category,
          image: i.image,
          in_stock: i.inStock,
          recipe: i.recipe
        }));
        if (menuData.length > 0) {
          const { error: menuError } = await supabase.from('menu_items').upsert(menuData);
          if (menuError) throw new Error(`Menu Seed Failed: ${menuError.message}`);
        }

        // 3. Seed Employees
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

        // 4. Seed Customers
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
