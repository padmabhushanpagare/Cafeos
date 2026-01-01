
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
import { Reservations } from './pages/Reservations.tsx';
import { Reports } from './pages/Reports.tsx';
import { PrintOrder } from './pages/PrintOrder.tsx';
import { TableMenu } from './pages/public/TableMenu.tsx';
import { AppView } from './types.ts';
import { Loader2 } from 'lucide-react';
import { unlockAudio } from './utils/sound.ts';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';

const LoadingScreen: React.FC<{ status: string }> = ({ status }) => (
    <div className="h-screen w-screen bg-gray-50 dark:bg-gray-900 flex items-center justify-center font-sans">
        <div className="flex flex-col items-center w-full max-w-sm px-8">
            <div className="w-16 h-16 bg-white dark:bg-gray-800 rounded-2xl flex items-center justify-center shadow-xl shadow-indigo-100 dark:shadow-none mb-8 border border-indigo-50 dark:border-gray-700">
                <Loader2 size={32} className="text-indigo-600 dark:text-indigo-400 animate-spin" />
            </div>
            
            <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-2">Verve OS</h2>
            <p className="text-sm text-gray-500 dark:text-gray-400 font-medium mb-8 text-center">{status}</p>
            
            <div className="w-full bg-gray-200 dark:bg-gray-700 h-1.5 rounded-full overflow-hidden mb-8">
                <div className="h-full bg-indigo-600 rounded-full animate-[slide-left_1.5s_ease-in-out_infinite]"></div>
            </div>
        </div>
    </div>
);

const MainContent: React.FC = () => {
  const { currentView, isLoading, currentUser, setView } = useCafe();
  const [loadingStatus, setLoadingStatus] = useState("Booting System...");

  // Update loading text based on time/state
  useEffect(() => {
      if (isLoading) {
          const statuses = [
              "Initializing Core Services...",
              "Establishing Secure Connection...",
              "Syncing Database...",
              "Verifying User Credentials..."
          ];
          let i = 0;
          const interval = setInterval(() => {
              setLoadingStatus(statuses[i]);
              i = (i + 1) % statuses.length;
          }, 800);
          
          return () => clearInterval(interval);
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

  // --- ROUTE INTERCEPTION ---
  const path = window.location.pathname;
  const params = new URLSearchParams(window.location.search);
  const printMode = params.get('print') === 'order';
  const printOrderId = params.get('id');

  // Public Menu Route: /menu/tenantId/tableId
  if (path.startsWith('/menu/')) {
      const parts = path.split('/');
      const tenantId = parts[2];
      const tableId = parts[3];
      if (tenantId && tableId) {
          return <TableMenu tenantId={tenantId} tableId={tableId} />;
      }
  }

  if (isLoading) {
      return <LoadingScreen status={printMode ? "Loading Receipt..." : loadingStatus} />;
  }

  // Handle Print Route specifically
  if (printMode && printOrderId) {
      if (!currentUser) return <Login />; // Auth required for RLS
      return <PrintOrder orderId={printOrderId} />;
  }

  if (!currentUser || currentView === AppView.LOGIN) {
      return <Login />;
  }

  const renderView = () => {
    // RBAC: Defined allowed roles for specific views
    const FRONT_OF_HOUSE = ['owner', 'manager', 'staff', 'counter'] as const;
    const BACK_OF_HOUSE = ['owner', 'manager', 'kitchen', 'staff', 'counter'] as const; 
    const MANAGEMENT = ['owner', 'manager'] as const;

    switch (currentView) {
      case AppView.POS: 
        return <ProtectedRoute allowedRoles={[...FRONT_OF_HOUSE]}><POS /></ProtectedRoute>;
      case AppView.TABLES: 
        return <ProtectedRoute allowedRoles={[...FRONT_OF_HOUSE]}><Tables /></ProtectedRoute>;
      case AppView.ORDERS: 
        return <ProtectedRoute allowedRoles={[...FRONT_OF_HOUSE]}><Orders /></ProtectedRoute>;
      case AppView.KITCHEN: 
        return <ProtectedRoute allowedRoles={[...BACK_OF_HOUSE]}><Kitchen /></ProtectedRoute>;
      case AppView.MENU: 
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><MenuManager /></ProtectedRoute>;
      case AppView.DASHBOARD: 
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><Dashboard /></ProtectedRoute>;
      case AppView.AI_ASSISTANT: 
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><AIAssistant /></ProtectedRoute>;
      case AppView.INVENTORY: 
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><Inventory /></ProtectedRoute>;
      case AppView.CUSTOMERS: 
        return <ProtectedRoute allowedRoles={[...FRONT_OF_HOUSE]}><Customers /></ProtectedRoute>;
      case AppView.STAFF: 
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><Staff /></ProtectedRoute>;
      case AppView.SETTINGS: 
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><Settings /></ProtectedRoute>;
      case 'RESERVATIONS' as AppView:
        return <ProtectedRoute allowedRoles={[...FRONT_OF_HOUSE]}><Reservations /></ProtectedRoute>;
      case 'REPORTS' as AppView:
        return <ProtectedRoute allowedRoles={[...MANAGEMENT]}><Reports /></ProtectedRoute>;
      default: return <POS />;
    }
  };

  return (
    <div className="flex h-screen bg-gray-50 dark:bg-black">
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
