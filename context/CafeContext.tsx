
import React, { createContext, useContext, useState, useEffect, ReactNode, useRef } from 'react';
import { MenuItem, Order, AppView, Tenant, User, UserRole, InventoryItem, Customer, TenantId, PaymentMethod, OrderType, OrderSource, InventoryLog, SignupCredentials, Shift, Reservation, Employee, TimeEntry, SubOutlet } from '../types.ts';
import { authService } from '../services/auth.ts';
import { api } from '../services/api.ts';
import { supabase, isConfigured } from '../services/supabase.ts';
import { Cache } from '../utils/cache.ts';
import { RealtimeChannel } from '@supabase/supabase-js';
import { CheckCircle2, AlertCircle, Info, WifiOff, Loader2, RefreshCw } from 'lucide-react';
import { ReceiptTemplate } from '../components/ReceiptTemplate.tsx';
import { offlineSync } from '../services/offlineSync.ts';

interface CafeContextType {
  currentUser: User | null;
  currentTenant: Tenant | null;
  isLoading: boolean;
  setupError: string | null;
  login: (email: string, password: string) => Promise<void>;
  signup: (creds: SignupCredentials) => Promise<any>;
  logout: () => Promise<void>;
  menu: MenuItem[];
  orders: Order[];
  inventory: InventoryItem[];
  customers: Customer[];
  inventoryLogs: InventoryLog[];
  salesData: { time: string; amount: number }[];
  activeShift: Shift | null;
  reservations: Reservation[];
  employees: Employee[];
  timeEntries: TimeEntry[];
  taxEnabled: boolean;
  setTaxEnabled: (enabled: boolean) => void;
  receiptFooter: string;
  setReceiptFooter: (text: string) => void;
  darkMode: boolean;
  toggleDarkMode: () => void;
  loadMoreOrders: () => Promise<void>;
  hasMoreOrders: boolean;
  refreshData: () => Promise<void>; 
  currentView: AppView;
  isDataLoading: boolean;
  dbConnectionStatus: 'connected' | 'disconnected' | 'checking';
  isOffline: boolean;
  usbPrinter: USBDevice | null;
  setUsbPrinter: (device: USBDevice | null) => void;
  setView: (view: AppView) => void;
  addOrder: (items: MenuItem[], customerName: string, paymentMethod: PaymentMethod, orderType: OrderType, tableId?: string, customerId?: string, tendered?: number, change?: number, orderSource?: OrderSource, discount?: { type: 'percent' | 'fixed', value: number }) => Promise<Order | null>;
  updateOrderStatus: (orderId: string, status: Order['status']) => void;
  recallOrder: (orderId: string) => void;
  cancelOrder: (orderId: string) => Promise<void>;
  refundOrder: (orderId: string) => Promise<void>;
  deleteOrder: (orderId: string) => Promise<void>;
  remakeOrder: (orderId: string) => Promise<void>;
  addMenuItem: (item: Omit<MenuItem, 'tenantId'>) => Promise<void>;
  editMenuItem: (item: MenuItem) => Promise<void>;
  removeMenuItem: (id: string) => void;
  updateInventory: (id: string, quantity: number) => void;
  addInventoryLog: (log: Omit<InventoryLog, 'id' | 'timestamp'> & { supplier?: string }) => Promise<void>;
  addCustomer: (customer: Customer) => void;
  clearAllCustomers: () => Promise<void>;
  wipeData: () => Promise<void>;
  factoryReset: () => void;
  seedDatabase: () => Promise<void>;
  startShift: (float: number) => Promise<void>;
  endShift: (actualCash: number, notes: string) => Promise<Shift>;
  addReservation: (res: Omit<Reservation, 'id' | 'tenantId' | 'status'>) => Promise<void>;
  updateReservationStatus: (id: string, status: Reservation['status']) => Promise<void>;
  selectPosTable: (tableId: string) => void;
  addEmployee: (emp: Omit<Employee, 'id'>) => Promise<void>;
  updateEmployee: (emp: Employee) => Promise<void>;
  deleteEmployee: (id: string) => Promise<void>;
  performClockAction: (pin: string) => Promise<{ success: boolean; message: string; employee?: Employee }>;
  updateSubOutlets: (subOutlets: SubOutlet[]) => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  forceOfflineMode: () => void;
  triggerPrint: (data: any, type: 'bill' | 'kot-full' | 'kot-kitchen' | 'kot-bar' | 'z-report' | 'consolidated-bill') => void;
  hardReset: () => void;
}

