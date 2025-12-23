
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { api } from '../services/api';
import { PageLayout } from '../components/PageLayout';
import { Trash2, Printer, Server, Save, CloudUpload, Loader2, CheckCircle, AlertTriangle, UserX, Database, LayoutTemplate, Download, ToggleLeft, ToggleRight, Percent, Receipt, Rocket, ShieldCheck, Users, Utensils } from 'lucide-react';
import { PinPad } from '../components/PinPad';

export const Settings: React.FC = () => {
  const { currentTenant, factoryReset, seedDatabase, dbConnectionStatus, clearAllCustomers, wipeData, menu, inventory, customers, orders, currentUser, taxEnabled, setTaxEnabled, employees, receiptFooter, setReceiptFooter } = useCafe();
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState<boolean | null>(null);
  const [seedError, setSeedError] = useState('');
  const [wiping, setWiping] = useState(false);
  const [clearingCust, setClearingCust] = useState(false);
  const [exporting, setExporting] = useState(false);
  
  // Security State
  const [showPin, setShowPin] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ fn: () => void } | null>(null);
  
  // Persistent Printer State
  const [printerIp, setPrinterIp] = useState(() => localStorage.getItem('verve_printer_ip') || '');

  useEffect(() => {
    localStorage.setItem('verve_printer_ip', printerIp);
  }, [printerIp]);

  // Readiness Logic
  const checklist = [
    { label: 'Menu Items Configured', status: menu.length > 0, icon: Utensils },
    { label: 'Inventory Stock Loaded', status: inventory.length > 0, icon: Database },
    { label: 'Staff PINs Assigned', status: employees.length > 0, icon: Users },
    { label: 'GST Configuration Set', status: true, icon: Percent },
    { label: 'Cloud Database Online', status: dbConnectionStatus === 'connected', icon: ShieldCheck },
  ];

  const readyPercentage = Math.round((checklist.filter(c => c.status).length / checklist.length) * 100);

  const executeAuthorizedAction = () => {
      if (pendingAction && pendingAction.fn) {
          pendingAction.fn();
      }
      setPendingAction(null);
  };

  const requestAuthorization = (action: () => void) => {
      setPendingAction({ fn: action });
      setShowPin(true);
  };

  const handleReset = () => {
    if (confirm("This will log you out and clear local device settings. Your cloud data will remain safe. Proceed?")) {
        factoryReset();
    }
  };

  const handleSeed = async () => {
      setSeeding(true);
      setSeedSuccess(null);
      setSeedError('');
      try {
          await seedDatabase();
          setSeedSuccess(true);
      } catch (e) {
          console.error(e);
          setSeedSuccess(false);
          setSeedError((e as Error).message);
      } finally {
          setSeeding(false);
      }
  };
  
  const handleClearCustomers = async () => {
      if (!confirm("Are you sure you want to delete ALL customers? This cannot be undone.")) return;
      setClearingCust(true);
      try {
          await clearAllCustomers();
          alert("Customer database cleared.");
      } catch(e) {
          alert("Failed to clear customers.");
      } finally {
          setClearingCust(false);
      }
  }

  const handleWipeData = async () => {
      const isDemo = currentUser?.id === 'demo-owner-1';
      const warningText = isDemo 
        ? "DEMO MODE: This will clear your current session view."
        : "WARNING: This will PERMANENTLY DELETE ALL data from the Cloud. This cannot be undone.";
      const confirmText = prompt(`${warningText}\n\nType 'DELETE' to confirm:`);
      if (confirmText?.toUpperCase() !== 'DELETE') return;
      setWiping(true);
      try { await wipeData(); } catch(e) {} finally { setWiping(false); }
  }

  const handleExport = async () => {
      if(!currentTenant) return;
      setExporting(true);
      try {
          const logs = await api.getInventoryLogs(currentTenant.id, 0, 1000);
          const data = { tenant: currentTenant, exportedAt: new Date().toISOString(), menu, inventory, customers, orders, logs };
          const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `verve_backup_${currentTenant.id}.json`;
          a.click();
      } catch(e) { alert("Export failed."); } finally { setExporting(false); }
  }

  return (
    <PageLayout title="System Settings" subtitle="Configure your Verve SaaS Environment">
      <PinPad isOpen={showPin} onClose={() => { setShowPin(false); setPendingAction(null); }} onSuccess={executeAuthorizedAction} title="DANGER ZONE AUTHORIZATION" />
      
      <div className="max-w-4xl grid grid-cols-1 lg:grid-cols-3 gap-8 pb-20">
          
          <div className="lg:col-span-2 space-y-6">
              {/* Tenant Info */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2"><Server size={20} /> Workspace Identity</h3>
                  <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                      <div><span className="block text-gray-500">Business Name</span><span className="font-bold">{currentTenant?.name}</span></div>
                      <div><span className="block text-gray-500">Cloud Status</span><span className={`font-bold ${dbConnectionStatus === 'connected' ? 'text-green-600' : 'text-red-600'}`}>{dbConnectionStatus === 'connected' ? 'Connected' : 'Offline'}</span></div>
                  </div>
                  <div className="pt-4 border-t border-gray-100 flex justify-between">
                      <button onClick={handleExport} disabled={exporting} className="flex items-center gap-2 text-xs font-bold text-blue-600 hover:underline">{exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Back up Cloud Data</button>
                  </div>
              </div>

              {/* Billing & Tax Settings */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2"><Receipt size={20} /> Billing & Tax</h3>
                  <div className="space-y-4">
                      <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100">
                          <div className="flex items-center gap-4">
                              <div className={`p-3 rounded-xl ${taxEnabled ? 'bg-green-100 text-green-600' : 'bg-gray-200 text-gray-400'}`}><Percent size={20} /></div>
                              <div><p className="font-bold text-gray-900 text-sm">Apply GST (5%)</p><p className="text-[10px] text-gray-500">Default tax on all receipts.</p></div>
                          </div>
                          <button onClick={() => setTaxEnabled(!taxEnabled)} className={`transition-colors ${taxEnabled ? 'text-green-600' : 'text-gray-400'}`}>
                              {taxEnabled ? <ToggleRight size={44} /> : <ToggleLeft size={44} />}
                          </button>
                      </div>
                      
                      <div>
                          <label className="block text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">Receipt Footer Message</label>
                          <input 
                            type="text" 
                            placeholder="Thank You! Visit Again." 
                            value={receiptFooter} 
                            onChange={(e) => setReceiptFooter(e.target.value)} 
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm" 
                          />
                      </div>
                  </div>
              </div>

              {/* Printer Stations */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2"><Printer size={20} /> Printer Setup</h3>
                  <div>
                      <label className="block text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">Thermal Receipt Printer IP</label>
                      <input type="text" placeholder="192.168.1.100" value={printerIp} onChange={(e) => setPrinterIp(e.target.value)} className="w-full max-w-sm p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-mono" />
                      <p className="text-[10px] text-gray-400 mt-2 italic">Leave blank to use standard browser printing.</p>
                  </div>
              </div>

              {/* Danger Zone */}
              <div className="bg-red-50 p-6 rounded-2xl border border-red-100">
                  <h3 className="text-lg font-bold text-red-900 mb-2 flex items-center gap-2"><Trash2 size={20} /> System Recovery</h3>
                  <p className="text-red-700 text-xs mb-4 leading-relaxed">Caution: These actions cannot be undone. Always export a backup before wiping.</p>
                  <div className="flex flex-wrap gap-3">
                      <button onClick={() => requestAuthorization(handleReset)} className="px-4 py-2 bg-white border border-red-200 text-red-600 text-xs font-bold rounded-lg shadow-sm hover:bg-red-100">Reset Local App</button>
                      <button onClick={() => requestAuthorization(handleWipeData)} disabled={wiping} className="px-4 py-2 bg-red-600 text-white text-xs font-bold rounded-lg shadow-sm hover:bg-red-700">Wipe Cloud Data</button>
                  </div>
              </div>
          </div>

          {/* SIDEBAR: Production Checklist */}
          <div className="space-y-6">
              <div className="bg-gray-900 text-white p-6 rounded-3xl shadow-xl relative overflow-hidden">
                  <div className="absolute top-0 right-0 p-4 opacity-20"><Rocket size={60} /></div>
                  <h3 className="text-xl font-bold mb-1 relative z-10">Launch Guide</h3>
                  <p className="text-gray-400 text-xs mb-6 relative z-10">Complete these steps to go live.</p>
                  
                  <div className="space-y-4 relative z-10">
                      <div className="flex justify-between items-center mb-2">
                          <span className="text-[10px] font-bold text-gray-400 uppercase">Readiness Score</span>
                          <span className="text-xl font-black text-emerald-400">{readyPercentage}%</span>
                      </div>
                      <div className="w-full h-2 bg-white/10 rounded-full mb-6">
                          <div className="h-full bg-emerald-500 rounded-full transition-all duration-1000" style={{ width: `${readyPercentage}%` }}></div>
                      </div>

                      {checklist.map((item, idx) => (
                          <div key={idx} className={`flex items-center gap-3 p-3 rounded-xl border ${item.status ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-white/5 border-white/10 text-gray-400'}`}>
                              <item.icon size={16} />
                              <span className="text-xs font-bold flex-1">{item.label}</span>
                              {item.status ? <CheckCircle size={16} /> : <div className="w-4 h-4 rounded-full border-2 border-white/20"></div>}
                          </div>
                      ))}
                  </div>

                  {readyPercentage === 100 ? (
                      <div className="mt-8 bg-emerald-500 p-4 rounded-2xl text-center font-bold animate-bounce shadow-lg shadow-emerald-500/30">
                          Ready for Production!
                      </div>
                  ) : (
                      <div className="mt-8 text-center text-xs text-gray-500 font-medium">
                          Finish {checklist.length - checklist.filter(c=>c.status).length} more tasks.
                      </div>
                  )}
              </div>

              <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                  <h4 className="font-bold text-gray-900 text-sm mb-4 flex items-center gap-2 text-indigo-600"><CloudUpload size={16}/> Initial Sync</h4>
                  <p className="text-xs text-gray-500 mb-4 leading-relaxed">If this is a fresh setup, you can seed the database with industry-standard menu items.</p>
                  <button onClick={handleSeed} disabled={seeding || dbConnectionStatus !== 'connected'} className="w-full py-3 bg-indigo-50 text-indigo-700 font-bold rounded-xl text-xs hover:bg-indigo-100 flex justify-center items-center gap-2">
                      {seeding ? <Loader2 size={14} className="animate-spin" /> : 'Populate Demo Data'}
                  </button>
                  {seedSuccess && <p className="text-[10px] text-green-600 font-bold mt-2 text-center">✓ Data Seeded Successfully</p>}
              </div>
          </div>
      </div>
    </PageLayout>
  );
};