import React, { useEffect, useState, useMemo } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { api } from '../services/api.ts';
import { generateBusinessInsights } from '../services/geminiService.ts';
import { PageLayout } from '../components/PageLayout.tsx';
import { ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, Tooltip, XAxis, YAxis } from 'recharts';
import { Wallet, DollarSign, ShoppingBag, Activity, PieChart as PieChartIcon, Sparkles, X, Globe, Package, Bike, Download, ShoppingCart, TrendingUp, Loader2 } from 'lucide-react';
import { DashboardMetrics } from '../services/modules/analyticsService.ts';
import { StatsCard } from '../components/dashboard/StatsCard.tsx';
import { RevenueChart } from '../components/dashboard/RevenueChart.tsx';
import { Order, InventoryItem } from '../types.ts';

export const Analytics: React.FC = () => {
  const { currentTenant, inventory } = useCafe();
  
  // State
  const [dateRange, setDateRange] = useState<'today' | 'week' | 'month'>('today');
  const [activeTab, setActiveTab] = useState<'sales' | 'product' | 'inventory'>('sales');
  const [loading, setLoading] = useState(true);
  
  // Metrics & Data
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [reportData, setReportData] = useState<{ orders: Order[], inventory: InventoryItem[] }>({ orders: [], inventory: [] });
  
  // AI Insights
  const [showAiInsights, setShowAiInsights] = useState(false);
  const [aiReport, setAiReport] = useState('');
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);

  useEffect(() => {
      if (currentTenant) {
          setLoading(true);
          
          // Calculate start/end dates for report data fetch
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
          }

          Promise.all([
              api.getDashboardMetrics(currentTenant.id, dateRange),
              api.getRawReportData(currentTenant.id, start, end)
          ])
          .then(([metricsData, rawData]) => {
              setMetrics(metricsData);
              setReportData(rawData);
          })
          .catch(err => {
              console.error("Failed to load analytics", err);
              // Fallback
              setMetrics({ revenue: 0, ordersCount: 0, avgTicket: 0, topItems: [], weeklySales: [], categorySplit: [], sourceSplit: [], typeSplit: [] });
          })
          .finally(() => setLoading(false));
      }
  }, [currentTenant, dateRange]);

  // --- AI Logic ---
  const handleGenerateReport = async () => {
    setShowAiInsights(true);
    if (!aiReport && metrics) {
        setIsGeneratingReport(true);
        const report = await generateBusinessInsights({ revenue: metrics.revenue, orders: metrics.ordersCount, avgValue: metrics.avgTicket, topCategory: metrics.categorySplit[0]?.name || 'None' });
        setAiReport(report);
        setIsGeneratingReport(false);
    }
  };

  // --- Export Logic ---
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
      link.setAttribute("download", `verve_${activeTab}_${new Date().toISOString().slice(0,10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
  };

  // --- Derived Data ---
  const salesSummary = useMemo(() => {
      const summary = {
          cash: 0,
          upi: 0,
          card: 0,
          tax: 0,
      };
      
      reportData.orders.forEach(o => {
          if (o.status === 'cancelled' || o.status === 'refunded') return;
          if (o.paymentMethod === 'cash') summary.cash += o.total;
          if (o.paymentMethod === 'upi') summary.upi += o.total;
          if (o.paymentMethod === 'card') summary.card += o.total;
          summary.tax += o.total - (o.total / 1.05); 
      });
      return summary;
  }, [reportData.orders]);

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
      const source = inventory.length > 0 ? inventory : reportData.inventory;
      return source.reduce((sum, item) => sum + (item.quantity * item.costPerUnit), 0);
  }, [inventory, reportData.inventory]);

  // Visuals
  const isEmerald = currentTenant?.themeColor === 'emerald';
  const accentColor = isEmerald ? '#10b981' : '#f97316'; 
  const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#94a3b8'];
  const SOURCE_COLORS = { direct: '#10b981', zomato: '#ef4444', swiggy: '#f97316', magicpin: '#8b5cf6' };
  
  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-gray-900 text-white p-3 rounded-xl shadow-xl text-xs z-50">
          <p className="font-bold mb-1 capitalize">{label}</p>
          {payload.map((p: any, idx: number) => (
            <p key={idx} style={{ color: p.color }}>
              {p.name}: <span className="font-mono font-bold">{typeof p.value === 'number' && p.value > 1000 ? `₹${p.value.toLocaleString()}` : p.value}</span>
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  const actions = (
      <div className="flex gap-2">
         <div className="flex bg-white rounded-xl shadow-sm border border-gray-100 p-1">
             {(['today', 'week', 'month'] as const).map(range => (
                 <button key={range} onClick={() => setDateRange(range)} className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${dateRange === range ? 'bg-gray-900 text-white shadow' : 'text-gray-500 hover:bg-gray-50'}`}>{range}</button>
             ))}
         </div>
         <button onClick={handleGenerateReport} disabled={!metrics} className="flex items-center gap-2 bg-purple-100 hover:bg-purple-200 text-purple-700 px-4 py-2 rounded-xl transition-colors text-sm font-bold shadow-sm"><Sparkles size={16} /> Insights</button>
         <button onClick={handleExport} className="flex items-center gap-2 bg-green-100 hover:bg-green-200 text-green-700 px-4 py-2 rounded-xl transition-colors text-sm font-bold shadow-sm"><Download size={16} /> Export</button>
      </div>
  );

  return (
    <PageLayout title="Analytics" subtitle="Performance, Sales & Inventory" actions={actions} className="bg-gray-50/50">
      
      {/* AI Modal */}
      {showAiInsights && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-3xl shadow-2xl p-8 max-w-lg w-full animate-in zoom-in-95 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-purple-500 to-indigo-500"></div>
                  <div className="flex justify-between items-start mb-6"><div className="flex items-center gap-3"><div className="p-3 bg-purple-50 rounded-2xl text-purple-600"><Sparkles size={24} /></div><div><h3 className="text-xl font-bold text-gray-900">AI Analysis</h3><p className="text-xs text-gray-500 font-medium">Generated by Gemini</p></div></div><button onClick={() => setShowAiInsights(false)} className="p-2 hover:bg-gray-100 rounded-full"><X size={20} /></button></div>
                  {isGeneratingReport ? <div className="py-12 flex flex-col items-center text-center"><div className="w-12 h-12 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mb-4"></div><p className="font-bold text-gray-800">Crunching Numbers...</p></div> : <div className="bg-purple-50/50 rounded-2xl p-6 border border-purple-100"><div className="prose prose-sm prose-purple font-medium text-gray-700 whitespace-pre-wrap leading-relaxed">{aiReport}</div></div>}
                  <div className="mt-6 flex justify-end"><button onClick={() => setShowAiInsights(false)} className="px-6 py-2.5 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-colors">Close</button></div>
              </div>
          </div>
      )}

      {/* Row 1: High Level Stats */}
      {metrics && (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        <StatsCard 
            label="Gross Revenue" 
            value={`₹${metrics.revenue.toLocaleString('en-IN')}`} 
            sub={`${metrics.ordersCount} orders`}
            icon={Wallet}
            iconColor={isEmerald ? 'text-emerald-600' : 'text-orange-600'}
            iconBg={isEmerald ? 'bg-emerald-50' : 'bg-orange-50'}
            delay={0}
        />
        <StatsCard 
            label="Avg Ticket Size" 
            value={`₹${metrics.avgTicket.toFixed(0)}`} 
            sub="Per customer spend"
            icon={DollarSign}
            iconColor="text-green-600"
            iconBg="bg-green-50"
            delay={100}
        />
        <StatsCard 
            label="Top Selling Item" 
            value={metrics.topItems[0]?.name || 'N/A'} 
            sub={`${metrics.topItems[0]?.quantity || 0} units sold`}
            icon={ShoppingBag}
            iconColor="text-blue-600"
            iconBg="bg-blue-50"
            delay={200}
        />
        <StatsCard 
            label="Asset Value" 
            value={`₹${inventoryValue.toLocaleString('en-IN')}`} 
            sub="Current stock value"
            icon={Package}
            iconColor="text-purple-600"
            iconBg="bg-purple-50"
            delay={300}
        />
      </div>
      )}

      {/* Row 2: Tabs */}
      <div className="flex border-b border-gray-200 mb-6 overflow-x-auto">
          <button onClick={() => setActiveTab('sales')} className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${activeTab === 'sales' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><TrendingUp size={16}/> Sales Performance</button>
          <button onClick={() => setActiveTab('product')} className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${activeTab === 'product' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><ShoppingBag size={16}/> Product Mix</button>
          <button onClick={() => setActiveTab('inventory')} className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 whitespace-nowrap ${activeTab === 'inventory' ? 'border-indigo-600 text-indigo-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}><Package size={16}/> Inventory Details</button>
      </div>

      {/* Row 3: Content */}
      <div className="animate-fade-in min-h-[400px]">
          {loading && <div className="flex justify-center py-20"><Loader2 className="animate-spin text-indigo-600" size={32} /></div>}
          
          {!loading && activeTab === 'sales' && metrics && (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                  {/* Revenue Chart */}
                  <div className="xl:col-span-2 space-y-6">
                      <RevenueChart data={metrics.weeklySales} accentColor={accentColor} />
                      
                      {/* Payment Breakdown */}
                      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                          <h3 className="font-bold text-lg mb-4 text-gray-900">Payment Breakdown</h3>
                          <div className="space-y-4">
                              <div className="flex items-center gap-4">
                                  <div className="w-24 text-sm font-bold text-gray-600">Cash</div>
                                  <div className="flex-1 bg-gray-100 h-3 rounded-full overflow-hidden"><div className="bg-green-500 h-full" style={{ width: `${(salesSummary.cash / Math.max(1, metrics.revenue)) * 100}%` }}></div></div>
                                  <div className="w-20 text-right font-mono text-sm text-gray-900">₹{salesSummary.cash.toFixed(0)}</div>
                              </div>
                              <div className="flex items-center gap-4">
                                  <div className="w-24 text-sm font-bold text-gray-600">UPI</div>
                                  <div className="flex-1 bg-gray-100 h-3 rounded-full overflow-hidden"><div className="bg-blue-500 h-full" style={{ width: `${(salesSummary.upi / Math.max(1, metrics.revenue)) * 100}%` }}></div></div>
                                  <div className="w-20 text-right font-mono text-sm text-gray-900">₹{salesSummary.upi.toFixed(0)}</div>
                              </div>
                              <div className="flex items-center gap-4">
                                  <div className="w-24 text-sm font-bold text-gray-600">Card</div>
                                  <div className="flex-1 bg-gray-100 h-3 rounded-full overflow-hidden"><div className="bg-purple-500 h-full" style={{ width: `${(salesSummary.card / Math.max(1, metrics.revenue)) * 100}%` }}></div></div>
                                  <div className="w-20 text-right font-mono text-sm text-gray-900">₹{salesSummary.card.toFixed(0)}</div>
                              </div>
                          </div>
                      </div>
                  </div>

                  {/* Sidebar Widgets */}
                  <div className="space-y-6">
                      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col w-full">
                          <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><Bike size={18} className="text-gray-400" /> Channel Mix</h3><p className="text-xs text-gray-400 mb-6">Sales by Source</p>
                          <div className="h-[200px] w-full min-w-0">{metrics.sourceSplit.length > 0 ? <ResponsiveContainer width="100%" height="100%"><BarChart data={metrics.sourceSplit} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}><XAxis type="number" hide /><YAxis dataKey="name" type="category" width={60} tick={{fontSize: 10, fontWeight: 'bold', fill: '#6b7280'}} /><Tooltip cursor={{fill: '#f9fafb'}} content={<CustomTooltip />} /><Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>{metrics.sourceSplit.map((entry, index) => <Cell key={`cell-${index}`} fill={(SOURCE_COLORS as any)[entry.name] || '#6366f1'} />)}</Bar></BarChart></ResponsiveContainer> : <div className="h-full flex items-center justify-center text-gray-400 text-sm">No data</div>}</div>
                      </div>
                      
                      <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100">
                          <div className="flex items-center gap-3 mb-2"><div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg"><Activity size={18} /></div><span className="text-sm font-bold text-gray-600">Tax Collected</span></div>
                          <div className="text-3xl font-black text-gray-900">₹{salesSummary.tax.toFixed(0)}</div>
                      </div>
                  </div>
              </div>
          )}

          {!loading && activeTab === 'product' && metrics && (
              <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
                  {/* Category Pie */}
                  <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col w-full">
                      <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><PieChartIcon size={18} className="text-gray-400" /> Category Breakdown</h3><p className="text-xs text-gray-400 mb-6">Revenue distribution</p>
                      <div className="flex items-center gap-4 w-full h-[300px]">{metrics.categorySplit.length > 0 ? <ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={metrics.categorySplit} innerRadius={60} outerRadius={80} paddingAngle={5} dataKey="value">{metrics.categorySplit.map((entry, index) => <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />)}</Pie><Tooltip content={<CustomTooltip />} /></PieChart></ResponsiveContainer> : <div className="h-full w-full flex items-center justify-center text-gray-400 text-sm">No data</div>}</div>
                      <div className="grid grid-cols-2 gap-2 mt-4">
                          {metrics.categorySplit.map((entry, i) => <div key={i} className="flex items-center justify-between text-xs"><div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div><span className="text-gray-600 truncate capitalize">{entry.name}</span></div><span className="font-bold">{(entry.value / Math.max(1, metrics.revenue) * 100).toFixed(0)}%</span></div>)}
                      </div>
                  </div>

                  {/* Tabular Data */}
                  <div className="xl:col-span-2 bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
                      <div className="p-6 border-b border-gray-100 bg-gray-50"><h3 className="font-bold text-gray-900 flex items-center gap-2"><ShoppingCart size={18} /> Detailed Product Mix</h3></div>
                      <div className="flex-1 overflow-y-auto max-h-[500px]">
                          <table className="w-full text-left">
                              <thead className="bg-white border-b border-gray-100 sticky top-0">
                                  <tr><th className="p-4 text-xs font-bold text-gray-500 uppercase">Item</th><th className="p-4 text-xs font-bold text-gray-500 uppercase">Category</th><th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Sold</th><th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Revenue</th></tr>
                              </thead>
                              <tbody className="divide-y divide-gray-100">
                                  {productMix.map(([name, data]) => (
                                      <tr key={name} className="hover:bg-gray-50 transition-colors">
                                          <td className="p-4 font-bold text-gray-900">{name}</td>
                                          <td className="p-4 text-sm text-gray-500 capitalize">{data.category}</td>
                                          <td className="p-4 text-sm font-bold text-gray-900 text-right">{data.qty}</td>
                                          <td className="p-4 text-sm font-mono text-gray-600 text-right">₹{data.revenue.toLocaleString()}</td>
                                      </tr>
                                  ))}
                              </tbody>
                          </table>
                      </div>
                  </div>
              </div>
          )}

          {!loading && activeTab === 'inventory' && (
              <div className="space-y-6">
                  {/* Inventory Table */}
                  <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
                      <table className="w-full text-left">
                          <thead className="bg-gray-50 border-b border-gray-100">
                              <tr>
                                  <th className="p-4 text-xs font-bold text-gray-500 uppercase">Item Name</th>
                                  <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Stock Level</th>
                                  <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Avg Cost</th>
                                  <th className="p-4 text-xs font-bold text-gray-500 uppercase text-right">Total Value</th>
                              </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                              {(inventory.length > 0 ? inventory : reportData.inventory).map(item => (
                                  <tr key={item.id} className="hover:bg-gray-50 transition-colors">
                                      <td className="p-4 font-bold text-gray-900">{item.name}</td>
                                      <td className="p-4 text-sm text-gray-600 text-right">{Number(item.quantity).toFixed(2)} {item.unit}</td>
                                      <td className="p-4 text-sm text-gray-600 text-right">₹{Number(item.costPerUnit).toFixed(2)}</td>
                                      <td className="p-4 text-sm font-mono font-bold text-gray-900 text-right">₹{(item.quantity * item.costPerUnit).toFixed(2)}</td>
                                  </tr>
                              ))}
                          </tbody>
                      </table>
                  </div>
              </div>
          )}
      </div>
    </PageLayout>
  );
};