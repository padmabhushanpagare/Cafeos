
import React, { useEffect, useState } from 'react';
import { CafeProvider, useCafe } from './context/CafeContext.tsx';
import { Sidebar } from './components/Sidebar.tsx';
import { POS } from './pages/POS.tsx';
import { Kitchen } from './pages/Kitchen.tsx';
import { MenuManager } from './pages/MenuManager.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { AIAssistant } from './pages/AIAssistant.tsx';
import { Login } from './pages/Login.tsx';
import { Inventory } from './pages/Inventory.tsx';
import { Customers } from './pages/Customers.tsx';
import { Settings } from './pages/Settings.tsx';
import { Orders } from './pages/Orders.tsx';
import { Tables } from './pages/Tables.tsx';
import { Staff } from './pages/Staff.tsx';
import { AppView, UserRole } from './types.ts';
import { Loader2, WifiOff, AlertTriangle, CheckCircle2, Server, ShieldCheck, Database, PlayCircle } from 'lucide-react';
import { unlockAudio } from './utils/sound.ts';
import { isConfigured } from './services/supabase.ts';

// SECURITY CONFIGURATION
const ROLE_PERMISSIONS: Record<UserRole, AppView[]> = {
  owner: Object.values(AppView),
  counter: [AppView.POS, AppView.ORDERS, AppView.CUSTOMERS, AppView.TABLES, AppView.STAFF],
  kitchen: [AppView.KITCHEN]
};

