
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { SEED_MENU, SEED_INVENTORY, SEED_EMPLOYEES } from './db';

// Helper to safely get Env Vars in both Vite and CRA environments
const getEnv = (key: string) => {
  // @ts-ignore
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    // @ts-ignore
    return import.meta.env[key] || import.meta.env[`VITE_${key}`];
  }
  if (typeof process !== 'undefined' && process.env) {
    return process.env[key] || process.env[`REACT_APP_${key}`];
  }
  return '';
};

// Credentials
const supabaseUrl = getEnv('REACT_APP_SUPABASE_URL') || getEnv('SUPABASE_URL');
const supabaseKey = getEnv('REACT_APP_SUPABASE_ANON_KEY') || getEnv('SUPABASE_ANON_KEY');

// 1. Initialize Real Client if possible (With Validation)
let realClient: SupabaseClient<any, "public", any> | null = null;

const isValidUrl = (url?: string) => {
    return url && (url.startsWith('http://') || url.startsWith('https://')) && !url.includes('your_supabase_project_url');
};

try {
  if (isValidUrl(supabaseUrl) && supabaseKey && !supabaseKey.includes('your_supabase_anon_key')) {
    realClient = createClient(supabaseUrl, supabaseKey);
    console.log("Verve OS: Connected to Supabase backend.");
  } else {
    console.log("Verve OS: using In-Memory Mock Backend (Env vars missing or placeholders)");
  }
} catch (e) {
  console.warn("Verve OS: Supabase connection failed.", e);
}

// 2. Initialize Mock Client (Singleton)
const mockClient = createMockClient();

// 3. Export Proxy that switches based on Demo Session state
export const supabase = new Proxy({} as SupabaseClient, {
    get: (_target, prop) => {
        // Check for Demo Session flag set by authService
        const isDemo = typeof window !== 'undefined' && localStorage.getItem('verve_demo_session');
        
        // Use Real Client only if configured AND not in demo mode
        if (realClient && !isDemo) {
            const val = (realClient as any)[prop];
            // Bind functions to the real client instance to preserve 'this'
            if (typeof val === 'function') {
                return val.bind(realClient);
            }
            return val;
        }
        
        // Fallback to Mock Client
        const val = (mockClient as any)[prop];
        if (typeof val === 'function') {
            return val.bind(mockClient);
        }
        return val;
    }
});

