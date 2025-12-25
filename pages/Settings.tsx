
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { api } from '../services/api';
import { PageLayout } from '../components/PageLayout';
import { Printer, Server, CloudUpload, Loader2, Download, ToggleLeft, ToggleRight, Percent, Receipt } from 'lucide-react';
import { PinPad } from '../components/PinPad';

export const Settings: React.FC = () => {
  const { currentTenant, seedDatabase, dbConnectionStatus, menu, inventory, customers, orders, taxEnabled, setTaxEnabled, receiptFooter, setReceiptFooter } = useCafe();
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState<boolean | null>(null);
  const [seedError, setSeedError] = useState('');
  const [exporting, setExporting] = useState(false);
  
  // Security State
  const [showPin, setShowPin] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ fn: () => void } | null>(null);
  
  // Persistent Printer State
  const [printerIp, setPrinterIp] = useState(() => localStorage.getItem('verve_printer_ip') || '');

  useEffect(() => {
    localStorage.setItem('verve_printer_ip', printerIp);
  }, [printerIp]);

  const executeAuthorizedAction = () => {
      if (pendingAction && pendingAction.fn) {
          pendingAction.fn();
      }
      setPendingAction(null);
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
      <PinPad isOpen={showPin} onClose={() => { setShowPin(false); setPendingAction(null); }} onSuccess={executeAuthorizedAction} title="AUTHORIZATION" />
      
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
          </div>

          {/* SIDEBAR */}
          <div className="space-y-6">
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