const ConfigGuard: React.FC<{ onBypass: () => void }> = ({ onBypass }) => {
    // Safe access for debug display
    const checkEnv = (key: string) => {
        try {
            // @ts-ignore
            if (import.meta.env && import.meta.env[key]) return 'Set (Meta)';
        } catch {}
        if (typeof process !== 'undefined' && process.env && process.env[key]) return 'Set (Process)';
        return 'Missing';
    };

    return (
        <div className="h-screen w-screen bg-gray-900 text-white flex items-center justify-center p-8 font-sans">
            <div className="max-w-md text-center">
                <div className="w-20 h-20 bg-gray-800 rounded-3xl flex items-center justify-center mx-auto mb-8 border border-gray-700 shadow-xl">
                    <Database size={32} className="text-gray-400" />
                </div>
                <h1 className="text-3xl font-black mb-2 tracking-tight">System Configuration</h1>
                <p className="text-gray-400 mb-8 leading-relaxed text-sm">
                    Cloud database connection is not configured. <br/>
                    You can run Verve in <strong className="text-white">Offline Demo Mode</strong> or connect a database.
                </p>
                
                <div className="space-y-3 mb-8">
                    <button 
                      onClick={onBypass} 
                      className="w-full py-4 bg-white text-gray-900 font-bold rounded-xl hover:bg-gray-100 transition-all flex items-center justify-center gap-2 shadow-lg hover:scale-[1.02]"
                    >
                        <PlayCircle size={20} /> Launch Demo Mode
                    </button>
                    
                    <button 
                      onClick={() => window.location.reload()} 
                      className="w-full py-4 bg-gray-800 text-gray-300 font-bold rounded-xl hover:bg-gray-700 transition-colors border border-gray-700"
                    >
                        Retry Connection
                    </button>
                </div>

                <div className="bg-black/30 p-4 rounded-xl text-left border border-white/5 space-y-2">
                    <div className="flex justify-between items-center text-[10px] uppercase font-bold tracking-wider text-gray-500 mb-2">
                        <span>Environment Status</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-400 font-mono">SUPABASE_URL</span>
                        <span className={`px-2 py-0.5 rounded ${checkEnv('VITE_SUPABASE_URL') !== 'Missing' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>{checkEnv('VITE_SUPABASE_URL')}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                        <span className="text-gray-400 font-mono">SUPABASE_KEY</span>
                        <span className={`px-2 py-0.5 rounded ${checkEnv('VITE_SUPABASE_ANON_KEY') !== 'Missing' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>{checkEnv('VITE_SUPABASE_ANON_KEY')}</span>
                    </div>
                </div>
            </div>
        </div>
    );
}

const LoadingScreen: React.FC<{ status: string, showRetry: boolean, onRetry: () => void }> = ({ status, showRetry, onRetry }) => (
    <div className="h-screen w-screen bg-gray-50 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center w-full max-w-sm px-8">
            <div className="w-16 h-16 bg-white rounded-2xl flex items-center justify-center shadow-xl shadow-indigo-100 mb-8 border border-indigo-50">
                <Loader2 size={32} className="text-indigo-600 animate-spin" />
            </div>
            
            <h2 className="text-xl font-bold text-gray-900 mb-2">Verve OS</h2>
            <p className="text-sm text-gray-500 font-medium mb-8 text-center">{status}</p>
            
            <div className="w-full bg-gray-200 h-1.5 rounded-full overflow-hidden mb-8">
                <div className="h-full bg-indigo-600 rounded-full animate-[slide-left_1.5s_ease-in-out_infinite]"></div>
            </div>

            {showRetry && (
                <button 
                  onClick={onRetry}
                  className="w-full py-3 bg-white border border-gray-200 text-gray-700 font-bold rounded-xl shadow-sm hover:bg-gray-50 transition-all flex items-center justify-center gap-2 text-sm animate-fade-in"
                >
                    <WifiOff size={16} /> Continue Offline
                </button>
            )}
        </div>
    </div>
);

const MainContent: React.FC = () => {
  const { currentView, isLoading, currentUser, setView, forceOfflineMode } = useCafe();
  const [showRetry, setShowRetry] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState("Booting System...");
  const [bypassConfig, setBypassConfig] = useState(false);

  // Update loading text based on time/state
  useEffect(() => {
      if (isLoading) {
          const statuses = [
              "Initializing Core Services...",
              "Establishing Secure Connection...",
              "Syncing Local Database...",
              "Verifying User Credentials..."
          ];
          let i = 0;
          const interval = setInterval(() => {
              setLoadingStatus(statuses[i]);
              i = (i + 1) % statuses.length;
          }, 800);
          
          const timer = setTimeout(() => setShowRetry(true), 5000);
          return () => { clearInterval(interval); clearTimeout(timer); };
      }
  }, [isLoading]);

  // Audio Unlock Listener
  useEffect(() => {
    const unlock = () => {
        unlockAudio();
        window.removeEventListener('click', unlock);
        window.removeEventListener('touchstart', unlock);
    };
    window.addEventListener('click', unlock);
    window.addEventListener('touchstart', unlock);
    return () => {
        window.removeEventListener('click', unlock);
        window.removeEventListener('touchstart', unlock);
    }
  }, []);

  // View Permission Guard
  useEffect(() => {
    if (!isLoading && currentUser) {
      const allowedViews = ROLE_PERMISSIONS[currentUser.role] || [];
      if (!allowedViews.includes(currentView)) {
        setView(allowedViews[0] || AppView.LOGIN);
      }
    }
  }, [currentView, currentUser, isLoading]);

  const renderView = () => {
    switch (currentView) {
      case AppView.POS: return <POS />;
      case AppView.TABLES: return <Tables />;
      case AppView.ORDERS: return <Orders />;
      case AppView.KITCHEN: return <Kitchen />;
      case AppView.MENU: return <MenuManager />;
      case AppView.DASHBOARD: return <Dashboard />;
      case AppView.AI_ASSISTANT: return <AIAssistant />;
      case AppView.INVENTORY: return <Inventory />;
      case AppView.CUSTOMERS: return <Customers />;
      case AppView.STAFF: return <Staff />;
      case AppView.SETTINGS: return <Settings />;
      default: return <POS />;
    }
  };

  // --- RENDER LOGIC ---
  // To avoid "Rendered fewer hooks than expected" (Error #310), we must not have early returns 
  // that precede hooks. All hooks above this line are safe.
  
  if (!isConfigured() && !bypassConfig) {
      return <ConfigGuard onBypass={() => setBypassConfig(true)} />;
  }

  if (isLoading) {
      return <LoadingScreen status={loadingStatus} showRetry={showRetry} onRetry={forceOfflineMode} />;
  }

  if (!currentUser || currentView === AppView.LOGIN) {
      return <Login />;
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      <main className="flex-1 ml-0 md:ml-20 lg:ml-72 h-full relative overflow-hidden transition-all duration-300">
        {renderView()}
      </main>
    </div>
  );
};

const App: React.FC = () => {
  return (
    <CafeProvider>
      <MainContent />
    </CafeProvider>
  );
};

export default App;
