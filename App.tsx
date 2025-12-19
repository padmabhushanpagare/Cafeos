
import React, { useEffect } from 'react';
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
import { Loader2 } from 'lucide-react';

// SECURITY CONFIGURATION
const ROLE_PERMISSIONS: Record<UserRole, AppView[]> = {
  owner: Object.values(AppView),
  counter: [AppView.POS, AppView.ORDERS, AppView.CUSTOMERS, AppView.TABLES, AppView.STAFF],
  kitchen: [AppView.KITCHEN]
};

const MainContent: React.FC = () => {
  const { currentView, isLoading, currentUser, setView } = useCafe();

  useEffect(() => {
    if (!isLoading && currentUser) {
      const allowedViews = ROLE_PERMISSIONS[currentUser.role] || [];
      if (!allowedViews.includes(currentView)) {
        setView(allowedViews[0] || AppView.LOGIN);
      }
    }
  }, [currentView, currentUser, isLoading]);

  if (isLoading) {
      return (
          <div className="h-screen w-screen bg-gray-50 flex items-center justify-center">
              <div className="flex flex-col items-center gap-4">
                  <Loader2 size={40} className="text-gray-900 animate-spin" />
                  <p className="text-gray-500 font-medium animate-pulse">Initializing Verve OS...</p>
              </div>
          </div>
      );
  }

  if (!currentUser || currentView === AppView.LOGIN) {
      return <Login />;
  }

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

  return (
    <div className="flex h-screen bg-gray-50">
      <Sidebar />
      {/* 
          Margin Logic: 
          - ml-0 on mobile (no sidebar)
          - md:ml-20 (tablet sidebar)
          - lg:ml-72 (desktop sidebar)
          - pb-24 on mobile (bottom nav space)
          - md:pb-0 on desktop
      */}
      <main className="flex-1 ml-0 md:ml-20 lg:ml-72 h-full relative overflow-hidden pb-20 md:pb-0 transition-all duration-300">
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
