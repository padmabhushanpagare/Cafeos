import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { api } from '../services/api';
import { PageLayout } from '../components/PageLayout';
import { Printer, Server, CloudUpload, Loader2, Download, ToggleLeft, ToggleRight, Percent, Receipt, Database, CheckCircle2, XCircle, AlertTriangle, PlayCircle, Usb, Plus, Store, Palette, Tag, Save, Trash2, Edit2, X, RefreshCw, AlertOctagon } from 'lucide-react';
import { PinPad } from '../components/PinPad';
import { supabase } from '../services/supabase';
import { SubOutlet } from '../types';
import { offlineSync } from '../services/offlineSync';

export const Settings: React.FC = () => {
  const { currentTenant, seedDatabase, dbConnectionStatus, menu, inventory, customers, orders, taxEnabled, setTaxEnabled, receiptFooter, setReceiptFooter, usbPrinter, setUsbPrinter, updateSubOutlets, showToast } = useCafe();
  const [seeding, setSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState<boolean | null>(null);
  const [seedError, setSeedError] = useState('');
  const [exporting, setExporting] = useState(false);
  
  // Diagnostics State
  const [runningDiag, setRunningDiag] = useState(false);
  const [diagResults, setDiagResults] = useState<Record<string, boolean>>({});
  
  // Security State
  const [showPin, setShowPin] = useState(false);
  const [pendingAction, setPendingAction] = useState<{ fn: () => void } | null>(null);
  
  // Persistent Printer IP (Network Fallback)
  const [printerIp, setPrinterIp] = useState(() => localStorage.getItem('verve_printer_ip') || '');

  // Sub-Outlet Config State
  const [showOutletModal, setShowOutletModal] = useState(false);
  const [editingOutlet, setEditingOutlet] = useState<Partial<SubOutlet>>({ name: '', categories: [], themeColor: 'orange' });
  const [savingOutlet, setSavingOutlet] = useState(false);

  // Sync Recovery State
  const [failedSyncQueue, setFailedSyncQueue] = useState<any[]>([]);
  const [confirmClearAllSync, setConfirmClearAllSync] = useState(false);

  useEffect(() => {
    localStorage.setItem('verve_printer_ip', printerIp);
  }, [printerIp]);

  useEffect(() => {
    const loadFailedQueue = () => setFailedSyncQueue(offlineSync.getFailedQueue());
    loadFailedQueue();
    window.addEventListener('verve-sync-update', loadFailedQueue);
    return () => window.removeEventListener('verve-sync-update', loadFailedQueue);
  }, []);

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
          showToast("Backup exported successfully.", "success");
      } catch(e) { showToast("Export failed.", "error"); } finally { setExporting(false); }
  }

  const handleConnectPrinter = async () => {
      try {
          const device = await navigator.usb.requestDevice({ filters: [] }); // Empty filters to see all devices, or specific VendorID
          if (device) {
              setUsbPrinter(device);
              showToast("USB Printer connected.", "success");
          }
      } catch (e) {
          console.error(e);
          showToast("Could not connect to USB device. Ensure you are on HTTPS and using Chrome.", "error");
      }
  };

  const runDiagnostics = async () => {
      setRunningDiag(true);
      const results: Record<string, boolean> = {};
      
      try {
          // Check Tables
          const { error: t1 } = await supabase.from('menu_items').select('id').limit(1);
          results['Table: Menu Items'] = !t1;
          
          const { error: t2 } = await supabase.from('orders').select('id').limit(1);
          results['Table: Orders'] = !t2;
          
          const { error: t3 } = await supabase.from('inventory').select('id').limit(1);
          results['Table: Inventory'] = !t3;

          // Check RPC
          const { error: rpc1 } = await supabase.rpc('place_order_v2', { 
              p_org_id: 'test', p_user_id: null, p_table_number: 't1', 
              p_items: [], p_total: 0, p_payment_method: 'cash', p_order_source: 'test', p_shift_id: null
          });
          
          results['Function: place_order_v2'] = !(rpc1 && rpc1.code === '42883');

      } catch (e) {
          console.error(e);
      }
      
      setDiagResults(results);
      setRunningDiag(false);
  };

  // --- SUB-OUTLET HANDLERS ---
  const availableCategories: string[] = Array.from(new Set(menu.map(m => m.category as string)));

  const handleSaveOutlet = async () => {
      if (!editingOutlet.name) {
          showToast("Name is required", "error");
          return;
      }
      setSavingOutlet(true);
      
      try {
          const existingOutlets = currentTenant?.subOutlets || [];
          let newOutlets = [...existingOutlets];
          
          const outletToSave = {
              ...editingOutlet,
              id: editingOutlet.id || crypto.randomUUID(),
              categories: editingOutlet.categories || []
          } as SubOutlet;

          if (editingOutlet.id) {
              // Update existing
              newOutlets = newOutlets.map(o => o.id === editingOutlet.id ? outletToSave : o);
          } else {
              // Add new
              newOutlets.push(outletToSave);
          }

          await updateSubOutlets(newOutlets);
          showToast("Brand configuration updated!", "success");
          setShowOutletModal(false);
      } catch (e) {
          const msg = e instanceof Error ? e.message : "Failed to save outlet";
          showToast(msg, "error");
      } finally {
          setSavingOutlet(false);
      }
  };

  const handleDeleteOutlet = async (id: string) => {
      const existingOutlets = currentTenant?.subOutlets || [];
      const newOutlets = existingOutlets.filter(o => o.id !== id);
      
      try {
          await updateSubOutlets(newOutlets);
          showToast("Outlet removed", "success");
      } catch (e) {
          showToast("Failed to remove outlet", "error");
      }
  };

  const toggleCategory = (cat: string) => {
      const currentCats = editingOutlet.categories || [];
      if (currentCats.includes(cat)) {
          setEditingOutlet(prev => ({ ...prev, categories: currentCats.filter(c => c !== cat) }));
      } else {
          setEditingOutlet(prev => ({ ...prev, categories: [...currentCats, cat] }));
      }
  };

  return (
    <PageLayout title="System Settings" subtitle="Configure your Verve SaaS Environment">
      <PinPad isOpen={showPin} onClose={() => { setShowPin(false); setPendingAction(null); }} onSuccess={executeAuthorizedAction} title="AUTHORIZATION" />
      
      {/* BRAND CONFIG MODAL */}
      {showOutletModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90vh]">
                  <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <h3 className="text-xl font-bold text-gray-900">{editingOutlet.id ? 'Edit Outlet' : 'Add New Outlet'}</h3>
                      <button onClick={() => setShowOutletModal(false)} className="p-2 hover:bg-gray-200 rounded-full transition-colors"><X size={20} /></button>
                  </div>
                  
                  <div className="p-6 space-y-6 flex-1 overflow-y-auto">
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Brand Name</label>
                          <input 
                            className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" 
                            placeholder="e.g. The Dessert Corner"
                            value={editingOutlet.name}
                            onChange={e => setEditingOutlet(prev => ({ ...prev, name: e.target.value }))}
                          />
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Theme Color</label>
                              <div className="relative">
                                  <Palette className="absolute left-3 top-3 text-gray-400" size={16} />
                                  <select 
                                    className="w-full pl-10 p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 appearance-none"
                                    value={editingOutlet.themeColor}
                                    onChange={e => setEditingOutlet(prev => ({ ...prev, themeColor: e.target.value }))}
                                  >
                                      <option value="orange">Orange</option>
                                      <option value="emerald">Emerald</option>
                                      <option value="rose">Rose</option>
                                      <option value="blue">Blue</option>
                                      <option value="indigo">Indigo</option>
                                  </select>
                              </div>
                          </div>
                      </div>

                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5">Receipt Header Override</label>
                          <input 
                            className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" 
                            placeholder="Optional (e.g. SWEET TOOTH)"
                            value={editingOutlet.receiptHeader || ''}
                            onChange={e => setEditingOutlet(prev => ({ ...prev, receiptHeader: e.target.value }))}
                          />
                      </div>

                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-3">Associated Categories</label>
                          <div className="flex flex-wrap gap-2">
                              {availableCategories.map(cat => {
                                  const isSelected = editingOutlet.categories?.includes(cat);
                                  return (
                                      <button 
                                        key={cat}
                                        onClick={() => toggleCategory(cat)}
                                        className={`px-3 py-2 rounded-lg text-xs font-bold border transition-all ${isSelected ? 'bg-indigo-100 border-indigo-200 text-indigo-700' : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'}`}
                                      >
                                          {cat}
                                      </button>
                                  );
                              })}
                          </div>
                          <p className="text-[10px] text-gray-400 mt-2">Items in these categories will belong to this outlet.</p>
                      </div>
                  </div>

                  <div className="p-6 border-t border-gray-100 bg-gray-50 flex gap-3">
                      <button onClick={handleSaveOutlet} disabled={savingOutlet} className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-colors flex items-center justify-center gap-2">
                          {savingOutlet ? <Loader2 className="animate-spin" size={18} /> : 'Save Configuration'}
                      </button>
                  </div>
              </div>
          </div>
      )}

      <div className="max-w-6xl grid grid-cols-1 lg:grid-cols-3 gap-8 pb-20">
          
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

              {/* Brand Configuration */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <div className="flex justify-between items-start mb-6">
                      <div>
                          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Store size={20} /> Multi-Brand Configuration</h3>
                          <p className="text-xs text-gray-500 mt-1">Manage sub-outlets and brand segments under this workspace.</p>
                      </div>
                      <button 
                        onClick={() => { setEditingOutlet({ name: '', categories: [], themeColor: 'orange' }); setShowOutletModal(true); }}
                        className="px-4 py-2 bg-indigo-50 text-indigo-700 font-bold rounded-lg text-xs hover:bg-indigo-100 transition-colors flex items-center gap-2"
                      >
                          <Plus size={14} /> Add Brand
                      </button>
                  </div>

                  <div className="space-y-3">
                      {(currentTenant?.subOutlets || []).length === 0 ? (
                          <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-400 text-sm">
                              No sub-outlets configured. All items belong to the main brand.
                          </div>
                      ) : (
                          currentTenant?.subOutlets?.map((outlet) => (
                              <div key={outlet.id} className="p-4 border border-gray-200 rounded-xl flex justify-between items-center bg-gray-50 hover:bg-white transition-colors group">
                                  <div>
                                      <div className="flex items-center gap-2">
                                          <h4 className="font-bold text-gray-900">{outlet.name}</h4>
                                          <span className={`w-3 h-3 rounded-full bg-${outlet.themeColor === 'orange' ? 'orange' : outlet.themeColor === 'emerald' ? 'emerald' : outlet.themeColor === 'rose' ? 'rose' : outlet.themeColor === 'blue' ? 'blue' : 'indigo'}-500 block`}></span>
                                      </div>
                                      <div className="flex flex-wrap gap-1 mt-1">
                                          {outlet.categories.slice(0, 3).map(c => <span key={c} className="text-[10px] bg-white border border-gray-200 px-1.5 py-0.5 rounded text-gray-500">{c}</span>)}
                                          {outlet.categories.length > 3 && <span className="text-[10px] text-gray-400">+{outlet.categories.length - 3} more</span>}
                                      </div>
                                  </div>
                                  <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                      <button onClick={() => { setEditingOutlet(outlet); setShowOutletModal(true); }} className="p-2 bg-white border border-gray-200 rounded-lg hover:text-blue-600 hover:border-blue-200 text-gray-500"><Edit2 size={14}/></button>
                                      <button onClick={() => handleDeleteOutlet(outlet.id)} className="p-2 bg-white border border-gray-200 rounded-lg hover:text-red-600 hover:border-red-200 text-gray-500"><Trash2 size={14}/></button>
                                  </div>
                              </div>
                          ))
                      )}
                  </div>
              </div>

              {/* Printer Stations */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2"><Printer size={20} /> Hardware Printer</h3>
                  
                  {/* WebUSB Section */}
                  <div className="mb-6 bg-gray-50 p-4 rounded-xl border border-gray-100">
                      <div className="flex justify-between items-center mb-2">
                          <span className="text-sm font-bold text-gray-700 flex items-center gap-2"><Usb size={16} /> USB Thermal Printer</span>
                          {usbPrinter ? (
                              <span className="text-xs font-bold text-green-600 flex items-center gap-1"><CheckCircle2 size={12}/> Connected</span>
                          ) : (
                              <span className="text-xs font-bold text-gray-400">Not Connected</span>
                          )}
                      </div>
                      <p className="text-xs text-gray-500 mb-3">Connect a compatible ESC/POS thermal printer via USB for instant raw printing.</p>
                      {usbPrinter ? (
                          <div className="flex justify-between items-center bg-white p-3 rounded-lg border border-gray-200">
                              <span className="text-sm font-mono font-bold text-gray-800">{usbPrinter.productName || 'Unknown Device'}</span>
                              <button onClick={() => setUsbPrinter(null)} className="text-red-600 text-xs font-bold hover:underline">Disconnect</button>
                          </div>
                      ) : (
                          <button onClick={handleConnectPrinter} className="px-4 py-2 bg-gray-900 text-white rounded-lg text-xs font-bold hover:bg-black transition-colors flex items-center gap-2">
                              <Plus size={14} /> Pair New Device
                          </button>
                      )}
                  </div>

                  <div>
                      <label className="block text-xs font-bold text-gray-500 mb-2 uppercase tracking-wider">Network Printer IP (Fallback)</label>
                      <input type="text" placeholder="192.168.1.100" value={printerIp} onChange={(e) => setPrinterIp(e.target.value)} className="w-full max-w-sm p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 text-sm font-mono" />
                      <p className="text-[10px] text-gray-400 mt-2 italic">Leave blank to use standard browser printing.</p>
                  </div>
              </div>

              {/* Database Diagnostics */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <div className="flex justify-between items-start mb-4">
                      <div>
                          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><Database size={20} /> Database Health</h3>
                          <p className="text-xs text-gray-500 mt-1">Verify that all tables and functions are correctly installed.</p>
                      </div>
                      <button onClick={runDiagnostics} disabled={runningDiag} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors">
                          {runningDiag ? <Loader2 size={14} className="animate-spin"/> : <PlayCircle size={14}/>} Run Check
                      </button>
                  </div>
                  
                  {Object.keys(diagResults).length > 0 && (
                      <div className="grid grid-cols-2 gap-3 animate-fade-in">
                          {Object.entries(diagResults).map(([key, passed]) => (
                              <div key={key} className={`flex items-center justify-between p-3 rounded-xl border ${passed ? 'bg-green-50 border-green-100' : 'bg-red-50 border-red-100'}`}>
                                  <span className={`text-xs font-bold ${passed ? 'text-green-800' : 'text-red-800'}`}>{key}</span>
                                  {passed ? <CheckCircle2 size={16} className="text-green-600" /> : <XCircle size={16} className="text-red-600" />}
                              </div>
                          ))}
                      </div>
                  )}
              </div>

              {/* Sync Status & Recovery Panel */}
              <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200">
                  <div className="flex justify-between items-start mb-4">
                      <div>
                          <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2"><RefreshCw size={20} /> Sync Status & Recovery</h3>
                          <p className="text-xs text-gray-500 mt-1">Manage orders that failed to sync to the cloud.</p>
                      </div>
                      {failedSyncQueue.length > 0 && (
                          <button onClick={() => {
                              if (!confirmClearAllSync) {
                                  setConfirmClearAllSync(true);
                                  setTimeout(() => setConfirmClearAllSync(false), 4000);
                                  return;
                              }
                              offlineSync.clearFailedQueue();
                              setConfirmClearAllSync(false);
                              showToast("Failed sync queue cleared.", "success");
                          }} className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${confirmClearAllSync ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600 hover:bg-red-100'}`}>
                              <Trash2 size={14} /> {confirmClearAllSync ? 'Confirm Clear All?' : 'Clear All'}
                          </button>
                      )}
                  </div>
                  
                  {failedSyncQueue.length === 0 ? (
                      <div className="flex flex-col items-center justify-center p-6 bg-gray-50 rounded-xl border border-dashed border-gray-200 text-gray-400">
                          <CheckCircle2 size={24} className="mb-2 text-green-400" />
                          <p className="text-sm font-medium text-gray-500">All data is synced.</p>
                          <p className="text-xs text-gray-400">No failed actions in the dead-letter queue.</p>
                      </div>
                  ) : (
                      <div className="space-y-3">
                          {failedSyncQueue.map(action => (
                              <div key={action.id} className="p-4 bg-red-50 border border-red-100 rounded-xl flex flex-col gap-3">
                                  <div className="flex justify-between items-start">
                                      <div className="flex items-center gap-2">
                                          <AlertOctagon size={16} className="text-red-500" />
                                          <h4 className="font-bold text-gray-900 text-sm">Failed Order Sync</h4>
                                      </div>
                                      <span className="text-[10px] text-gray-500 font-medium">
                                          {new Date(action.timestamp).toLocaleString()}
                                      </span>
                                  </div>
                                  <div className="text-xs text-red-700 bg-red-100 p-2 rounded-lg font-mono break-all">
                                      Error: {action.lastError || 'Unknown network/server error'}
                                  </div>
                                  <div className="flex justify-between items-center mt-2 pt-3 border-t border-red-200/50">
                                      <p className="text-xs text-gray-600 font-medium">
                                          Items: {action.payload?.items?.length || 0} | Total: ₹{action.payload?.tendered || 0}
                                      </p>
                                      <div className="flex gap-2">
                                          <button onClick={() => {
                                              offlineSync.retryFailedAction(action.id);
                                              showToast("Action moved back to active sync queue.", "success");
                                              offlineSync.processQueue(); // trigger immediate retry attempt
                                          }} className="px-3 py-1.5 bg-white text-indigo-600 font-bold border border-gray-200 hover:border-indigo-200 hover:bg-indigo-50 rounded-lg text-xs flex items-center gap-1 shadow-sm transition-colors">
                                              <RefreshCw size={12} /> Retry
                                          </button>
                                          <button onClick={() => {
                                              offlineSync.removeFailedAction(action.id);
                                              showToast("Failed sync record discarded.", "info");
                                          }} className="px-3 py-1.5 bg-white text-red-600 font-bold border border-gray-200 hover:border-red-200 hover:bg-red-50 rounded-lg text-xs flex items-center gap-1 shadow-sm transition-colors">
                                              <Trash2 size={12} /> Discard
                                          </button>
                                      </div>
                                  </div>
                              </div>
                          ))}
                      </div>
                  )}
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
                  {seedError && <p className="text-[10px] text-red-600 font-bold mt-2 text-center">Error: {seedError}</p>}
              </div>
          </div>
      </div>
    </PageLayout>
  );
};