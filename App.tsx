
import React, { useEffect } from 'react';
import { CafeProvider, useCafe } from './context/CafeContext';
import { Sidebar } from './components/Sidebar';
import { POS } from './pages/POS';
import { Kitchen } from './pages/Kitchen';
import { MenuManager } from './pages/MenuManager';
import { Dashboard } from './pages/Dashboard';
import { AIAssistant } from './pages/AIAssistant';
import { Login } from './pages/Login';
import { Inventory } from './pages/Inventory';
import { Customers } from './pages/Customers';
import { Settings } from './pages/Settings';
import { Orders } from './pages/Orders';
import { Tables } from './pages/Tables';
import { Staff } from './pages/Staff';
import { AppView, UserRole } from './types';
import { Loader2 } from 'lucide-react';

// SECURITY CONFIGURATION
const ROLE_PERMISSIONS: Record<UserRole, AppView[]> = {
  owner: Object.values(AppView),
  counter: [AppView.POS, AppView.ORDERS, AppView.CUSTOMERS, AppView.TABLES, AppView.STAFF], // Counter can access staff for Clock In
  kitchen: [AppView.KITCHEN]
};

const MainContent: React.FC = () => {
  const { currentView, isLoading, currentUser, setView } = useCafe();

  // Route Guard Effect
  useEffect(() => {
    if (!isLoading && currentUser) {
      const allowedViews = ROLE_PERMISSIONS[currentUser.role] || [];
      if (!allowedViews.includes(currentView)) {
        // Redirect unauthorized access to the first allowed view (usually POS or Kitchen)
        console.warn(`[SECURITY] Unauthorized access attempt to ${currentView} by ${currentUser.role}`);
        setView(allowedViews[0] || AppView.LOGIN);
      }
    }
  }, [currentView, currentUser, isLoading]);

  // Show a full screen loader while validating session or performing auth actions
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

  // Strict Auth Guard: If not loading and no user, force Login
  if (!currentUser) {
      return <Login />;
  }

  if (currentView === AppView.LOGIN) {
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
          CRITICAL FIX: Removed 'transition-all' from main tag. 
          Transitions on layout containers create new stacking contexts that trap 'fixed' children.
      */}
      <main className="flex-1 ml-20 lg:ml-72 h-full relative overflow-hidden">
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