// Fallback Mock Client Factory (For Demo/Offline Mode)
function createMockClient() {
    const MOCK_STORAGE_KEY = 'verve_mock_db_v1';
    const MOCK_SESSION_KEY = 'verve_mock_session';

    // Session Persistence
    const saveSession = (user: any) => localStorage.setItem(MOCK_SESSION_KEY, JSON.stringify(user));
    const getSession = () => {
        try {
            const s = localStorage.getItem(MOCK_SESSION_KEY);
            return s ? JSON.parse(s) : null;
        } catch { return null; }
    };
    const clearSession = () => localStorage.removeItem(MOCK_SESSION_KEY);

    // Database Persistence
    const loadDb = () => {
        try {
            const saved = localStorage.getItem(MOCK_STORAGE_KEY);
            if (saved) {
                return JSON.parse(saved);
            }
        } catch (e) {
            console.error("Failed to load mock DB", e);
        }
        
        // Default Seed
        return {
            menu_items: SEED_MENU.map(m => ({
                id: m.id,
                tenant_id: m.tenantId,
                name: m.name,
                description: m.description,
                price: m.price,
                category: m.category,
                image: m.image,
                in_stock: m.inStock,
                recipe: m.recipe,
                modifier_groups: m.modifierGroups
            })),
            inventory: SEED_INVENTORY.map(i => ({
                id: i.id,
                tenant_id: i.tenantId,
                name: i.name,
                quantity: i.quantity,
                unit: i.unit,
                threshold: i.threshold,
                cost_per_unit: i.costPerUnit
            })),
            employees: SEED_EMPLOYEES.map(e => ({
                id: e.id,
                tenant_id: e.tenantId,
                name: e.name,
                role: e.role,
                pin: e.pin,
                hourly_rate: e.hourlyRate,
                is_clocked_in: e.isClockedIn
            })),
            customers: [],
            orders: [],
            shifts: [],
            reservations: [],
            time_entries: [],
            inventory_logs: [],
            expenses: []
        };
    };

    // Initialize DB
    const db: Record<string, any[]> = loadDb();

    // Helper: Save DB to LocalStorage (Debounced slightly in real world, but direct here for safety)
    const saveDb = () => {
        try {
            localStorage.setItem(MOCK_STORAGE_KEY, JSON.stringify(db));
        } catch (e) {
            console.error("Failed to save mock DB", e);
        }
    };

    // 2. Realtime Subscription Manager
    const subscribers: { table: string, callback: (payload: any) => void }[] = [];

    const notifySubscribers = (table: string, eventType: 'INSERT' | 'UPDATE' | 'DELETE', newRecord: any, oldRecord?: any) => {
        subscribers.forEach(sub => {
            // Simple match: if subscriber is listening to this table (or *), trigger it.
            if (sub.table === table || sub.table === '*') {
                setTimeout(() => {
                    try {
                        sub.callback({
                            eventType,
                            new: newRecord,
                            old: oldRecord || {},
                            table,
                            schema: 'public'
                        });
                    } catch (e) {
                        console.error("Error in mock subscription callback", e);
                    }
                }, 10);
            }
        });
    };

    // 3. Helper to create a chainable query builder
    const createQueryBuilder = (table: string) => {
        const state = {
            filters: [] as { col: string, op: string, val: any }[],
            data: null as any,
            action: 'select' as 'select' | 'insert' | 'update' | 'delete',
            single: false,
            order: null as { col: string, ascending: boolean } | null,
            range: null as { from: number, to: number } | null
        };

        const builder: any = {
            // Action Methods
            select: (cols: string = '*') => { state.action = 'select'; return builder; },
            insert: (row: any) => { 
                state.action = 'insert'; 
                // Handle single object or array
                state.data = Array.isArray(row) ? row.map(r => ({...r, id: r.id || `mock-${Date.now()}-${Math.random()}`})) : { ...row, id: row.id || `mock-${Date.now()}` };
                return builder; 
            },
            update: (updates: any) => { state.action = 'update'; state.data = updates; return builder; },
            delete: () => { state.action = 'delete'; return builder; },
            upsert: (row: any) => { state.action = 'insert'; state.data = row; return builder; }, 

            // Filter Methods
            eq: (col: string, val: any) => { state.filters.push({ col, op: 'eq', val }); return builder; },
            neq: (col: string, val: any) => { state.filters.push({ col, op: 'neq', val }); return builder; },
            gt: (col: string, val: any) => { state.filters.push({ col, op: 'gt', val }); return builder; },
            gte: (col: string, val: any) => { state.filters.push({ col, op: 'gte', val }); return builder; },
            lt: (col: string, val: any) => { state.filters.push({ col, op: 'lt', val }); return builder; },
            lte: (col: string, val: any) => { state.filters.push({ col, op: 'lte', val }); return builder; },
            in: (col: string, val: any) => { state.filters.push({ col, op: 'in', val }); return builder; },
            is: (col: string, val: any) => { state.filters.push({ col, op: 'is', val }); return builder; },
            like: (col: string, val: any) => { state.filters.push({ col, op: 'like', val }); return builder; },
            ilike: (col: string, val: any) => { state.filters.push({ col, op: 'ilike', val }); return builder; },
            
            // Dummy filters
            contains: () => builder,
            not: () => builder,
            or: () => builder,
            filter: () => builder,
            match: () => builder,

            // Modifiers
            order: (col: string, opts?: { ascending?: boolean }) => { state.order = { col, ascending: opts?.ascending ?? true }; return builder; },
            limit: (count: number) => { state.range = { from: 0, to: count - 1 }; return builder; },
            range: (from: number, to: number) => { state.range = { from, to }; return builder; },
            single: () => { state.single = true; return builder; },
            maybeSingle: () => { state.single = true; return builder; },
            csv: () => builder,

            // Execution
            then: (resolve: any, reject: any) => {
                return new Promise((localResolve, localReject) => {
                    setTimeout(() => {
                        try {
                            let result: any = null;
                            let error: any = null;
                            const tableData = db[table] || [];

                            if (state.action === 'insert') {
                                const rows = Array.isArray(state.data) ? state.data : [state.data];
                                if(!db[table]) db[table] = [];
                                db[table].push(...rows);
                                saveDb(); // PERSIST
                                result = state.single || !Array.isArray(state.data) ? rows[0] : rows;
                                
                                rows.forEach((r: any) => notifySubscribers(table, 'INSERT', r));
                            } 
                            else if (state.action === 'update') {
                                let count = 0;
                                db[table] = tableData.map(row => {
                                    if (matchesFilters(row, state.filters)) {
                                        count++;
                                        const oldRow = { ...row };
                                        const newRow = { ...row, ...state.data };
                                        notifySubscribers(table, 'UPDATE', newRow, oldRow);
                                        return newRow;
                                    }
                                    return row;
                                });
                                saveDb(); // PERSIST
                                result = state.data; 
                            }
                            else if (state.action === 'delete') {
                                db[table] = tableData.filter(row => {
                                    const match = matchesFilters(row, state.filters);
                                    if (match) {
                                        notifySubscribers(table, 'DELETE', null, row);
                                    }
                                    return !match;
                                });
                                saveDb(); // PERSIST
                                result = null;
                            }
                            else {
                                // SELECT
                                let filtered = tableData.filter(row => matchesFilters(row, state.filters));
                                
                                if (state.order) {
                                    const { col, ascending } = state.order;
                                    filtered.sort((a, b) => {
                                        if (a[col] < b[col]) return ascending ? -1 : 1;
                                        if (a[col] > b[col]) return ascending ? 1 : -1;
                                        return 0;
                                    });
                                }

                                if (state.range) {
                                    filtered = filtered.slice(state.range.from, state.range.to + 1);
                                }

                                result = state.single ? (filtered[0] || null) : filtered;
                            }

                            localResolve({ data: result, error });
                        } catch (e) {
                            localReject(e);
                        }
                    }, 50); 
                }).then(resolve, reject);
            }
        };
        return builder;
    };

    // Helper: Filter Logic
    const matchesFilters = (row: any, filters: any[]) => {
        return filters.every(f => {
            const rowVal = row[f.col];
            switch (f.op) {
                case 'eq': return rowVal == f.val;
                case 'neq': return rowVal != f.val;
                case 'gt': return rowVal > f.val;
                case 'gte': return rowVal >= f.val;
                case 'lt': return rowVal < f.val;
                case 'lte': return rowVal <= f.val;
                case 'in': return Array.isArray(f.val) && f.val.includes(rowVal);
                case 'is': return rowVal === f.val;
                case 'ilike': return String(rowVal).toLowerCase().includes(String(f.val).toLowerCase().replace(/%/g, ''));
                default: return true;
            }
        });
    };

    // 3. Return Mock Client Interface
    return {
      from: (table: string) => createQueryBuilder(table),
      
      rpc: (funcName: string, args: any) => {
          try {
              if (funcName === 'create_order_transaction') {
                  const { p_tenant_id, p_order_data, p_items } = args || {};
                  
                  if (!p_order_data) {
                      return Promise.resolve({ data: null, error: { message: "Missing order data", code: "INVALID_ARGS" } });
                  }

                  if(!db.orders) db.orders = [];
                  
                  // Deep clone items to avoid reference issues
                  let safeItems = [];
                  try {
                      safeItems = p_items ? JSON.parse(JSON.stringify(p_items)) : [];
                  } catch (e) {
                      safeItems = [];
                  }

                  const dbOrder = {
                      id: p_order_data.id,
                      tenant_id: p_tenant_id,
                      customer_name: p_order_data.customerName,
                      customer_id: p_order_data.customerId,
                      payment_method: p_order_data.paymentMethod,
                      order_type: p_order_data.orderType,
                      order_source: p_order_data.orderSource,
                      status: 'pending',
                      total: p_order_data.total,
                      timestamp: p_order_data.timestamp,
                      tendered_amount: p_order_data.tenderedAmount,
                      change: p_order_data.change,
                      points_earned: p_order_data.pointsEarned,
                      points_redeemed: p_order_data.pointsRedeemed,
                      discount: p_order_data.discount,
                      table_id: p_order_data.tableId,
                      items: safeItems
                  };

                  db.orders.push(dbOrder);
                  notifySubscribers('orders', 'INSERT', dbOrder); 

                  if (safeItems && safeItems.length > 0) {
                      safeItems.forEach((item: any) => {
                          if (item.recipe) {
                              item.recipe.forEach((ing: any) => {
                                  const invItem = db.inventory.find(i => i.id === ing.inventoryItemId);
                                  if (invItem) {
                                      const oldItem = { ...invItem };
                                      invItem.quantity = Math.max(0, invItem.quantity - (ing.quantity * item.quantity));
                                      notifySubscribers('inventory', 'UPDATE', invItem, oldItem);
                                  }
                              });
                          }
                      });
                  }
                  
                  saveDb(); // PERSIST
                  return Promise.resolve({ data: p_order_data, error: null });
              }
              return Promise.resolve({ data: null, error: null });
          } catch (err: any) {
              console.error("Mock RPC Error", err);
              return Promise.resolve({ data: null, error: { message: err.message || "Unknown Mock Error", code: 'MOCK_ERROR' } });
          }
      },
      
      channel: () => {
          const mockChannel: any = {
              unsubscribe: () => {}
          };
          
          mockChannel.on = (type: string, config: any, cb: any) => {
              if (type === 'postgres_changes') {
                  subscribers.push({ table: config.table || '*', callback: cb });
              }
              return mockChannel; 
          };
          
          mockChannel.subscribe = (cb: any) => { 
              if(typeof cb === 'function') cb('SUBSCRIBED');
              return mockChannel; 
          };
          
          return mockChannel;
      },
      removeChannel: () => {},
      
      storage: {
        from: () => ({
            upload: () => Promise.resolve({ data: { path: 'mock-path' }, error: null }),
            getPublicUrl: () => ({ data: { publicUrl: 'https://placehold.co/400?text=Mock+Image' } })
        })
      },
      
      auth: {
        getSession: () => Promise.resolve({ 
            data: { session: getSession() ? { user: getSession() } : null }, 
            error: null 
        }),
        signInWithPassword: ({ email }: any) => {
            const user = { id: 'mock-user-id', email: email, user_metadata: { name: 'Demo Owner', role: 'owner', tenantId: 'buzz' } };
            saveSession(user);
            return Promise.resolve({ data: { user }, error: null });
        },
        signUp: ({ email, options }: any) => {
            const user = { id: 'mock-user-id', email: email, user_metadata: options.data };
            saveSession(user);
            return Promise.resolve({ data: { user }, error: null });
        },
        signOut: () => {
            clearSession();
            return Promise.resolve({ error: null });
        },
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } })
      }
    } as unknown as SupabaseClient;
}
