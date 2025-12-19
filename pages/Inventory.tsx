
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { AlertTriangle, Search, Plus, ArrowDownLeft, Package, DollarSign, History, Trash2, Loader2, User, Filter, CheckCircle2, Sparkles, BrainCircuit } from 'lucide-react';
import { generateRestockSuggestion } from '../services/geminiService';

export const Inventory: React.FC = () => {
  const { inventory, updateInventory, addInventoryLog, currentUser, currentTenant, inventoryLogs, orders } = useCafe();
  const [searchTerm, setSearchTerm] = useState('');
  const [showStockIn, setShowStockIn] = useState(false);
  const [showWastage, setShowWastage] = useState(false);
  const [activeTab, setActiveTab] = useState<'stock' | 'history' | 'forecast'>('stock');
  const [viewFilter, setViewFilter] = useState<'all' | 'low'>('all');
  
  // Real DB Logs from Context
  const [logFilter, setLogFilter] = useState<'all' | 'in' | 'waste' | 'out'>('all');
  
  // Stock Form State
  const [selectedItemId, setSelectedItemId] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [stockCost, setStockCost] = useState('');
  const [supplierName, setSupplierName] = useState('');

  // Forecast State
  const [forecast, setForecast] = useState<any[]>([]);
  const [loadingForecast, setLoadingForecast] = useState(false);

  const filteredInventory = inventory.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
    (viewFilter === 'all' || item.quantity <= item.threshold)
  );
  
  const filteredLogs = inventoryLogs.filter(log => {
      if (logFilter === 'all') return true;
      return log.type === logFilter;
  });

  const totalStockValue = inventory.reduce((sum, item) => sum + (item.quantity * item.costPerUnit), 0);
  const lowStockCount = inventory.filter(i => i.quantity <= i.threshold).length;

  const handleStockUpdate = async (e: React.FormEvent, type: 'in' | 'waste') => {
    e.preventDefault();
    if(!selectedItemId || !stockQty || !currentTenant) return;

    const item = inventory.find(i => i.id === selectedItemId);
    if(item) {
        const qty = parseFloat(stockQty);
        
        let newQty = item.quantity;
        if (type === 'in') {
             newQty += qty;
        } else {
             newQty = Math.max(0, newQty - qty);
        }

        // Update DB
        updateInventory(item.id, newQty);
        
        // Add Persistent Log to DB
        await addInventoryLog({
            tenantId: currentTenant.id,
            itemName: item.name,
            qty: qty,
            type: type,
            user: currentUser?.name || 'Staff',
            supplier: supplierName || undefined
        });
        
        setShowStockIn(false);
        setShowWastage(false);
        setStockQty('');
        setStockCost('');
        setSupplierName('');
        setSelectedItemId('');
    }
  };

  const generateForecast = async () => {
      setLoadingForecast(true);
      try {
          // Prepare Context for AI
          const salesHistory = orders
            .slice(0, 50) // Last 50 orders
            .map(o => `${o.timestamp}: ${o.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}`)
            .join('\n');
          
          const suggestions = await generateRestockSuggestion(inventory, salesHistory);
          setForecast(suggestions);
      } catch (e) {
          alert("Failed to generate forecast.");
      } finally {
          setLoadingForecast(false);
      }
  };

  // Quick action from forecast to restock UI
  const acceptSuggestion = (suggestion: any) => {
      // Find item ID by name (fuzzy)
      const item = inventory.find(i => i.name.toLowerCase() === suggestion.itemName.toLowerCase());
      if (item) {
          setSelectedItemId(item.id);
          setStockQty(suggestion.suggestedPurchase.toString());
          setStockCost(suggestion.estimatedCost.toString());
          setShowStockIn(true);
      } else {
          alert("Item not found in inventory DB. Please create it first.");
      }
  }

  const actions = (
      <div className="flex gap-2">
         <button onClick={() => setShowWastage(true)} className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl hover:bg-red-100 transition-all font-bold text-sm">
             <Trash2 size={16} /> Report Wastage
         </button>
         <button onClick={() => setShowStockIn(true)} className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all shadow-lg font-medium">
            <ArrowDownLeft size={18} /> Stock In
         </button>
      </div>
  );

  return (
    <PageLayout title="Inventory Management" subtitle="Track raw materials and stock purchases" actions={actions}>
      
      {/* Metrics */}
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

      {/* Tabs */}
      <div className="mb-6 flex gap-4 border-b border-gray-200">
          <button onClick={() => setActiveTab('stock')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'stock' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Current Stock</button>
          <button onClick={() => setActiveTab('history')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'history' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Transaction Logs</button>
          <button onClick={() => setActiveTab('forecast')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'forecast' ? 'border-purple-600 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-700'} flex items-center gap-2`}><Sparkles size={14}/> Smart Forecast</button>
      </div>

      {activeTab === 'stock' && (
        <>
            <div className="mb-6 flex flex-col md:flex-row justify-between items-center gap-4">
                <div className="relative w-full md:max-w-md">
                    <Search className="absolute left-3 top-3 text-gray-400" size={20} />
                    <input 
                        type="text" 
                        placeholder="Search ingredients..." 
                        value={searchTerm}
                        onChange={e => setSearchTerm(e.target.value)}
                        className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-gray-200 outline-none shadow-sm"
                    />
                </div>
                <div className="flex bg-gray-200 p-1 rounded-xl self-start md:self-auto">
                    <button onClick={() => setViewFilter('all')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${viewFilter === 'all' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>All Items</button>
                    <button onClick={() => setViewFilter('low')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all flex items-center gap-2 ${viewFilter === 'low' ? 'bg-white shadow text-red-600' : 'text-gray-500 hover:text-gray-700'}`}>
                        <AlertTriangle size={14} /> Low Stock ({lowStockCount})
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden min-h-[400px]">
                <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="p-5 font-semibold text-gray-600 text-sm uppercase">Item Name</th>
                            <th className="p-5 font-semibold text-gray-600 text-sm uppercase">Stock Level</th>
                            <th className="p-5 font-semibold text-gray-600 text-sm uppercase">Unit</th>
                            <th className="p-5 font-semibold text-gray-600 text-sm uppercase">Avg Cost</th>
                            <th className="p-5 font-semibold text-gray-600 text-sm uppercase text-right">Adjust</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {filteredInventory.length === 0 ? (
                            <tr>
                                <td colSpan={5} className="p-12 text-center text-gray-400">
                                    <div className="flex flex-col items-center">
                                        <CheckCircle2 size={48} className="mb-2 opacity-20" />
                                        <p className="font-bold">No items found.</p>
                                        {viewFilter === 'low' && <p className="text-sm">Everything looks good!</p>}
                                    </div>
                                </td>
                            </tr>
                        ) : (
                            filteredInventory.map(item => (
                                <tr key={item.id} className="hover:bg-gray-50 group transition-colors">
                                    <td className="p-5 font-bold text-gray-800">{item.name}</td>
                                    <td className="p-5">
                                        <div className="flex items-center gap-3">
                                            <span className={`font-bold text-lg ${item.quantity <= item.threshold ? 'text-red-600' : 'text-gray-800'}`}>
                                                {Number(item.quantity).toFixed(2)}
                                            </span>
                                            {item.quantity <= item.threshold && (
                                                <span className="flex items-center gap-1 text-[10px] font-bold text-red-600 bg-red-100 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                                    Low
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-5 text-gray-500 font-medium text-sm">{item.unit}</td>
                                    <td className="p-5 text-gray-800 font-mono">₹{Number(item.costPerUnit).toFixed(2)}</td>
                                    <td className="p-5 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button onClick={() => updateInventory(item.id, Math.max(0, item.quantity - 1))} className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-600 transition-colors">-</button>
                                            <button onClick={() => updateInventory(item.id, item.quantity + 1)} className="w-8 h-8 rounded-lg bg-gray-100 hover:bg-gray-200 flex items-center justify-center font-bold text-gray-600 transition-colors">+</button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>
        </>
      )}
      
      {activeTab === 'history' && (
          <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
             
             {/* LOG FILTERS */}
             <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center gap-3">
                 <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-gray-200">
                     <Filter size={14} className="text-gray-400" />
                     <select 
                        value={logFilter} 
                        onChange={(e) => setLogFilter(e.target.value as any)} 
                        className="text-xs font-bold bg-transparent outline-none"
                     >
                         <option value="all">All Logs</option>
                         <option value="in">Purchases (Stock In)</option>
                         <option value="waste">Wastage</option>
                         <option value="out">Sales Deduction</option>
                     </select>
                 </div>
             </div>

             {filteredLogs.length === 0 ? (
                 <div className="text-center py-12 text-gray-400">
                     <History size={32} className="mx-auto mb-2 opacity-50" />
                     <p>No transactions found for this filter.</p>
                 </div>
             ) : (
                 <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">Time</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">Item</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">Action</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">User / Supplier</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {filteredLogs.map(log => (
                            <tr key={log.id} className="hover:bg-gray-50">
                                <td className="p-4 text-sm text-gray-500">{new Date(log.timestamp).toLocaleString()}</td>
                                <td className="p-4 font-bold text-gray-800">{log.itemName}</td>
                                <td className="p-4">
                                    <span className={`px-2 py-1 rounded text-xs font-bold uppercase ${
                                        log.type === 'in' ? 'bg-green-100 text-green-700' :
                                        log.type === 'waste' ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'
                                    }`}>
                                        {log.type === 'in' ? '+' : '-'}{log.qty} ({log.type})
                                    </span>
                                </td>
                                <td className="p-4 text-sm text-gray-500">
                                    <div className="flex flex-col">
                                        <span>{log.user}</span>
                                        {log.supplier && <span className="text-xs text-blue-600 font-bold bg-blue-50 px-1 rounded inline-block w-fit">{log.supplier}</span>}
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                 </table>
             )}
          </div>
      )}

      {activeTab === 'forecast' && (
          <div className="flex flex-col h-full">
              {!loadingForecast && forecast.length === 0 && (
                  <div className="flex flex-col items-center justify-center py-20 bg-white rounded-2xl border border-gray-200 border-dashed text-center">
                      <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mb-6 text-purple-600"><BrainCircuit size={32} /></div>
                      <h3 className="text-2xl font-bold text-gray-900 mb-2">Smart Inventory Forecast</h3>
                      <p className="text-gray-500 max-w-md mb-8">
                          Use Gemini AI to analyze your recent sales patterns and current stock levels to generate a purchasing plan for the next 3 days.
                      </p>
                      <button onClick={generateForecast} className="px-8 py-3 bg-gradient-to-r from-purple-600 to-indigo-600 text-white font-bold rounded-xl shadow-lg hover:shadow-purple-500/30 transition-all flex items-center gap-2">
                          <Sparkles size={18} /> Generate Forecast
                      </button>
                  </div>
              )}

              {loadingForecast && (
                  <div className="flex flex-col items-center justify-center py-32">
                      <Loader2 size={48} className="text-purple-600 animate-spin mb-4" />
                      <h3 className="font-bold text-gray-800">Analyzing Sales Trends...</h3>
                      <p className="text-sm text-gray-500">Cross-referencing recipes and stock levels</p>
                  </div>
              )}

              {forecast.length > 0 && (
                  <div className="space-y-6">
                      <div className="flex justify-between items-center">
                          <h3 className="font-bold text-xl flex items-center gap-2"><Sparkles className="text-purple-600" size={20} /> AI Recommendations</h3>
                          <button onClick={() => setForecast([])} className="text-sm font-bold text-gray-500 hover:text-gray-800">Clear</button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {forecast.map((item, idx) => (
                              <div key={idx} className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm hover:border-purple-200 transition-colors">
                                  <div className="flex justify-between items-start mb-4">
                                      <div>
                                          <h4 className="font-bold text-lg text-gray-900">{item.itemName}</h4>
                                          <p className="text-xs text-gray-500">Current: {item.currentQty} {item.unit}</p>
                                      </div>
                                      <div className="text-right">
                                          <div className="text-2xl font-black text-purple-600">+{item.suggestedPurchase}</div>
                                          <div className="text-xs font-bold text-gray-400 uppercase">{item.unit}</div>
                                      </div>
                                  </div>
                                  <div className="bg-purple-50 p-3 rounded-xl text-xs text-purple-800 font-medium mb-4">
                                      "{item.reason}"
                                  </div>
                                  <div className="flex items-center justify-between pt-4 border-t border-gray-100">
                                      <div className="text-sm font-bold text-gray-600">Est. ₹{item.estimatedCost}</div>
                                      <button onClick={() => acceptSuggestion(item)} className="px-4 py-2 bg-gray-900 text-white text-xs font-bold rounded-lg hover:bg-black transition-colors">
                                          Add to Stock
                                      </button>
                                  </div>
                              </div>
                          ))}
                      </div>
                  </div>
              )}
          </div>
      )}

      {/* Stock In / Wastage Modal */}
      {(showStockIn || showWastage) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95">
                <div className={`p-6 border-b border-gray-100 flex justify-between items-center ${showWastage ? 'bg-red-50' : 'bg-white'}`}>
                    <h3 className={`text-xl font-bold ${showWastage ? 'text-red-900' : 'text-gray-900'}`}>
                        {showWastage ? 'Report Wastage' : 'Purchase Entry'}
                    </h3>
                    <button onClick={() => { setShowStockIn(false); setShowWastage(false); }} className="text-gray-400 hover:text-gray-600"><Plus size={24} className="rotate-45" /></button>
                </div>
                <form onSubmit={(e) => handleStockUpdate(e, showWastage ? 'waste' : 'in')} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-bold text-gray-700 mb-1.5">Select Item</label>
                        <select 
                            value={selectedItemId} 
                            onChange={e => setSelectedItemId(e.target.value)}
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        >
                            <option value="">-- Choose Ingredient --</option>
                            {inventory.map(i => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                        </select>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-1.5">{showWastage ? 'Qty Wasted' : 'Qty Added'}</label>
                            <input 
                                type="number" 
                                step="0.01"
                                placeholder="e.g. 5"
                                value={stockQty}
                                onChange={e => setStockQty(e.target.value)}
                                className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                                required
                            />
                        </div>
                        {showStockIn && (
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1.5">Total Cost (₹)</label>
                                <input 
                                    type="number" 
                                    step="1"
                                    placeholder="Total Bill"
                                    value={stockCost}
                                    onChange={e => setStockCost(e.target.value)}
                                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        )}
                    </div>
                    
                    {/* Supplier Field (Only for Stock In) */}
                    {showStockIn && (
                        <div>
                            <label className="block text-sm font-bold text-gray-700 mb-1.5">Vendor / Supplier</label>
                            <div className="relative">
                                <User className="absolute left-3 top-3.5 text-gray-400" size={18} />
                                <input 
                                    type="text" 
                                    placeholder="e.g. Metro Wholesale"
                                    value={supplierName}
                                    onChange={e => setSupplierName(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        </div>
                    )}

                    <div className="pt-4">
                        <button type="submit" className={`w-full py-3 text-white font-bold rounded-xl shadow-lg transition-all flex items-center justify-center gap-2 ${showWastage ? 'bg-red-600 hover:bg-red-700' : 'bg-gray-900 hover:bg-black'}`}>
                            {showWastage ? <Trash2 size={18} /> : <ArrowDownLeft size={18} />} 
                            {showWastage ? 'Confirm Wastage' : 'Confirm Purchase'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
      )}
    </PageLayout>
  );
};
