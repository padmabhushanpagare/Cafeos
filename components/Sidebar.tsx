
import React, { useState, useEffect } from 'react';
import { Coffee, LayoutDashboard, UtensilsCrossed, ChefHat, Sparkles, LogOut, Package, Users, Settings, ClipboardList, Cloud, Lock, Unlock, LayoutGrid, UserCircle, DollarSign, WifiOff, UploadCloud, Menu, X, Download, Loader2, Calendar, Moon, Sun, FileBarChart } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { AppView, UserRole } from '../types.ts';
import { ShiftManager } from './ShiftManager.tsx';
import { ExpenseModal } from './ExpenseModal.tsx';
import { offlineSync } from '../services/offlineSync.ts';
import { useUserRole } from '../hooks/useUserRole.ts';

export const Sidebar: React.FC = () => {
  const { currentView, setView, logout, currentUser, currentTenant, dbConnectionStatus, activeShift, darkMode, toggleDarkMode } = useCafe();
  const userRole = useUserRole();
  const [showShiftManager, setShowShiftManager] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  
  // Mobile Sidebar State
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);

  useEffect(() => {
      const updateStatus = () => {
          setIsOnline(navigator.onLine);
          if (navigator.onLine) {
              offlineSync.processQueue();
          }
      };
      const updateQueueCount = () => {
          setPendingSyncCount(offlineSync.getQueue().length);
      };

      window.addEventListener('online', updateStatus);
      window.addEventListener('offline', updateStatus);
      window.addEventListener('verve-sync-update', updateQueueCount);
      
      // PWA Install Event
      const handleInstallPrompt = (e: any) => {
          e.preventDefault();
          setDeferredPrompt(e);
      };
      window.addEventListener('beforeinstallprompt', handleInstallPrompt);
      
      updateQueueCount();

      return () => {
          window.removeEventListener('online', updateStatus);
          window.removeEventListener('offline', updateStatus);
          window.removeEventListener('verve-sync-update', updateQueueCount);
          window.removeEventListener('beforeinstallprompt', handleInstallPrompt);
      };
  }, []);

  // Close mobile sidebar on route change
  useEffect(() => {
      setIsMobileOpen(false);
  }, [currentView]);

  const handleInstallClick = async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
          setDeferredPrompt(null);
      }
  };

  if (!currentUser || !currentTenant) return null;

  const getNavItems = (role: UserRole) => {
    const items = [];
    const isManagement = role === 'owner' || role === 'manager';
    const isFrontHouse = isManagement || role === 'counter' || role === 'staff';
    
    // Core Operations
    if (isFrontHouse) {
        items.push({ view: AppView.POS, label: 'POS', icon: Coffee });
        items.push({ view: AppView.ORDERS, label: 'Orders', icon: ClipboardList });
    }
    
    // Kitchen
    if (isManagement || role === 'kitchen' || isFrontHouse) {
        items.push({ view: AppView.KITCHEN, label: 'KDS', icon: ChefHat });
    }

    // Front of House
    if (isFrontHouse) {
        items.push({ view: AppView.CUSTOMERS, label: 'People', icon: Users });
        items.push({ view: AppView.TABLES, label: 'Floor Plan', icon: LayoutGrid });
        items.push({ view: 'RESERVATIONS' as AppView, label: 'Reservations', icon: Calendar });
    }

    // Admin
    if (isManagement) {
        items.push({ view: AppView.DASHBOARD, label: 'Dashboard', icon: LayoutDashboard });
        items.push({ view: 'REPORTS' as AppView, label: 'Reports', icon: FileBarChart });
        items.push({ view: AppView.MENU, label: 'Menu', icon: UtensilsCrossed });
        items.push({ view: AppView.INVENTORY, label: 'Stock', icon: Package });
        items.push({ view: AppView.STAFF, label: 'Staff', icon: UserCircle });
        items.push({ view: AppView.AI_ASSISTANT, label: 'AI Manager', icon: Sparkles });
        items.push({ view: AppView.SETTINGS, label: 'Settings', icon: Settings });
    }
    return items;
  };

  const navItems = getNavItems(userRole);
  const isEmerald = currentTenant.themeColor === 'emerald';
  const sidebarBg = isEmerald ? 'bg-slate-900 dark:bg-slate-950' : 'bg-zinc-900 dark:bg-black'; 
  const activeClass = isEmerald 
    ? 'bg-emerald-500/10 text-emerald-400 border-r-2 border-emerald-400' 
    : 'bg-orange-500/10 text-orange-400 border-r-2 border-orange-400';
  const logoColor = isEmerald ? 'text-emerald-400' : 'text-orange-400';

  const roleStyles: Record<string, { bg: string, text: string }> = {
      owner: { bg: 'bg-blue-100 dark:bg-blue-900', text: 'text-blue-600 dark:text-blue-300' },
      manager: { bg: 'bg-purple-100 dark:bg-purple-900', text: 'text-purple-600 dark:text-purple-300' },
      counter: { bg: 'bg-orange-100 dark:bg-orange-900', text: 'text-orange-600 dark:text-orange-300' },
      staff: { bg: 'bg-orange-100 dark:bg-orange-900', text: 'text-orange-600 dark:text-orange-300' },
      kitchen: { bg: 'bg-red-100 dark:bg-red-900', text: 'text-red-600 dark:text-red-300' }
  };
  const roleStyle = roleStyles[userRole] || roleStyles.counter;

  return (
    <>
    {/* MOBILE TOGGLE BUTTON */}
    <button 
        onClick={() => setIsMobileOpen(!isMobileOpen)}
        className="md:hidden fixed top-4 left-4 z-50 p-2 bg-gray-900 dark:bg-gray-800 text-white rounded-lg shadow-lg hover:bg-black transition-colors"
    >
        {isMobileOpen ? <X size={20} /> : <Menu size={20} />}
    </button>

    {/* MOBILE OVERLAY */}
    {isMobileOpen && (
        <div 
            className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden animate-fade-in"
            onClick={() => setIsMobileOpen(false)}
        />
    )}

    {/* SIDEBAR CONTAINER */}
    <div className={`
        fixed inset-y-0 left-0 z-50 w-72 ${sidebarBg} text-white flex flex-col h-full shadow-2xl border-r border-white/5 
        transition-transform duration-300 ease-in-out
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}
        md:translate-x-0 md:w-20 lg:w-72
    `}>
      <div className="p-8 flex items-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center backdrop-blur-sm border border-white/5 flex-shrink-0">
          <Coffee size={20} className={logoColor} />
        </div>
        <div className="block md:hidden lg:block overflow-hidden">
            <h1 className="text-xl font-bold tracking-tight text-white leading-none">Verve SaaS</h1>
            <span className="text-xs text-gray-500 font-medium tracking-wider uppercase mt-1 block truncate">{currentTenant.name}</span>
        </div>
      </div>
      
      <nav className="flex-1 py-4 px-4 space-y-1.5 overflow-y-auto scrollbar-hide">
        {navItems.map((item) => {
           const isActive = currentView === item.view;
           return (
            <button
              key={item.view}
              onClick={() => setView(item.view)}
              className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-lg transition-all duration-200 group whitespace-nowrap
                ${isActive ? `${activeClass} font-semibold` : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
            >
              <item.icon size={20} className={`transition-colors duration-200 min-w-[20px] ${isActive ? '' : 'text-gray-500 group-hover:text-white'}`} />
              <span className="block md:hidden lg:block text-sm">{item.label}</span>
            </button>
           );
        })}
      </nav>

      <div className="p-4 border-t border-white/5 bg-black/20">
        {(!isOnline || pendingSyncCount > 0) && (
            <div className={`mb-3 px-3 py-2 rounded-lg flex items-center justify-center lg:justify-between text-xs font-bold ${isOnline ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>
                <div className="flex items-center gap-2">
                    {isOnline ? <UploadCloud size={14} className="animate-pulse"/> : <WifiOff size={14} />}
                    <span className="hidden lg:inline">{isOnline ? 'Syncing...' : 'Offline'}</span>
                </div>
                {pendingSyncCount > 0 && <span className="hidden lg:inline">{pendingSyncCount} Saved</span>}
            </div>
        )}

        <div className="mb-4 px-1 space-y-2">
            <div className="flex justify-between items-center flex-wrap gap-2">
                 {dbConnectionStatus === 'checking' ? (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-gray-400 bg-gray-800/50 px-2 py-1 rounded-full border border-gray-700 animate-pulse">
                        <Loader2 size={10} className="animate-spin" /> <span className="block md:hidden lg:inline">CONNECTING</span>
                    </div>
                 ) : (
                    <div title="Connected to Production DB" className="flex items-center gap-1.5 text-[10px] font-bold text-green-400 bg-green-900/30 px-2 py-1 rounded-full border border-green-800/50 cursor-help">
                        <Cloud size={10} /> <span className="block md:hidden lg:inline">CLOUD</span>
                    </div>
                )}
                {userRole !== 'kitchen' && (
                    <button 
                        onClick={() => setShowShiftManager(true)}
                        className={`flex items-center gap-1.5 text-[10px] font-bold px-2 py-1 rounded-full border transition-colors ${activeShift ? 'bg-blue-900/30 text-blue-400 border-blue-800/50 hover:bg-blue-900/50' : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'}`}
                    >
                        {activeShift ? <Unlock size={10} /> : <Lock size={10} />}
                        <span className="block md:hidden lg:inline">{activeShift ? 'OPEN' : 'CLOSED'}</span>
                    </button>
                )}
            </div>
            {activeShift && userRole !== 'kitchen' && (
                <button 
                    onClick={() => setShowExpenseModal(true)}
                    className="w-full flex items-center justify-center gap-2 px-2 py-1.5 bg-red-900/20 text-red-400 hover:bg-red-900/40 border border-red-800/50 rounded-lg text-[10px] font-bold transition-colors"
                >
                    <DollarSign size={10} /> <span className="md:hidden lg:inline">PETTY CASH</span>
                </button>
            )}
            
            {deferredPrompt && (
                <button 
                    onClick={handleInstallClick}
                    className="w-full flex items-center justify-center gap-2 px-2 py-1.5 bg-indigo-600 text-white hover:bg-indigo-700 rounded-lg text-[10px] font-bold transition-colors"
                >
                    <Download size={10} /> <span className="md:hidden lg:inline">INSTALL APP</span>
                </button>
            )}
        </div>

        <div className="flex items-center justify-between gap-3 mb-4 px-2">
            <div className="flex items-center gap-3">
                <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-lg flex-shrink-0 ${roleStyle.bg} ${roleStyle.text} border border-white/10`}>
                    {currentUser.name.charAt(0)}
                </div>
                <div className="block md:hidden lg:block overflow-hidden">
                    <p className="text-sm font-semibold text-gray-200 truncate">{currentUser.name}</p>
                    <p className="text-[10px] text-gray-500 uppercase tracking-widest">{currentUser.role}</p>
                </div>
            </div>
            <button 
                onClick={toggleDarkMode} 
                className="p-2 rounded-full hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
                title="Toggle Dark Mode"
            >
                {darkMode ? <Sun size={16} /> : <Moon size={16} />}
            </button>
        </div>
        <button onClick={logout} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 text-gray-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 border border-transparent rounded-lg transition-all text-xs font-semibold uppercase tracking-wide">
          <LogOut size={14} />
          <span className="block md:hidden lg:inline">Sign Out</span>
        </button>
      </div>
    </div>

    {showShiftManager && <ShiftManager onClose={() => setShowShiftManager(false)} />}
    {showExpenseModal && <ExpenseModal onClose={() => setShowExpenseModal(false)} />}
    </>
  );
};
