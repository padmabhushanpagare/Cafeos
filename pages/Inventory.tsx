
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { PageLayout } from '../components/PageLayout.tsx';
import { AlertTriangle, Search, Plus, ArrowDownLeft, Package, DollarSign, History, Trash2, Loader2, User, Filter, CheckCircle2, Sparkles, BrainCircuit, X, ChevronRight, TrendingUp, Info, Box } from 'lucide-react';
import { generateRestockSuggestion } from '../services/geminiService.ts';
import { api } from '../services/api.ts';
import { InventoryItem } from '../types.ts';

export const Inventory: React.FC = () => {
  const { inventory, updateInventory, addInventoryLog, currentUser, currentTenant, inventoryLogs, orders, showToast, refreshData } = useCafe();
  const [searchTerm, setSearchTerm] = useState('');
  const [showStockModal, setShowStockModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false); // NEW STATE
  const [modalType, setModalType] = useState<'in' | 'waste'>('in');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  const [activeTab, setActiveTab] = useState<'stock' | 'history' | 'forecast'>('stock');
  const [viewFilter, setViewFilter] = useState<'all' | 'low'>('all');
  const [logFilter, setLogFilter] = useState<'all' | 'in' | 'waste' | 'out'>('all');
  
  // Stock Modal State
  const [selectedItemId, setSelectedItemId] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [stockCost, setStockCost] = useState(''); // Total Cost Input
  const [supplierName, setSupplierName] = useState('');
  const [reason, setReason] = useState('');
  
  // New Item State
  const [newItem, setNewItem] = useState<Partial<InventoryItem>>({
      name: '',
      category: 'Produce',
      unit: 'kg',
      costPerUnit: 0,
      threshold: 5,
      quantity: 0
  });
  
  // Forecast State
  const [forecast, setForecast] = useState<any[]>([]);
  const [loadingForecast, setLoadingForecast] = useState(false);

  const filteredInventory = inventory.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
    (viewFilter === 'all' || item.quantity <= item.threshold)
  );
  
  const filteredLogs = inventoryLogs.filter(log => logFilter === 'all' || log.type === logFilter);
  const totalStockValue = inventory.reduce((sum, item) => sum + (item.quantity * item.costPerUnit), 0);
  const lowStockCount = inventory.filter(i => i.quantity <= i.threshold).length;

  // Calculate Weighted Average Cost Preview
  const costPreview = useMemo(() => {
      if (modalType !== 'in' || !selectedItemId || !stockQty || !stockCost) return null;
      const item = inventory.find(i => i.id === selectedItemId);
      if (!item) return null;

      const addedQty = parseFloat(stockQty) || 0;
      const totalBuyCost = parseFloat(stockCost) || 0;
      
      const currentVal = item.quantity * item.costPerUnit;
      const newTotalQty = item.quantity + addedQty;
      
      if (newTotalQty === 0) return 0;
      
      const newAvgCost = (currentVal + totalBuyCost) / newTotalQty;
      return {
          old: item.costPerUnit,
          new: newAvgCost
      };
  }, [selectedItemId, stockQty, stockCost, modalType, inventory]);

  const openModal = (type: 'in' | 'waste', itemId?: string) => {
      setModalType(type);
      if (itemId) setSelectedItemId(itemId);
      setStockQty('');
      setStockCost('');
      setReason('');
      setShowStockModal(true);
  };

  const handleStockUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!selectedItemId || !stockQty || !currentTenant) return;
    const item = inventory.find(i => i.id === selectedItemId);
    
    if(item) {
        const qty = parseFloat(stockQty);
        setIsSubmitting(true);
        try {
            if (modalType === 'in') {
                // Use new WAC logic
                const totalCost = parseFloat(stockCost) || 0;
                const buyPrice = qty > 0 ? totalCost / qty : 0;
                await api.stockInItem(item.id, qty, buyPrice);
                showToast(`Stock added & average cost updated.`, 'success');
            } else {
                // Simple deduction for waste
                const newQty = Math.max(0, item.quantity - qty);
                await updateInventory(item.id, newQty);
            }

            await addInventoryLog({
                tenantId: currentTenant.id,
                itemName: item.name,
                qty: qty,
                type: modalType,
                user: currentUser?.name || 'Staff',
                supplier: modalType === 'in' ? supplierName : reason
            });
            
            if (refreshData) await refreshData();
            setShowStockModal(false);
        } catch (error: any) {
            showToast("Failed to update inventory", 'error');
        } finally {
            setIsSubmitting(false);
        }
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!newItem.name || !currentTenant) return;
      setIsSubmitting(true);
      try {
          await api.createInventoryItem({
              tenantId: currentTenant.id,
              name: newItem.name,
              category: newItem.category || 'Produce',
              unit: newItem.unit || 'kg',
              costPerUnit: Number(newItem.costPerUnit) || 0,
              threshold: Number(newItem.threshold) || 5,
              quantity: 0
          });
          showToast(`Added ${newItem.name} to inventory.`, 'success');
          if (refreshData) await refreshData();
          setShowAddModal(false);
          setNewItem({ name: '', category: 'Produce', unit: 'kg', costPerUnit: 0, threshold: 5, quantity: 0 });
      } catch (e: any) {
          showToast(e.message || "Failed to create item", 'error');
      } finally {
          setIsSubmitting(false);
      }
  };

  const generateForecast = async () => {
      setLoadingForecast(true);
      try {
          const salesHistory = orders.slice(0, 50).map(o => `${o.items.map(i => i.name).join(', ')}`).join('. ');
          const suggestions = await generateRestockSuggestion(inventory, salesHistory);
          setForecast(suggestions);
      } catch (e) { 
          alert("Failed to generate forecast."); 
      } finally { 
          setLoadingForecast(false); 
      }
  };

  const acceptSuggestion = (suggestion: any) => {
      const item = inventory.find(i => i.name.toLowerCase() === suggestion.itemName.toLowerCase());
      if (item) { 
          setSelectedItemId(item.id); 
          setStockQty(suggestion.suggestedPurchase.toString()); 
          setStockCost(suggestion.estimatedCost.toString()); 
          setModalType('in');
          setShowStockModal(true); 
      } else { 
          alert("Item from suggestion not found in current inventory list."); 
      }
  }

  const actions = (
      <div className="flex gap-2">
         <button onClick={() => openModal('waste')} className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl hover:bg-red-100 transition-all font-bold text-sm"><Trash2 size={16} /> Report Wastage</button>
         <button onClick={() => openModal('in')} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm font-bold text-sm"><ArrowDownLeft size={16} /> Stock In</button>
         <button onClick={() => setShowAddModal(true)} className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all shadow-lg font-medium"><Plus size={18} /> Add Item</button>
      </div>
  );

  return (
    <PageLayout title="Inventory Management" subtitle="Track raw materials and stock purchases" actions={actions}>
      {/* CRITICAL UNIT WARNING BANNER */}
      <div className="bg-amber-100 border-l-4 border-amber-500 text-amber-900 p-4 mb-6 rounded-r-xl flex items-start gap-3 shadow-sm">
          <AlertTriangle className="flex-shrink-0 mt-0.5" size={20} />
          <div>
              <p className="font-bold text-sm">⚠️ Critical: Unit Consistency Required</p>
              <p className="text-xs mt-1 leading-relaxed opacity-90">
                  Ensure your Inventory Units (e.g., ml, g) match your Recipe Units exactly. 
                  <strong> Do not mix Liters and Milliliters.</strong> If recipes use 'ml', stock must be tracked in 'ml' (e.g., 1 Liter = 1000 quantity).
                  <br/>
                  <em>The system performs direct subtraction. Mismatched units will cause incorrect stock levels.</em>
              </p>
          </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
              <div className="p-3 bg-blue-50 text-blue-600 rounded-xl"><Package size={24} /></div>
              <div><p className="text-sm text-gray-500 font-bold uppercase">Total SKUs</p><p className="text-2xl font-black text-gray-900">{inventory.length}</p></div>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
              <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl"><DollarSign size={24} /></div>
              <div><p className="text-sm text-gray-500 font-bold uppercase">Stock Value</p><p className="text-2xl font-black text-gray-900">₹{totalStockValue.toLocaleString('en-IN')}</p></div>
          </div>
          <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4 cursor-pointer hover:border-red-200 transition-colors" onClick={() => { setActiveTab('stock'); setViewFilter('low'); }}>
              <div className={`p-3 rounded-xl ${lowStockCount > 0 ? 'bg-red-50 text-red-600 animate-pulse' : 'bg-gray-50 text-gray-400'}`}><AlertTriangle size={24} /></div>
              <div><p className="text-sm text-gray-500 font-bold uppercase">Low Stock Alerts</p><p className="text-2xl font-black text-gray-900">{lowStockCount}</p></div>
          </div>
      </div>

      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between items-end border-b border-gray-200 pb-1">
          <div className="flex gap-6">
            <button onClick={() => setActiveTab('stock')} className={`pb-3 px-2 text-sm font-bold transition-all border-b-2 ${activeTab === 'stock' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Current Stock</button>
            <button onClick={() => setActiveTab('history')} className={`pb-3 px-2 text-sm font-bold transition-all border-b-2 ${activeTab === 'history' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Transaction Logs</button>
            <button onClick={() => setActiveTab('forecast')} className={`pb-3 px-2 text-sm font-bold transition-all border-b-2 ${activeTab === 'forecast' ? 'border-purple-600 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-700'} flex items-center gap-2`}><Sparkles size={14} className={activeTab === 'forecast' ? "text-purple-600" : "text-gray-400"}/> Smart Forecast</button>
          </div>
          
          {activeTab === 'stock' && (
              <div className="relative w-full md:w-64 mb-2">
                  <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                  <input 
                    ref={searchInputRef}
                    type="text" 
                    placeholder="Search items..." 
                    className="w-full pl-9 pr-8 py-2 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:border-indigo-500"
                    value={searchTerm}
                    onChange={e => setSearchTerm(e.target.value)}
                  />
                  {searchTerm && (
                      <button 
                          onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }} 
                          className="absolute right-2 top-2 text-gray-400 hover:text-gray-600 p-0.5 rounded-full hover:bg-gray-100 transition-colors"
                      >
                          <X size={14} />
                      </button>
                  )}
              </div>
          )}
      </div>

      {activeTab === 'stock' && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
            <div className="overflow-x-auto">
                <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="p-5 font-semibold text-gray-600 text-xs uppercase tracking-wider">Item Name</th>
                            <th className="p-5 font-semibold text-gray-600 text-xs uppercase tracking-wider">Stock Level</th>
                            <th className="p-5 font-semibold text-gray-600 text-xs uppercase tracking-wider">Unit</th>
                            <th className="p-5 font-semibold text-gray-600 text-xs uppercase tracking-wider">Avg Cost</th>
                            <th className="p-5 font-semibold text-gray-600 text-xs uppercase tracking-wider text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {filteredInventory.map(item => (
                            <tr key={item.id} className="hover:bg-gray-50 group transition-colors">
                                <td className="p-5">
                                    <div className="font-bold text-gray-800">{item.name}</div>
                                    <div className="text-[10px] text-gray-400">{item.category || 'General'}</div>
                                    {item.quantity <= item.threshold && <div className="text-[10px] text-red-600 font-bold flex items-center gap-1 mt-1"><AlertTriangle size={10} /> Low Stock</div>}
                                </td>
                                <td className="p-5"><span className={`font-bold text-lg ${item.quantity <= item.threshold ? 'text-red-600' : 'text-gray-800'}`}>{Number(item.quantity).toFixed(2)}</span></td>
                                <td className="p-5 text-gray-500 font-medium text-sm">{item.unit}</td>
                                <td className="p-5 text-gray-800 font-mono">₹{Number(item.costPerUnit).toFixed(2)}</td>
                                <td className="p-5 text-right">
                                    <div className="flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button onClick={() => openModal('waste', item.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg" title="Report Wastage"><Trash2 size={16} /></button>
                                        <button onClick={() => openModal('in', item.id)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg" title="Add Stock"><Plus size={16} /></button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {filteredInventory.length === 0 && (
                            <tr><td colSpan={5} className="p-8 text-center text-gray-400">No items found matching your search.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>
        </div>
      )}

      {/* ... (History & Forecast Tabs Unchanged) ... */}
      {activeTab === 'history' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
              <div className="flex gap-2 p-4 border-b border-gray-100 bg-gray-50/50">
                  <Filter size={16} className="text-gray-400 mt-2" />
                  {(['all', 'in', 'out', 'waste'] as const).map(f => (
                      <button key={f} onClick={() => setLogFilter(f)} className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${logFilter === f ? 'bg-white shadow text-gray-900 ring-1 ring-gray-200' : 'text-gray-500 hover:text-gray-700'}`}>{f}</button>
                  ))}
              </div>
              <div className="overflow-x-auto">
                  <table className="w-full text-left">
                      <thead className="bg-gray-50 border-b border-gray-200">
                          <tr>
                              <th className="p-4 text-xs font-bold text-gray-500 uppercase">Time</th>
                              <th className="p-4 text-xs font-bold text-gray-500 uppercase">Item</th>
                              <th className="p-4 text-xs font-bold text-gray-500 uppercase">Change</th>
                              <th className="p-4 text-xs font-bold text-gray-500 uppercase">Type</th>
                              <th className="p-4 text-xs font-bold text-gray-500 uppercase">User</th>
                              <th className="p-4 text-xs font-bold text-gray-500 uppercase">Notes/Supplier</th>
                          </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                          {filteredLogs.map((log, idx) => (
                              <tr key={idx} className="hover:bg-gray-50">
                                  <td className="p-4 text-xs text-gray-500 whitespace-nowrap">{new Date(log.timestamp).toLocaleString()}</td>
                                  <td className="p-4 font-bold text-gray-800">{log.itemName}</td>
                                  <td className="p-4 font-mono font-bold text-gray-900">{log.type !== 'in' ? '-' : '+'}{log.qty}</td>
                                  <td className="p-4">
                                      <span className={`text-[10px] uppercase font-bold px-2 py-1 rounded ${log.type === 'in' ? 'bg-green-100 text-green-700' : log.type === 'waste' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'}`}>
                                          {log.type}
                                      </span>
                                  </td>
                                  <td className="p-4 text-sm text-gray-600">{log.user}</td>
                                  <td className="p-4 text-xs text-gray-500 truncate max-w-[200px]">{log.supplier || '-'}</td>
                              </tr>
                          ))}
                          {filteredLogs.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-gray-400">No records found.</td></tr>}
                      </tbody>
                  </table>
              </div>
          </div>
      )}

      {activeTab === 'forecast' && (
          <div className="max-w-4xl mx-auto">
              <div className="bg-purple-900 text-white rounded-3xl p-8 mb-8 relative overflow-hidden shadow-xl">
                  <div className="absolute top-0 right-0 p-8 opacity-20"><BrainCircuit size={120} /></div>
                  <div className="relative z-10">
                      <h3 className="text-2xl font-bold mb-2 flex items-center gap-2"><Sparkles className="text-yellow-400" /> AI Stock Forecast</h3>
                      <p className="text-purple-200 mb-6 max-w-lg">Our AI analyzes your sales velocity, recipe usage, and historical trends to recommend the optimal purchase order.</p>
                      <button onClick={generateForecast} disabled={loadingForecast} className="px-6 py-3 bg-white text-purple-900 font-bold rounded-xl hover:bg-purple-50 transition-all flex items-center gap-2 shadow-lg disabled:opacity-70">
                          {loadingForecast ? <Loader2 className="animate-spin" /> : <RefreshIcon />} Generate Suggestions
                      </button>
                  </div>
              </div>

              {forecast.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6 animate-slide-up">
                      {forecast.map((item, idx) => (
                          <div key={idx} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-200 flex flex-col">
                              <div className="flex justify-between items-start mb-4">
                                  <div>
                                      <h4 className="font-bold text-lg text-gray-900">{item.itemName}</h4>
                                      <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">{item.unit}</span>
                                  </div>
                                  <div className="text-right">
                                      <span className="block text-2xl font-black text-purple-600">+{item.suggestedPurchase}</span>
                                      <span className="text-xs text-gray-500">Suggested</span>
                                  </div>
                              </div>
                              <div className="bg-gray-50 p-3 rounded-xl mb-4 text-xs text-gray-600 leading-relaxed italic border border-gray-100">
                                  "{item.reason}"
                              </div>
                              <div className="mt-auto flex items-center justify-between pt-4 border-t border-gray-100">
                                  <span className="text-sm font-bold text-gray-700">Est. Cost: ₹{item.estimatedCost}</span>
                                  <button onClick={() => acceptSuggestion(item)} className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-lg hover:bg-black transition-colors flex items-center gap-2">
                                      Review & Order <ChevronRight size={14} />
                                  </button>
                              </div>
                          </div>
                      ))}
                  </div>
              )}
          </div>
      )}

      {/* ADD ITEM MODAL */}
      {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95 overflow-hidden">
                  <div className="p-6 border-b flex justify-between items-center bg-gray-50">
                      <h3 className="font-bold text-lg flex items-center gap-2 text-gray-900">
                          <Box size={20} className="text-indigo-600"/> Add New Item
                      </h3>
                      <button onClick={() => setShowAddModal(false)} className="p-2 rounded-full hover:bg-gray-200 transition-colors"><X size={20} /></button>
                  </div>
                  <form onSubmit={handleAddItem} className="p-6 space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Item Name</label>
                          <input required className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" placeholder="e.g. Coffee Beans" value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} />
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Category</label>
                              <select className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={newItem.category} onChange={e => setNewItem({...newItem, category: e.target.value})}>
                                  <option value="Produce">Produce</option>
                                  <option value="Dairy">Dairy</option>
                                  <option value="Meat">Meat</option>
                                  <option value="Dry Goods">Dry Goods</option>
                                  <option value="Spices">Spices</option>
                                  <option value="Frozen">Frozen</option>
                                  <option value="Beverage">Beverage</option>
                                  <option value="Packaging">Packaging</option>
                                  <option value="Cleaning">Cleaning</option>
                                  <option value="Other">Other</option>
                              </select>
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Unit</label>
                              <select className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={newItem.unit} onChange={e => setNewItem({...newItem, unit: e.target.value})}>
                                  <option value="kg">kg (Kilogram)</option>
                                  <option value="g">g (Gram)</option>
                                  <option value="L">L (Liter)</option>
                                  <option value="ml">ml (Milliliter)</option>
                                  <option value="pcs">pcs (Pieces)</option>
                                  <option value="packets">packets</option>
                                  <option value="cartons">cartons</option>
                                  <option value="box">box</option>
                              </select>
                          </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Cost per Unit (₹)</label>
                              <input type="number" step="0.01" className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" placeholder="0.00" value={newItem.costPerUnit} onChange={e => setNewItem({...newItem, costPerUnit: parseFloat(e.target.value)})} />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Min Stock Alert</label>
                              <input type="number" step="0.01" className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" placeholder="5" value={newItem.threshold} onChange={e => setNewItem({...newItem, threshold: parseFloat(e.target.value)})} />
                          </div>
                      </div>

                      <button type="submit" disabled={isSubmitting} className="w-full py-4 bg-gray-900 text-white font-bold rounded-xl shadow-lg hover:bg-black transition-all flex justify-center items-center gap-2">
                          {isSubmitting ? <Loader2 className="animate-spin" /> : 'Create Inventory Item'}
                      </button>
                  </form>
              </div>
          </div>
      )}

      {/* STOCK ACTION MODAL */}
      {showStockModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md animate-in zoom-in-95 overflow-hidden">
                  <div className={`p-6 border-b flex justify-between items-center ${modalType === 'in' ? 'bg-gray-900 text-white' : 'bg-red-50 text-red-900 border-red-100'}`}>
                      <h3 className="font-bold text-lg flex items-center gap-2">
                          {modalType === 'in' ? <ArrowDownLeft size={20} /> : <Trash2 size={20} />}
                          {modalType === 'in' ? 'Stock In' : 'Report Wastage'}
                      </h3>
                      <button onClick={() => setShowStockModal(false)} className={`p-1 rounded-full transition-colors ${modalType === 'in' ? 'hover:bg-white/20' : 'hover:bg-red-100'}`}><X size={20} /></button>
                  </div>
                  <form onSubmit={handleStockUpdate} className="p-6 space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Select Item</label>
                          <select required className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={selectedItemId} onChange={e => setSelectedItemId(e.target.value)}>
                              <option value="">-- Choose Item --</option>
                              {inventory.map(i => <option key={i.id} value={i.id}>{i.name} ({i.quantity} {i.unit})</option>)}
                          </select>
                      </div>
                      
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Added Quantity</label>
                              <input type="number" step="0.01" required className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold" placeholder="0.00" value={stockQty} onChange={e => setStockQty(e.target.value)} />
                          </div>
                          {modalType === 'in' && (
                              <div>
                                  <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Total Cost (₹)</label>
                                  <input type="number" className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Optional" value={stockCost} onChange={e => setStockCost(e.target.value)} />
                              </div>
                          )}
                      </div>

                      {/* WEIGHTED AVERAGE COST PREVIEW */}
                      {modalType === 'in' && costPreview && (
                          <div className="bg-blue-50 p-3 rounded-xl border border-blue-100 flex justify-between items-center text-sm">
                              <span className="text-blue-800 font-bold">New Average Cost:</span>
                              <div className="flex items-center gap-2">
                                  <span className="text-gray-400 line-through text-xs">₹{Number(costPreview.old).toFixed(2)}</span>
                                  <span className="text-blue-600 font-black">₹{costPreview.new.toFixed(2)}</span>
                              </div>
                          </div>
                      )}

                      {modalType === 'in' ? (
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Supplier / Source</label>
                              <input className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" placeholder="e.g. Metro Cash & Carry" value={supplierName} onChange={e => setSupplierName(e.target.value)} />
                          </div>
                      ) : (
                          <div>
                              <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Reason</label>
                              <select className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={reason} onChange={e => setReason(e.target.value)}>
                                  <option value="">-- Select Reason --</option>
                                  <option value="Expired">Expired</option>
                                  <option value="Damaged">Damaged</option>
                                  <option value="Spilled">Spilled / Wasted</option>
                                  <option value="Correction">Inventory Correction</option>
                              </select>
                          </div>
                      )}

                      <button type="submit" disabled={isSubmitting} className={`w-full py-4 font-bold text-white rounded-xl shadow-lg transition-all ${modalType === 'in' ? 'bg-gray-900 hover:bg-black' : 'bg-red-600 hover:bg-red-700'}`}>
                          {isSubmitting ? <Loader2 className="animate-spin" /> : (modalType === 'in' ? 'Confirm Stock In' : 'Confirm Wastage')}
                      </button>
                  </form>
              </div>
          </div>
      )}
    </PageLayout>
  );
};

const RefreshIcon = () => (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
);
