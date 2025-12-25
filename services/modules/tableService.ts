
import { TableNode, TenantId } from '../../types';
import { supabase } from '../supabase';
import { logger } from '../../utils/logger';

const DEFAULT_LAYOUT: TableNode[] = [
    { id: 't1', label: 'T1', x: 100, y: 100, type: 'square', seats: 2, rotation: 0 },
    { id: 't2', label: 'T2', x: 250, y: 100, type: 'square', seats: 2, rotation: 0 },
    { id: 't3', label: 'T3', x: 400, y: 100, type: 'square', seats: 4, rotation: 0 },
    { id: 't4', label: 'T4', x: 100, y: 250, type: 'round', seats: 4, rotation: 0 },
    { id: 't5', label: 'T5', x: 250, y: 250, type: 'round', seats: 4, rotation: 0 },
];

export const getLayout = async (tenantId: TenantId): Promise<TableNode[]> => {
    try {
        const { data, error } = await supabase
            .from('table_layouts')
            .select('layout_json')
            .eq('tenant_id', tenantId)
            .single();

        if (error) {
            // If missing table or record not found, return default
            if (error.code === '42P01' || error.code === 'PGRST116') {
                return DEFAULT_LAYOUT;
            }
            logger.warn("TABLE", "Failed to fetch layout, using default", error.message);
            return DEFAULT_LAYOUT;
        }

        return data?.layout_json || DEFAULT_LAYOUT;
    } catch (e) {
        return DEFAULT_LAYOUT;
    }
};

export const saveLayout = async (tenantId: TenantId, layout: TableNode[]): Promise<void> => {
    const { error } = await supabase
        .from('table_layouts')
        .upsert({ 
            tenant_id: tenantId, 
            layout_json: layout,
            updated_at: new Date().toISOString() 
        }, { onConflict: 'tenant_id' });

    if (error) {
        // If the table doesn't exist yet (42P01), we can fallback to localStorage or just log it
        // Ideally the user runs the schema migration
        if (error.code === '42P01') {
            logger.error("DB", "Table 'table_layouts' does not exist. Run schema migration.");
            // Fallback for demo experience
            localStorage.setItem(`verve_layout_${tenantId}`, JSON.stringify(layout));
        } else {
            throw error;
        }
    }
};
