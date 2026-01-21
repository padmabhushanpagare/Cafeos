
import React, { useState, useEffect, useMemo } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { Download, Calendar, DollarSign, Package, CreditCard, ShoppingBag, Loader2 } from 'lucide-react';
import { api } from '../services/api';
import { Order, InventoryItem } from '../types';

export const Reports: React.FC = () => {
  const { currentTenant, inventory, taxEnabled } = useCafe();
  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month' | 'custom'>('today');
  const [activeTab, setActiveTab] = useState<'sales' | 'product' | 'inventory'>('sales');
  const [loading, setLoading] = useState(false);
  const [reportData, setReportData] = useState<{ orders: Order[], inventory: InventoryItem[] }>({ orders: [], inventory: [] });
  
  // Custom Date Range
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 7));
  const [endDate, setEndDate] = useState(new Date().toISOString().slice(0, 7));

  const fetchReportData = async () => {
      if (!currentTenant) return;
      setLoading(true);
      
      let start = new Date();
      let end = new Date();
      end.setHours(23, 59, 59, 999);

      if (dateRange === 'today') {
          start.setHours(0, 0, 0, 0);
      } else if (dateRange === 'week') {
          start.setDate(end.getDate() - 7);
          start.setHours(0, 0, 0, 0);
      } else if (dateRange === 'month') {
          start.setDate(1); // 1st of month
          start.setHours(0, 0, 0, 0);
      } else {
          start = new Date(startDate);
          end = new Date(endDate);
          end.setHours(23, 59, 59, 999);
      }

      const data = await api.getRawReportData(currentTenant.id, start, end);
      setReportData(data);
      setLoading(false);
  };

  useEffect(() => {
      if (dateRange !== 'custom') {
          fetchReportData();
      }
  }, [dateRange, currentTenant]);

  // Calculations
  const salesSummary = useMemo(() => {
      const summary = {
          totalRevenue: 0,
          cash: 0,
          upi: 0,
          card: 0,
          tax: 0,
          discount: 0,
          orderCount: reportData.orders.length
      };
      
      reportData.orders.forEach(o => {
          if (o.status === 'cancelled' || o.status === 'refunded') return;
          summary.totalRevenue += o.total;
          if (o.paymentMethod === 'cash') summary.cash += o.total;
          if (o.paymentMethod === 'upi') summary.upi += o.total;
          if (o.paymentMethod === 'card') summary.card += o.total;
          
          // Estimate tax (assuming 5% included or added logic)
          // For reporting accuracy, this should come from DB if stored separately. 
          // Here we reverse calc based on 5% taxEnabled logic in POS
          if (taxEnabled) {
            summary.tax += o.total - (o.total / 1.05); 
          }
          
          if (o.discount) {
              summary.discount += o.discount.type === 'fixed' ? o.discount.value : (o.total * o.discount.value / 100);
          }
      });
      return summary;
  }, [reportData.orders, taxEnabled]);

  const productMix = useMemo(() => {
      const mix: Record<string, { qty: number, revenue: number, category: string }> = {};
      reportData.orders.forEach(o => {
          if (o.status === 'cancelled' || o.status === 'refunded') return;
          o.items.forEach(item => {
              if (!mix[item.name]) mix[item.name] = { qty: 0, revenue: 0, category: item.category };
              mix[item.name].qty += item.quantity;
              mix[item.name].revenue += (item.price * item.quantity);
          });
      });
      return Object.entries(mix).sort((a,b) => b[1].qty - a[1].qty);
  }, [reportData.orders]);

  const inventoryValue = useMemo(() => {
      // Use live inventory from context if fresher, else from fetch
      const source = inventory.length > 0 ? inventory : reportData.inventory;
      return source.reduce((sum, item) => sum + (item.quantity * item.costPerUnit), 0);
  }, [inventory, reportData.inventory]);

  const handleExport = () => {
      let csvContent = "data:text/csv;charset=utf-8,";
      
      if (activeTab === 'sales') {
          csvContent += "Date,Order ID,Customer,Payment Method,Total,Status\n";
          reportData.orders.forEach(o => {
              const row = [
                  new Date(o.timestamp).toLocaleDateString(),
                  o.id,
                  o.customerName || 'Guest',
                  o.paymentMethod,
                  o.total.toFixed(2),
                  o.status
              ].join(",");
              csvContent += row + "\n";
          });
      } else if (activeTab === 'product') {
          csvContent += "Item Name,Category,Quantity Sold,Revenue\n";
          productMix.forEach(([name, data]) => {
              const row = [name, data.category, data.qty, data.revenue.toFixed(2)].join(",");
              csvContent += row + "\n";
          });
      } else {
          csvContent += "Item Name,Quantity,Unit,Cost Per Unit,Total Value\n";
          const source = inventory.length > 0 ? inventory : reportData.inventory;
          source.forEach(i => {
              const row = [i.name, i.quantity, i.unit, i.costPerUnit, (i.quantity * i.costPerUnit).toFixed(2)].join(",");
              csvContent += row + "\n";
          });
      }

      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `verve_report_${activeTab}_${new Date().toISOString().slice(0,10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  const actions = (
      <div className="flex gap-2 items-center">
          <div className="flex bg-white dark:bg-gray-800 rounded-lg p-1 border border-gray-200 dark:border-gray-700">
              {(['today', 'week', 'month'] as const).map(range => (
                  <button key={range} onClick={() => setDateRange(range)} className={`px-3 py-1.5 text-xs font-bold rounded-md capitalize ${dateRange === range ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900' : 'text-gray-500 dark:text-gray-400'}`}>{range}</button>
              ))}
              <button onClick={() => setDateRange('custom')} className={`px-3 py-1.5 text-xs font-bold rounded-md capitalize ${dateRange === 'custom' ? 'bg-gray-900 dark:bg-white text-white dark:text-gray-900' : 'text-gray-500 dark:text-gray-400'}`}>Custom</button>
          </div>
          {dateRange === 'custom' && (
              <div className="flex gap-2">
                  <input type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="px-2 py-1.5 text-xs border rounded bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-white" />
                  <input type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="px-2 py-1.5 text-xs border rounded bg-white dark:bg-gray-800 dark:border-gray-700 dark:text-white" />
                  <button onClick={fetchReportData} className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded">Go</button>
              </div>
          )}
          <button onClick={handleExport} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg text-xs font-bold hover:bg-green-700 transition-colors shadow-sm ml-2">
              <Download size={14} /> Export CSV
          </button>
      </div>
  );

  return (
    <PageLayout title="Financial Reports" subtitle="Performance analytics and data export" actions={actions}>
        
        {/* TABS */}
        <div className="flex border-b border-gray-200 dark:border-gray-700 mb-6">
            <button onClick={() => setActiveTab('sales')} className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'sales' ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400' : 'border-transparent text-gray-500 dark:text-gray-400'}`}><DollarSign size={16}/> Sales Summary</button>
            <button onClick={() => setActiveTab('product')} className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'product' ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400' : 'border-transparent text-gray-500 dark:text-gray-400'}`}><ShoppingBag size={16}/> Product Mix</button>
            <button onClick={() => setActiveTab('inventory')} className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'inventory' ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400' : 'border-transparent text-gray-500 dark:text-gray-400'}`}><Package size={16}/> Inventory Value</button>
        </div>

        {loading ? (
            <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-600" size={32} /></div>
        ) : (
            <div className="animate-fade-in">
                
                {/* SALES SUMMARY VIEW */}
                {activeTab === 'sales' && (
                    <div className="space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Total Revenue</p>
                                <p className="text-2xl font-black text-gray-900 dark:text-white">₹{salesSummary.totalRevenue.toLocaleString()}</p>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Orders</p>
                                <p className="text-2xl font-black text-gray-900 dark:text-white">{salesSummary.orderCount}</p>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Avg Ticket</p>
                                <p className="text-2xl font-black text-indigo-600 dark:text-indigo-400">₹{salesSummary.orderCount > 0 ? (salesSummary.totalRevenue / salesSummary.orderCount).toFixed(0) : 0}</p>
                            </div>
                            <div className="bg-white dark:bg-gray-800 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-1">Tax Collected</p>
                                <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400">₹{salesSummary.tax.toFixed(0)}</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 p-6">
                            <h3 className="font-bold text-lg mb-4 text-gray-900 dark:text-white">Payment Breakdown</h3>
                            <div className="space-y-4">
                                <div className="flex items-center gap-4">
                                    <div className="w-24 text-sm font-bold text-gray-600 dark:text-gray-300">Cash</div>
                                    <div className="flex-1 bg-gray-100 dark:bg-gray-700 h-3 rounded-full overflow-hidden">
                                        <div className="bg-green-500 h-full" style={{ width: `${(salesSummary.cash / Math.max(1, salesSummary.totalRevenue)) * 100}%` }}></div>
                                    </div>
                                    <div className="w-20 text-right font-mono text-sm text-gray-900 dark:text-white">₹{salesSummary.cash.toFixed(0)}</div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-24 text-sm font-bold text-gray-600 dark:text-gray-300">UPI</div>
                                    <div className="flex-1 bg-gray-100 dark:bg-gray-700 h-3 rounded-full overflow-hidden">
                                        <div className="bg-blue-500 h-full" style={{ width: `${(salesSummary.upi / Math.max(1, salesSummary.totalRevenue)) * 100}%` }}></div>
                                    </div>
                                    <div className="w-20 text-right font-mono text-sm text-gray-900 dark:text-white">₹{salesSummary.upi.toFixed(0)}</div>
                                </div>
                                <div className="flex items-center gap-4">
                                    <div className="w-24 text-sm font-bold text-gray-600 dark:text-gray-300">Card</div>
                                    <div className="flex-1 bg-gray-100 dark:bg-gray-700 h-3 rounded-full overflow-hidden">
                                        <div className="bg-purple-500 h-full" style={{ width: `${(salesSummary.card / Math.max(1, salesSummary.totalRevenue)) * 100}%` }}></div>
                                    </div>
                                    <div className="w-20 text-right font-mono text-sm text-gray-900 dark:text-white">₹{salesSummary.card.toFixed(0)}</div>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* PRODUCT MIX VIEW */}
                {activeTab === 'product' && (
                    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                        <table className="w-full text-left">
                            <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                                <tr>
                                    <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">Item Name</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">Category</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase text-right">Qty Sold</th>
                                    <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase text-right">Revenue</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                {productMix.map(([name, data]) => (
                                    <tr key={name} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                                        <td className="p-4 font-bold text-gray-900 dark:text-white">{name}</td>
                                        <td className="p-4 text-sm text-gray-500 dark:text-gray-400 capitalize">{data.category}</td>
                                        <td className="p-4 text-sm font-bold text-gray-900 dark:text-white text-right">{data.qty}</td>
                                        <td className="p-4 text-sm font-mono text-gray-600 dark:text-gray-300 text-right">₹{data.revenue.toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* INVENTORY VALUATION VIEW */}
                {activeTab === 'inventory' && (
                    <div className="space-y-6">
                        <div className="bg-emerald-50 dark:bg-emerald-900/30 p-6 rounded-2xl border border-emerald-100 dark:border-emerald-800 flex justify-between items-center">
                            <div>
                                <h3 className="font-bold text-emerald-900 dark:text-emerald-100 text-lg">Total Asset Value</h3>
                                <p className="text-emerald-700 dark:text-emerald-300 text-sm">Value of current stock on hand</p>
                            </div>
                            <div className="text-3xl font-black text-emerald-600 dark:text-emerald-400">₹{inventoryValue.toLocaleString()}</div>
                        </div>

                        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                                    <tr>
                                        <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase">Item</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase text-right">Stock</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase text-right">Avg Cost</th>
                                        <th className="p-4 text-xs font-bold text-gray-500 dark:text-gray-400 uppercase text-right">Total Value</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
                                    {(inventory.length > 0 ? inventory : reportData.inventory).map(item => (
                                        <tr key={item.id} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                                            <td className="p-4 font-bold text-gray-900 dark:text-white">{item.name}</td>
                                            <td className="p-4 text-sm text-gray-600 dark:text-gray-300 text-right">{item.quantity} {item.unit}</td>
                                            <td className="p-4 text-sm text-gray-600 dark:text-gray-300 text-right">₹{item.costPerUnit.toFixed(2)}</td>
                                            <td className="p-4 text-sm font-mono font-bold text-gray-900 dark:text-white text-right">₹{(item.quantity * item.costPerUnit).toFixed(2)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        )}
    </PageLayout>
  );
};