const CafeContext = createContext<CafeContextType | undefined>(undefined);

export const CafeProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [currentTenant, setCurrentTenant] = useState<Tenant | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [setupError, setSetupError] = useState<string | null>(null); 
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [inventoryLogs, setInventoryLogs] = useState<InventoryLog[]>([]);
  const [activeShift, setActiveShift] = useState<Shift | null>(null);
  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([]);
  const [toast, setToast] = useState<{ message: string, type: 'success' | 'error' | 'info' } | null>(null);
  const [printState, setPrintState] = useState<{ data: any, type: any } | null>(null);
  const [taxEnabled, setTaxEnabled] = useState<boolean>(() => localStorage.getItem('verve_tax_enabled') !== 'false');
  const [receiptFooter, setReceiptFooter] = useState<string>(() => localStorage.getItem('verve_receipt_footer') || 'Thank You! Visit Again.');
  
  // Dark Mode
  const [darkMode, setDarkMode] = useState<boolean>(() => localStorage.getItem('verve_dark_mode') === 'true');

  const [ordersPage, setOrdersPage] = useState(0);
  const [hasMoreOrders, setHasMoreOrders] = useState(true);
  const [isDataLoading, setIsDataLoading] = useState(false);
  const [dbConnectionStatus, setDbConnectionStatus] = useState<'connected' | 'disconnected' | 'checking'>('checking');
  const [isOffline, setIsOffline] = useState(!navigator.onLine);
  const [usbPrinter, setUsbPrinter] = useState<USBDevice | null>(null);
  
  const realtimeChannel = useRef<RealtimeChannel | null>(null);
  const [currentView, setView] = useState<AppView>(() => (localStorage.getItem('verve_last_view') as AppView) || AppView.LOGIN);

  const isInitializing = useRef(false);

  useEffect(() => { localStorage.setItem('verve_tax_enabled', String(taxEnabled)); }, [taxEnabled]);
  useEffect(() => { localStorage.setItem('verve_receipt_footer', receiptFooter); }, [receiptFooter]);
  useEffect(() => { if (currentView !== AppView.LOGIN) localStorage.setItem('verve_last_view', currentView); }, [currentView]);
  useEffect(() => { if (toast) { const timer = setTimeout(() => setToast(null), 3000); return () => clearTimeout(timer); } }, [toast]);

  // Dark Mode Effect
  useEffect(() => {
      localStorage.setItem('verve_dark_mode', String(darkMode));
      if (darkMode) {
          document.documentElement.classList.add('dark');
      } else {
          document.documentElement.classList.remove('dark');
      }
  }, [darkMode]);

  const toggleDarkMode = () => setDarkMode(prev => !prev);
  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => setToast({ message, type });
  const triggerPrint = (data: any, type: any) => setPrintState({ data, type });

  // --- NETWORK STATUS & SYNC ---
  useEffect(() => {
      const handleOnline = () => {
          setIsOffline(false);
          showToast("Back Online. Syncing...", 'info');
          offlineSync.processQueue().then(() => {
              if (offlineSync.getQueue().length === 0) showToast("All offline data synced!", 'success');
          });
      };
      const handleOffline = () => {
          setIsOffline(true);
          showToast("You are offline. Orders will be saved locally.", 'info');
      };

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);
      
      if (navigator.onLine) offlineSync.processQueue();

      return () => {
          window.removeEventListener('online', handleOnline);
          window.removeEventListener('offline', handleOffline);
      };
  }, []);

  const checkConnection = async () => {
      if (!isConfigured()) { setDbConnectionStatus('disconnected'); return; }
      if (!navigator.onLine) { setDbConnectionStatus('disconnected'); return; }
      try {
          const { error } = await supabase.from('menu_items').select('count').limit(1).single();
          setDbConnectionStatus(error ? 'disconnected' : 'connected');
      } catch (e) { setDbConnectionStatus('disconnected'); }
  };

  useEffect(() => {
      checkConnection();
      const interval = setInterval(checkConnection, 30000);
      return () => clearInterval(interval);
  }, []);

  // --- ROBUST INITIALIZATION LOGIC ---
  useEffect(() => {
    if (isInitializing.current) return;
    isInitializing.current = true;
    
    const initialize = async () => {
        try {
            console.log("[INIT] Starting App Initialization...");
            if (!isConfigured()) {
                console.warn("[INIT] Supabase keys missing. Switching to offline mode.");
                setIsLoading(false);
                setDbConnectionStatus('disconnected');
                return;
            }

            const { data: { session }, error: sessionError } = await supabase.auth.getSession();
            
            if (sessionError || !session?.user) {
                console.log("[INIT] No active session found.");
                handleUserSession(null);
                setIsLoading(false);
                return;
            }

            console.log("[INIT] Session found for user:", session.user.id);

            // Fetch Employee Record with Retry Logic (Triggers can be slow)
            let emp = null;
            // Increased retry count and delay to allow slow DB triggers to finish
            const maxRetries = 3; 
            
            for (let i = 0; i < maxRetries; i++) {
                console.log(`[INIT] Fetching employee profile... Attempt ${i + 1}/${maxRetries}`);
                const { data, error } = await supabase
                    .from('employees')
                    .select('*')
                    .eq('user_id', session.user.id)
                    .single();
                
                if (data) { 
                    emp = data; 
                    console.log("[INIT] Employee profile found:", data.id);
                    break; 
                }
                
                if (error) console.warn(`[INIT] Fetch attempt ${i + 1} failed:`, error.message);
                
                // Wait 1s before retry
                if (i < maxRetries - 1) await new Promise(res => setTimeout(res, 1000));
            }

            // SELF-HEALING: If employee still missing, try to initialize profile via RPC
            if (!emp) {
                console.warn("[INIT] Employee record missing after retries. Attempting self-healing via RPC...");
                const { name, workspaceName, role } = session.user.user_metadata || {};
                
                // Call the new repair function
                const { error: repairError } = await supabase.rpc('initialize_user_profile', {
                    p_name: name || 'User',
                    p_workspace_name: workspaceName || 'My Cafe',
                    p_role: role || 'owner'
                });

                if (!repairError) {
                    console.log("[INIT] Self-healing RPC successful. Refetching...");
                    // Try fetching one last time
                    const { data: retryData } = await supabase
                        .from('employees')
                        .select('*')
                        .eq('user_id', session.user.id)
                        .single();
                    if (retryData) emp = retryData;
                } else {
                    console.error("[INIT] Self-healing failed:", repairError);
                }
            }

            if (!emp) {
                console.error("[INIT] CRITICAL: Auth exists but Employee record missing.");
                setSetupError("Account created, but setup is incomplete. The database trigger failed to create your profile. Please contact support.");
                setIsLoading(false);
                return;
            }

            const userObj: User = { 
                id: session.user.id, 
                email: session.user.email, 
                name: emp.name, 
                role: emp.role as any, 
                tenantId: emp.tenant_id, 
                token: session.access_token 
            };
            
            await handleUserSession(userObj);
            setSetupError(null);
            
            // Check for active shift
            try {
                const shift = await api.checkActiveShift(userObj.tenantId, userObj.id);
                setActiveShift(shift);
            } catch (shiftErr) {
                console.warn("[INIT] Shift check failed", shiftErr);
            }

        } catch (e: any) {
            console.error("[INIT] Fatal Initialization Error:", e);
            setSetupError(e.message || "Unknown initialization error");
            handleUserSession(null);
        } finally {
            setIsLoading(false);
        }
    };

    initialize();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_OUT') {
            console.log("[AUTH] Signed out");
            handleUserSession(null);
            setSetupError(null);
            setIsLoading(false);
            isInitializing.current = false; 
        } else if (event === 'SIGNED_IN' && session) {
            console.log("[AUTH] Signed in event detected, re-initializing...");
            // Only re-initialize if we aren't already logged in with this user
            if (currentUser?.id !== session.user.id) {
                isInitializing.current = false;
                setIsLoading(true);
                initialize();
            }
        }
    });

    return () => { subscription.unsubscribe(); };
  }, [currentUser?.id]); // Added dependency to prevent spurious re-runs

  const handleUserSession = async (user: User | null) => {
      if (user) {
          let tenant = authService.getTenantDetails(user.tenantId);
          
          // ALWAYS fetch the real tenant from DB to ensure 'subOutlets' config is hydrated.
          // authService.getTenantDetails returns a static object which might not have the latest config.
          try {
              const realTenant = await api.getTenant(user.tenantId);
              if (realTenant) {
                  // Merge DB data into tenant object
                  tenant = realTenant;
              }
          } catch(e) {
              console.warn("[INIT] Failed to sync tenant config from DB, using fallback:", e);
          }

          setCurrentUser(user);
          setCurrentTenant(tenant);
          if (currentView === AppView.LOGIN) {
                const storedView = localStorage.getItem('verve_last_view') as AppView;
                setView(storedView || (user.role === 'kitchen' ? AppView.KITCHEN : AppView.POS));
          }
      } else {
          setCurrentUser(null);
          setCurrentTenant(null);
          setMenu([]); setOrders([]); setInventory([]); setCustomers([]); setInventoryLogs([]);
          setReservations([]); setEmployees([]); setTimeEntries([]); setActiveShift(null);
          setView(AppView.LOGIN);
      }
  };

  const fetchData = async () => {
      if (!currentUser || !currentTenant) return;
      setIsDataLoading(true);
      try {
          setOrdersPage(0); setHasMoreOrders(true);
          const results = await Promise.allSettled([
              api.getMenu(currentTenant.id), 
              api.getOrders(currentTenant.id, 0, 50), 
              api.getInventory(currentTenant.id),
              api.getCustomers(currentTenant.id), 
              api.getInventoryLogs(currentTenant.id, 0, 50), 
              api.checkActiveShift(currentTenant.id, currentUser.id),
              api.getReservations(currentTenant.id), 
              api.getEmployees(currentTenant.id), 
              api.getTimeEntries(currentTenant.id)
          ]);
          const getResult = <T,>(result: PromiseSettledResult<T>, defaultVal: T): T => result.status === 'fulfilled' ? result.value : defaultVal;
          setMenu(getResult(results[0], [])); setOrders(getResult(results[1], [])); setInventory(getResult(results[2], []));
          setCustomers(getResult(results[3], [])); setInventoryLogs(getResult(results[4], [])); 
          const shift = getResult(results[5], null); if (shift) setActiveShift(shift); 
          setReservations(getResult(results[6], [])); setEmployees(getResult(results[7], [])); setTimeEntries(getResult(results[8], []));
      } catch (e) { console.error("Failed to fetch data", e); } finally { setIsDataLoading(false); }
  };

  useEffect(() => {
    if (!currentUser || !currentTenant) return;
    fetchData(); 
    if (realtimeChannel.current) supabase.removeChannel(realtimeChannel.current);
    const channel = supabase.channel(`room-${currentTenant.id}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `tenant_id=eq.${currentTenant.id}` }, (payload) => {
            const { eventType, new: newOrder, old: oldOrder } = payload;
            if (eventType === 'INSERT') {
                const appOrder = mapRealtimeOrder(newOrder);
                setOrders(prev => { if (prev.some(o => o.id === appOrder.id)) return prev; return [appOrder, ...prev].sort((a, b) => b.timestamp - a.timestamp); });
            } else if (eventType === 'UPDATE') {
                const appOrder = mapRealtimeOrder(newOrder);
                setOrders(prev => prev.map(o => o.id === appOrder.id ? appOrder : o));
            } else if (eventType === 'DELETE') {
                setOrders(prev => prev.filter(o => o.id !== oldOrder.id));
            }
        })
        .on('postgres_changes', { event: '*', schema: 'public', table: 'inventory', filter: `tenant_id=eq.${currentTenant.id}` }, (payload) => {
            const { eventType, new: newItem } = payload;
            if (eventType === 'UPDATE' || eventType === 'INSERT') {
                setInventory(prev => {
                    const exists = prev.some(i => i.id === newItem.id);
                    if (exists) return prev.map(i => i.id === newItem.id ? { ...i, quantity: newItem.quantity, threshold: newItem.threshold, costPerUnit: newItem.cost_per_unit } : i);
                    else return [...prev, { id: newItem.id, tenantId: newItem.tenant_id, name: newItem.name, quantity: newItem.quantity, unit: newItem.unit, threshold: newItem.threshold, costPerUnit: newItem.cost_per_unit }];
                });
            }
        })
        .subscribe();
    
    realtimeChannel.current = channel;

    return () => { supabase.removeChannel(channel); };
  }, [currentUser?.id, currentTenant?.id]);

  // --- ACTIONS ---
  const login = async (e: string, p: string) => { await authService.login({email: e, password: p}); window.location.reload(); };
  const signup = async (c: SignupCredentials) => authService.signup(c);
  
  // Safe Logout
  const logout = async () => { 
      try {
          await authService.logout(); 
      } catch(e) {
          console.warn("Logout error", e);
      }
      // Rely on auth state listener to reset context
  };

  const hardReset = () => {
      console.warn("Executing Hard Reset");
      localStorage.clear();
      sessionStorage.clear();
      window.location.reload();
  };
  
  const addOrder = async (items: MenuItem[], customerName: string, paymentMethod: PaymentMethod, orderType: OrderType, tableId?: string, customerId?: string, tendered?: number, change?: number, orderSource?: OrderSource, discount?: { type: 'percent'|'fixed', value: number }) => {
      if (!currentTenant) return null;
      const order = await api.createOrder(currentTenant.id, items, customerName, paymentMethod, orderType, tableId, customerId, orderSource, tendered, change, discount, activeShift?.id);
      setOrders(prev => [order, ...prev]);
      if (activeShift) {
          // Optimistic update of shift stats could go here if we tracked it locally
      }
      return order;
  };

  const updateOrderStatus = async (orderId: string, status: Order['status']) => {
      await api.updateOrderStatus(orderId, status);
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status } : o));
  };

  const loadMoreOrders = async () => {
      if (!currentTenant || !hasMoreOrders) return;
      const nextPage = ordersPage + 1;
      const more = await api.getOrders(currentTenant.id, nextPage, 50);
      if (more.length === 0) setHasMoreOrders(false);
      else {
          setOrders(prev => [...prev, ...more]);
          setOrdersPage(nextPage);
      }
  };

  const cancelOrder = async (orderId: string) => {
      if (!currentTenant) return;
      const order = orders.find(o => o.id === orderId);
      await api.cancelOrder(orderId, order?.items || [], currentTenant.id);
      updateOrderStatus(orderId, 'cancelled');
  };

  const refundOrder = async (orderId: string) => {
      await api.refundOrder(orderId);
      updateOrderStatus(orderId, 'refunded');
  };

  const deleteOrder = async (orderId: string) => {
      await api.deleteOrder(orderId);
      setOrders(prev => prev.filter(o => o.id !== orderId));
  };

  const recallOrder = (orderId: string) => {
      updateOrderStatus(orderId, 'ready');
  };

  const remakeOrder = async (orderId: string) => {
      if (!currentTenant) return;
      const order = orders.find(o => o.id === orderId);
      if (order) await api.remakeOrder(orderId, order.items, currentTenant.id);
      updateOrderStatus(orderId, 'preparing');
  };

  const addMenuItem = async (item: Omit<MenuItem, 'tenantId'>) => {
      if (!currentTenant) return;
      const newItem = await api.addMenuItem({ ...item, tenantId: currentTenant.id });
      setMenu(prev => [...prev, newItem]);
  };

  const editMenuItem = async (item: MenuItem) => {
      await api.updateMenuItem(item);
      setMenu(prev => prev.map(m => m.id === item.id ? item : m));
  };

  const removeMenuItem = async (id: string) => {
      await api.deleteMenuItem(id);
      setMenu(prev => prev.filter(m => m.id !== id));
  };

  const updateInventory = async (id: string, qty: number) => {
      await api.updateInventoryItem(id, qty);
      setInventory(prev => prev.map(i => i.id === id ? { ...i, quantity: qty } : i));
  };

  const addInventoryLog = async (log: any) => {
      await api.addInventoryLog(log);
      setInventoryLogs(prev => [log, ...prev]);
  };

  const addCustomer = async (c: Customer) => {
      await api.addCustomer(c);
      setCustomers(prev => [...prev, c]);
  };

  const clearAllCustomers = async () => {
      if (!currentTenant) return;
      await api.deleteAllCustomers(currentTenant.id);
      setCustomers([]);
  };

  const startShift = async (float: number) => {
      if (!currentTenant || !currentUser) return;
      const shift = await api.startShift(currentTenant.id, currentUser, float);
      setActiveShift(shift);
  };

  const endShift = async (actualCash: number, notes: string) => {
      if (!currentTenant || !activeShift) throw new Error("No active shift");
      const closed = await api.endShift(currentTenant.id, activeShift.id, actualCash, notes);
      setActiveShift(null);
      return closed;
  };

  const addReservation = async (res: any) => {
      if (!currentTenant) return;
      const newRes = await api.addReservation({ ...res, tenantId: currentTenant.id });
      setReservations(prev => [...prev, newRes]);
  };

  const updateReservationStatus = async (id: string, status: Reservation['status']) => {
      await api.updateReservationStatus(id, status);
      setReservations(prev => prev.map(r => r.id === id ? { ...r, status } : r));
  };

  const selectPosTable = (tableId: string) => {
      localStorage.setItem('verve_pos_table', tableId);
      setView(AppView.POS);
  };

  const addEmployee = async (emp: any) => {
      if (!currentTenant) return;
      const newEmp = await api.addEmployee({ ...emp, tenantId: currentTenant.id });
      setEmployees(prev => [...prev, newEmp]);
  };

  const updateEmployee = async (emp: Employee) => {
      await api.updateEmployee(emp);
      setEmployees(prev => prev.map(e => e.id === emp.id ? emp : e));
  };

  const deleteEmployee = async (id: string) => {
      await api.deleteEmployee(id);
      setEmployees(prev => prev.filter(e => e.id !== id));
  };

  const performClockAction = async (pin: string) => {
      const emp = employees.find(e => e.pin === pin);
      if (!emp) return { success: false, message: 'Invalid PIN' };
      
      try {
          if (emp.isClockedIn) {
              await api.clockOut(emp);
              setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, isClockedIn: false } : e));
              return { success: true, message: `Goodbye, ${emp.name}`, employee: emp };
          } else {
              await api.clockIn(emp);
              setEmployees(prev => prev.map(e => e.id === emp.id ? { ...e, isClockedIn: true } : e));
              return { success: true, message: `Welcome, ${emp.name}`, employee: emp };
          }
      } catch (e) { return { success: false, message: 'Clock Action Failed' }; }
  };

  const updateSubOutlets = async (subOutlets: SubOutlet[]) => {
      if (!currentTenant) return;
      await api.updateTenantSubOutlets(currentTenant.id, subOutlets);
      setCurrentTenant(prev => prev ? { ...prev, subOutlets } : null);
  };

  const wipeData = async () => { if(currentTenant) await api.wipeTenantData(currentTenant.id); window.location.reload(); };
  const factoryReset = async () => { await api.factoryReset(); window.location.reload(); };
  const seedDatabase = async () => { if(currentTenant) { await api.seedDatabase(currentTenant.id); fetchData(); } };
  const forceOfflineMode = () => { setIsOffline(true); setDbConnectionStatus('disconnected'); };

  return (
    <CafeContext.Provider value={{
      currentUser, currentTenant, isLoading, setupError, login, signup, logout,
      menu, orders, inventory, customers, inventoryLogs, salesData: [], activeShift, reservations, employees, timeEntries,
      taxEnabled, setTaxEnabled, receiptFooter, setReceiptFooter, darkMode, toggleDarkMode,
      loadMoreOrders, hasMoreOrders, refreshData: fetchData, currentView, isDataLoading, dbConnectionStatus, isOffline, usbPrinter, setUsbPrinter, setView,
      addOrder, updateOrderStatus, recallOrder, cancelOrder, refundOrder, deleteOrder, remakeOrder,
      addMenuItem, editMenuItem, removeMenuItem, updateInventory, addInventoryLog,
      addCustomer, clearAllCustomers, wipeData, factoryReset, seedDatabase,
      startShift, endShift, addReservation, updateReservationStatus, selectPosTable,
      addEmployee, updateEmployee, deleteEmployee, performClockAction, updateSubOutlets, showToast, forceOfflineMode, triggerPrint, hardReset
    }}>
      {children}
      {toast && (
          <div className={`fixed bottom-6 left-1/2 transform -translate-x-1/2 z-[1000] px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 font-bold text-white animate-slide-up ${toast.type === 'error' ? 'bg-red-600' : toast.type === 'info' ? 'bg-blue-600' : 'bg-gray-900'}`}>
              {toast.type === 'error' ? <AlertCircle size={20} /> : <CheckCircle2 size={20} />}
              {toast.message}
          </div>
      )}
      <ReceiptTemplate 
        data={printState?.data} 
        type={printState?.type} 
        tenant={currentTenant}
        settings={{ taxEnabled, receiptFooter }}
        onComplete={() => setPrintState(null)} 
      />
    </CafeContext.Provider>
  );
};

export const useCafe = () => {
  const context = useContext(CafeContext);
  if (context === undefined) {
    throw new Error('useCafe must be used within a CafeProvider');
  }
  return context;
};

// Helper function for mapping realtime payload from DB
const mapRealtimeOrder = (o: any): Order => ({
    id: o.id,
    tenantId: o.tenant_id,
    userId: o.user_id,
    items: Array.isArray(o.items) ? o.items : [],
    total: o.total,
    status: o.status,
    timestamp: typeof o.timestamp === 'string' ? parseInt(o.timestamp) : o.timestamp,
    customerName: o.customer_name,
    customerId: o.customer_id,
    paymentMethod: o.payment_method,
    tenderedAmount: o.tendered_amount,
    change: o.change,
    orderType: o.order_type || 'dine-in',
    orderSource: o.order_source || 'direct',
    tableId: o.table_id,
    discount: o.discount,
    pointsEarned: o.points_earned,
    pointsRedeemed: o.points_redeemed
});
