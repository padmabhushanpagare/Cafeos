
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { PageLayout } from '../components/PageLayout.tsx';
import { AlertTriangle, Search, Plus, ArrowDownLeft, Package, DollarSign, History, Trash2, Loader2, User, Filter, CheckCircle2, Sparkles, BrainCircuit } from 'lucide-react';
import { generateRestockSuggestion } from '../services/geminiService.ts';

export const Inventory: React.FC = () => {
  const { inventory, updateInventory, addInventoryLog, currentUser, currentTenant, inventoryLogs, orders } = useCafe();
  const [searchTerm, setSearchTerm] = useState('');
  const [showStockIn, setShowStockIn] = useState(false);
  const [showWastage, setShowWastage] = useState(false);
  const [activeTab, setActiveTab] = useState<'stock' | 'history' | 'forecast'>('stock');
  const [viewFilter, setViewFilter] = useState<'all' | 'low'>('all');
  const [logFilter, setLogFilter] = useState<'all' | 'in' | 'waste' | 'out'>('all');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [stockCost, setStockCost] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [forecast, setForecast] = useState<any[]>([]);
  const [loadingForecast, setLoadingForecast] = useState(false);

  const filteredInventory = inventory.filter(item => 
    item.name.toLowerCase().includes(searchTerm.toLowerCase()) &&
    (viewFilter === 'all' || item.quantity <= item.threshold)
  );
  
  const filteredLogs = inventoryLogs.filter(log => logFilter === 'all' || log.type === logFilter);
  const totalStockValue = inventory.reduce((sum, item) => sum + (item.quantity * item.costPerUnit), 0);
  const lowStockCount = inventory.filter(i => i.quantity <= i.threshold).length;

  const handleStockUpdate = async (e: React.FormEvent, type: 'in' | 'waste') => {
    e.preventDefault();
    if(!selectedItemId || !stockQty || !currentTenant) return;
    const item = inventory.find(i => i.id === selectedItemId);
    if(item) {
        const qty = parseFloat(stockQty);
        let newQty = item.quantity + (type === 'in' ? qty : -qty);
        newQty = Math.max(0, newQty);
        updateInventory(item.id, newQty);
        await addInventoryLog({
            tenantId: currentTenant.id,
            itemName: item.name,
            qty: qty,
            type: type,
            user: currentUser?.name || 'Staff',
            supplier: supplierName || undefined
        });
        setShowStockIn(false); setShowWastage(false); setStockQty(''); setStockCost(''); setSupplierName(''); setSelectedItemId('');
    }
  };

  const generateForecast = async () => {
      setLoadingForecast(true);
      try {
          const salesHistory = orders.slice(0, 50).map(o => `${o.timestamp}: ${o.items.map(i => `${i.quantity}x ${i.name}`).join(', ')}`).join('\n');
          const suggestions = await generateRestockSuggestion(inventory, salesHistory);
          setForecast(suggestions);
      } catch (e) { alert("Failed to generate forecast."); } finally { setLoadingForecast(false); }
  };

  const acceptSuggestion = (suggestion: any) => {
      const item = inventory.find(i => i.name.toLowerCase() === suggestion.itemName.toLowerCase());
      if (item) { setSelectedItemId(item.id); setStockQty(suggestion.suggestedPurchase.toString()); setStockCost(suggestion.estimatedCost.toString()); setShowStockIn(true); }
      else { alert("Item not found in inventory."); }
  }

  const actions = (
      <div className="flex gap-2">
         <button onClick={() => setShowWastage(true)} className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 border border-red-100 rounded-xl hover:bg-red-100 transition-all font-bold text-sm"><Trash2 size={16} /> Report Wastage</button>
         <button onClick={() => setShowStockIn(true)} className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all shadow-lg font-medium"><ArrowDownLeft size={18} /> Stock In</button>
      </div>
  );

  return (
    <PageLayout title="Inventory Management" subtitle="Track raw materials and stock purchases" actions={actions}>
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
      <div className="mb-6 flex gap-4 border-b border-gray-200">
          <button onClick={() => setActiveTab('stock')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'stock' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Current Stock</button>
          <button onClick={() => setActiveTab('history')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'history' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>Transaction Logs</button>
          <button onClick={() => setActiveTab('forecast')} className={`pb-2 px-1 text-sm font-bold transition-colors border-b-2 ${activeTab === 'forecast' ? 'border-purple-600 text-purple-600' : 'border-transparent text-gray-500 hover:text-gray-700'} flex items-center gap-2`}><Sparkles size={14}/> Smart Forecast</button>
      </div>
      {activeTab === 'stock' && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden min-h-[400px]">
            <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200">
                    <tr><th className="p-5 font-semibold text-gray-600 text-sm uppercase">Item Name</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase">Stock Level</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase">Unit</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase">Avg Cost</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase text-right">Adjust</th></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                    {filteredInventory.map(item => (
                        <tr key={item.id} className="hover:bg-gray-50 group transition-colors">
                            <td className="p-5 font-bold text-gray-800">{item.name}</td>
                            <td className="p-5"><span className={`font-bold text-lg ${item.quantity <= item.threshold ? 'text-red-600' : 'text-gray-800'}`}>{Number(item.quantity).toFixed(2)}</span></td>
                            <td className="p-5 text-gray-500 font-medium text-sm">{item.unit}</td>
                            <td className="p-5 text-gray-800 font-mono">₹{Number(item.costPerUnit).toFixed(2)}</td>
                            <td className="p-5 text-right"><div className="flex justify-end gap-2"><button onClick={() => updateInventory(item.id, Math.max(0, item.quantity - 1))} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center font-bold">-</button><button onClick={() => updateInventory(item.id, item.quantity + 1)} className="w-8 h-8 rounded-lg bg-gray-100 flex items-center justify-center font-bold">+</button></div></td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
      )}
      {/* ... other tabs ... */}
    </PageLayout>
  );
};
