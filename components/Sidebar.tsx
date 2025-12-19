
import React, { useState, useEffect } from 'react';
import { Coffee, LayoutDashboard, UtensilsCrossed, ChefHat, Sparkles, LogOut, Package, Users, Settings, ClipboardList, Cloud, CloudOff, Lock, Unlock, LayoutGrid, UserCircle, DollarSign, Wifi, WifiOff, UploadCloud, Menu, X, MoreHorizontal } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { AppView, UserRole } from '../types.ts';
import { ShiftManager } from './ShiftManager.tsx';
import { ExpenseModal } from './ExpenseModal.tsx';
import { offlineSync } from '../services/offlineSync.ts';

export const Sidebar: React.FC = () => {
  const { currentView, setView, logout, currentUser, currentTenant, dbConnectionStatus, activeShift } = useCafe();
  const [showShiftManager, setShowShiftManager] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [showMobileMenu, setShowMobileMenu] = useState(false);
  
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
      
      updateQueueCount();

      return () => {
          window.removeEventListener('online', updateStatus);
          window.removeEventListener('offline', updateStatus);
          window.removeEventListener('verve-sync-update', updateQueueCount);
      };
  }, []);

  if (!currentUser || !currentTenant) return null;

  const getNavItems = (role: UserRole) => {
    const items = [];
    // Core Operations
    if (role === 'owner' || role === 'counter') {
        items.push({ view: AppView.POS, label: 'POS', icon: Coffee });
        items.push({ view: AppView.ORDERS, label: 'Orders', icon: ClipboardList });
    }
    
    // Kitchen
    if (role === 'owner' || role === 'kitchen') {
        items.push({ view: AppView.KITCHEN, label: 'KDS', icon: ChefHat });
    }

    // Management (Desktop priority, Mobile secondary)
    if (role === 'owner' || role === 'counter') {
        items.push({ view: AppView.CUSTOMERS, label: 'People', icon: Users });
        items.push({ view: AppView.TABLES, label: 'Tables', icon: LayoutGrid });
    }

    // Admin
    if (role === 'owner') {
        items.push({ view: AppView.DASHBOARD, label: 'Stats', icon: LayoutDashboard });
        items.push({ view: AppView.MENU, label: 'Menu', icon: UtensilsCrossed });
        items.push({ view: AppView.INVENTORY, label: 'Stock', icon: Package });
        items.push({ view: AppView.STAFF, label: 'Staff', icon: UserCircle });
        items.push({ view: AppView.AI_ASSISTANT, label: 'AI', icon: Sparkles });
        items.push({ view: AppView.SETTINGS, label: 'Config', icon: Settings });
    }
    return items;
  };

  const navItems = getNavItems(currentUser.role);
  const isEmerald = currentTenant.themeColor === 'emerald';
  const sidebarBg = isEmerald ? 'bg-slate-900' : 'bg-zinc-900'; 
  const activeClass = isEmerald 
    ? 'bg-emerald-500/10 text-emerald-400 border-r-2 border-emerald-400' 
    : 'bg-orange-500/10 text-orange-400 border-r-2 border-orange-400';
  const mobileActiveClass = isEmerald ? 'text-emerald-400' : 'text-orange-400';
  const logoColor = isEmerald ? 'text-emerald-400' : 'text-orange-400';

  const roleStyles = {
      owner: { bg: 'bg-blue-100', text: 'text-blue-600' },
      counter: { bg: 'bg-orange-100', text: 'text-orange-600' },
      kitchen: { bg: 'bg-red-100', text: 'text-red-600' }
  };
  const roleStyle = roleStyles[currentUser.role] || roleStyles.counter;

  // --- MOBILE BOTTOM NAV ---
  // We pick top 4 items for direct access, others go into "More" menu
  const mobileMainItems = navItems.slice(0, 4);
  const mobileMoreItems = navItems.slice(4);

  return (
    <>
    {/* DESKTOP SIDEBAR */}
    <div className={`hidden md:flex w-20 lg:w-72 ${sidebarBg} text-white flex-col h-screen fixed left-0 top-0 z-30 transition-all duration-300 shadow-2xl border-r border-white/5`}>
      <div className="p-8 flex items-center gap-4">
        <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center backdrop-blur-sm border border-white/5 flex-shrink-0">
          <Coffee size={20} className={logoColor} />
        </div>
        <div className="hidden lg:block overflow-hidden">
            <h1 className="text-xl font-bold tracking-tight text-white leading-none">Verve SaaS</h1>
            <span className="text-xs text-gray-500 font-medium tracking-wider uppercase mt-1 block truncate">{currentTenant.name}</span>
        </div>
      </div>
      
      <nav className="flex-1 py-4 px-4 space-y-1.5 overflow-y-auto">
        {navItems.map((item) => {
           const isActive = currentView === item.view;
           return (
            <button
              key={item.view}
              onClick={() => setView(item.view)}
              className={`w-full flex items-center gap-4 px-4 py-3.5 rounded-lg transition-all duration-200 group
                ${isActive ? `${activeClass} font-semibold` : 'text-gray-400 hover:bg-white/5 hover:text-white'}`}
            >
              <item.icon size={20} className={`transition-colors duration-200 ${isActive ? '' : 'text-gray-500 group-hover:text-white'}`} />
              <span className="hidden lg:block text-sm">{item.label}</span>
            </button>
           );
        })}
      </nav>

      <div className="p-4 border-t border-white/5 bg-black/20">
        {(!isOnline || pendingSyncCount > 0) && (
            <div className={`mb-3 px-3 py-2 rounded-lg flex items-center justify-between text-xs font-bold ${isOnline ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/30' : 'bg-red-500/20 text-red-400 border border-red-500/30'}`}>
                <div className="flex items-center gap-2">
                    {isOnline ? <UploadCloud size={14} className="animate-pulse"/> : <WifiOff size={14} />}
                    <span className="hidden lg:inline">{isOnline ? 'Syncing...' : 'Offline'}</span>
                </div>
                {pendingSyncCount > 0 && <span>{pendingSyncCount} Saved</span>}
            </div>
        )}

        <div className="mb-4 px-1 space-y-2">
            <div className="flex justify-between items-center">
                 {dbConnectionStatus === 'connected' ? (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-green-400 bg-green-900/30 px-2 py-1 rounded-full border border-green-800/50">
                        <Cloud size={10} /> <span className="hidden lg:inline">CLOUD</span>
                    </div>
                ) : (
                    <div className="flex items-center gap-1.5 text-[10px] font-bold text-amber-400 bg-amber-900/30 px-2 py-1 rounded-full border border-amber-800/50">
                        <CloudOff size={10} /> <span className="hidden lg:inline">DEMO</span>
                    </div>
                )}
                {currentUser.role !== 'kitchen' && (
                    <button 
                        onClick={() => setShowShiftManager(true)}
                        className={`flex items-center gap-1.5 text-[10px] font-bold px-2 py-1 rounded-full border transition-colors ${activeShift ? 'bg-blue-900/30 text-blue-400 border-blue-800/50 hover:bg-blue-900/50' : 'bg-gray-800 text-gray-400 border-gray-700 hover:bg-gray-700'}`}
                    >
                        {activeShift ? <Unlock size={10} /> : <Lock size={10} />}
                        <span className="hidden lg:inline">{activeShift ? 'OPEN' : 'CLOSED'}</span>
                    </button>
                )}
            </div>
            {activeShift && currentUser.role !== 'kitchen' && (
                <button 
                    onClick={() => setShowExpenseModal(true)}
                    className="w-full flex items-center justify-center gap-2 px-2 py-1.5 bg-red-900/20 text-red-400 hover:bg-red-900/40 border border-red-800/50 rounded-lg text-[10px] font-bold transition-colors"
                >
                    <DollarSign size={10} /> PETTY CASH
                </button>
            )}
        </div>

        <div className="flex items-center gap-3 mb-4 px-2">
            <div className={`w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold shadow-lg flex-shrink-0 ${roleStyle.bg} ${roleStyle.text} border border-white/10`}>
                {currentUser.name.charAt(0)}
            </div>
            <div className="hidden lg:block overflow-hidden">
                <p className="text-sm font-semibold text-gray-200 truncate">{currentUser.name}</p>
                <p className="text-[10px] text-gray-500 uppercase tracking-widest">{currentUser.role}</p>
            </div>
        </div>
        <button onClick={logout} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-white/5 text-gray-400 hover:bg-red-500/10 hover:text-red-400 hover:border-red-500/20 border border-transparent rounded-lg transition-all text-xs font-semibold uppercase tracking-wide">
          <LogOut size={14} />
          <span className="hidden lg:inline">Sign Out</span>
        </button>
      </div>
    </div>

    {/* MOBILE BOTTOM NAV */}
    <div className="md:hidden fixed bottom-0 left-0 w-full bg-white border-t border-gray-200 z-50 flex justify-around items-center pb-safe pt-2 px-2 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
        {mobileMainItems.map((item) => {
            const isActive = currentView === item.view;
            return (
                <button
                    key={item.view}
                    onClick={() => { setView(item.view); setShowMobileMenu(false); }}
                    className={`flex flex-col items-center justify-center p-2 rounded-xl transition-all ${isActive ? mobileActiveClass : 'text-gray-400'}`}
                >
                    <item.icon size={24} className={isActive ? 'fill-current opacity-20' : ''} strokeWidth={isActive ? 2.5 : 2} />
                    <span className="text-[10px] font-bold mt-1">{item.label}</span>
                </button>
            );
        })}
        
        {mobileMoreItems.length > 0 && (
            <button
                onClick={() => setShowMobileMenu(true)}
                className={`flex flex-col items-center justify-center p-2 rounded-xl text-gray-400`}
            >
                <Menu size={24} />
                <span className="text-[10px] font-bold mt-1">More</span>
            </button>
        )}
    </div>

    {/* MOBILE MENU DRAWER */}
    {showMobileMenu && (
        <div className="fixed inset-0 z-[60] md:hidden">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowMobileMenu(false)}></div>
            <div className="absolute bottom-0 left-0 w-full bg-white rounded-t-3xl p-6 pb-24 animate-slide-up max-h-[85vh] overflow-y-auto">
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h3 className="text-xl font-bold text-gray-900">Menu</h3>
                        <p className="text-sm text-gray-500">{currentTenant.name}</p>
                    </div>
                    <button onClick={() => setShowMobileMenu(false)} className="p-2 bg-gray-100 rounded-full"><X size={20}/></button>
                </div>

                <div className="grid grid-cols-3 gap-4 mb-8">
                    {mobileMoreItems.map(item => (
                        <button
                            key={item.view}
                            onClick={() => { setView(item.view); setShowMobileMenu(false); }}
                            className={`flex flex-col items-center justify-center p-4 rounded-2xl border ${currentView === item.view ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-600 border-gray-100'}`}
                        >
                            <item.icon size={24} className="mb-2" />
                            <span className="text-xs font-bold">{item.label}</span>
                        </button>
                    ))}
                </div>

                <div className="space-y-3 pt-6 border-t border-gray-100">
                    <div className="flex items-center justify-between bg-gray-50 p-4 rounded-xl">
                        <div className="flex items-center gap-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold ${roleStyle.bg} ${roleStyle.text}`}>
                                {currentUser.name.charAt(0)}
                            </div>
                            <div>
                                <p className="font-bold text-gray-900">{currentUser.name}</p>
                                <p className="text-xs text-gray-500 uppercase">{currentUser.role}</p>
                            </div>
                        </div>
                        <button onClick={logout} className="text-red-500 font-bold text-sm">Log Out</button>
                    </div>

                    {activeShift && (
                        <div className="flex gap-3">
                            <button onClick={() => { setShowShiftManager(true); setShowMobileMenu(false); }} className="flex-1 py-3 bg-blue-50 text-blue-600 font-bold rounded-xl text-sm flex items-center justify-center gap-2">
                                <Lock size={16} /> Register
                            </button>
                            <button onClick={() => { setShowExpenseModal(true); setShowMobileMenu(false); }} className="flex-1 py-3 bg-red-50 text-red-600 font-bold rounded-xl text-sm flex items-center justify-center gap-2">
                                <DollarSign size={16} /> Expense
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    )}

    {showShiftManager && <ShiftManager onClose={() => setShowShiftManager(false)} />}
    {showExpenseModal && <ExpenseModal onClose={() => setShowExpenseModal(false)} />}
    </>
  );
};
