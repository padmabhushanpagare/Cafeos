
import React, { useEffect, useState } from 'react';
import { useCafe } from '../context/CafeContext';
import { api } from '../services/api';
import { generateBusinessInsights } from '../services/geminiService';
import { PageLayout } from '../components/PageLayout';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, BarChart, Bar, Legend } from 'recharts';
import { TrendingUp, Wallet, Activity, DollarSign, PieChart as PieChartIcon, ShoppingBag, Sparkles, X, Globe, Clock, Package, Loader2, Bike, LayoutGrid } from 'lucide-react';
import { DashboardMetrics } from '../services/modules/analyticsService';
import { AppView } from '../types';

export const Dashboard: React.FC = () => {
  const { currentTenant, inventory, setView } = useCafe();
  const [showAiInsights, setShowAiInsights] = useState(false);
  const [aiReport, setAiReport] = useState('');
  const [isGeneratingReport, setIsGeneratingReport] = useState(false);
  
  // Metrics State
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  const [timeRange, setTimeRange] = useState<'today' | 'week' | 'month'>('today');

  useEffect(() => {
      if (currentTenant) {
          setLoadingMetrics(true);
          api.getDashboardMetrics(currentTenant.id, timeRange)
             .then(data => setMetrics(data))
             .finally(() => setLoadingMetrics(false));
      }
  }, [currentTenant, timeRange]);

  // --- AI REPORT GENERATION ---
  const handleGenerateReport = async () => {
    setShowAiInsights(true);
    if (!aiReport && metrics) {
        setIsGeneratingReport(true);
        const stats = {
            revenue: metrics.revenue,
            orders: metrics.ordersCount,
            avgValue: metrics.avgTicket,
            topCategory: metrics.categorySplit[0]?.name || 'None'
        };
        const report = await generateBusinessInsights(stats);
        setAiReport(report);
        setIsGeneratingReport(false);
    }
  };

  // --- THEME ---
  const isEmerald = currentTenant?.themeColor === 'emerald';
  const accentColor = isEmerald ? '#10b981' : '#f97316'; 
  const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#94a3b8'];
  const SOURCE_COLORS = { direct: '#10b981', zomato: '#ef4444', swiggy: '#f97316', magicpin: '#8b5cf6' };

  // Low Stock Calculation
  const lowStockItems = inventory.filter(i => i.quantity <= i.threshold);

  const actions = (
      <div className="flex gap-2">
         <div className="flex bg-white rounded-xl shadow-sm border border-gray-100 p-1">
             {(['today', 'week', 'month'] as const).map(range => (
                 <button 
                    key={range} 
                    onClick={() => setTimeRange(range)} 
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-all ${timeRange === range ? 'bg-gray-900 text-white shadow' : 'text-gray-500 hover:bg-gray-50'}`}
                 >
                     {range}
                 </button>
             ))}
         </div>
         <button onClick={handleGenerateReport} disabled={!metrics} className="flex items-center gap-2 bg-purple-100 hover:bg-purple-200 text-purple-700 px-4 py-2 rounded-xl transition-colors text-sm font-bold shadow-sm">
            <Sparkles size={16} /> AI Insights
         </button>
      </div>
  );

  const CustomTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="bg-gray-900 text-white p-3 rounded-xl shadow-xl text-xs z-50">
          <p className="font-bold mb-1 capitalize">{label}</p>
          {payload.map((p: any, idx: number) => (
             <p key={idx} style={{ color: p.color }}>
                {p.name}: <span className="font-mono font-bold">
                    {typeof p.value === 'number' && p.value > 1000 ? `₹${p.value.toLocaleString()}` : p.value}
                </span>
             </p>
          ))}
        </div>
      );
    }
    return null;
  };

  if (loadingMetrics || !metrics) {
      return (
          <PageLayout title="Business Overview" actions={actions}>
              <div className="h-[60vh] flex flex-col items-center justify-center">
                  <Loader2 size={40} className="animate-spin text-gray-300 mb-4" />
                  <p className="text-gray-400 font-medium">Crunching the numbers...</p>
              </div>
          </PageLayout>
      );
  }

  return (
    <PageLayout title="Business Overview" subtitle="Real-time Financial Analytics" actions={actions} className="bg-gray-50/50">
      
      {/* AI INSIGHTS MODAL */}
      {showAiInsights && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-3xl shadow-2xl p-8 max-w-lg w-full animate-in zoom-in-95 relative overflow-hidden">
                  <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-purple-500 to-indigo-500"></div>
                  <div className="flex justify-between items-start mb-6">
                      <div className="flex items-center gap-3">
                          <div className="p-3 bg-purple-50 rounded-2xl text-purple-600"><Sparkles size={24} /></div>
                          <div><h3 className="text-xl font-bold text-gray-900">AI Daily Brief</h3><p className="text-xs text-gray-500 font-medium">Generated by Gemini 2.5 Flash</p></div>
                      </div>
                      <button onClick={() => setShowAiInsights(false)} className="p-2 hover:bg-gray-100 rounded-full"><X size={20} /></button>
                  </div>
                  
                  {isGeneratingReport ? (
                      <div className="py-12 flex flex-col items-center text-center">
                          <div className="w-12 h-12 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mb-4"></div>
                          <p className="font-bold text-gray-800">Analyzing Financials...</p>
                          <p className="text-sm text-gray-500">Calculating margins and operational efficiency</p>
                      </div>
                  ) : (
                      <div className="bg-purple-50/50 rounded-2xl p-6 border border-purple-100">
                          <div className="prose prose-sm prose-purple font-medium text-gray-700 whitespace-pre-wrap leading-relaxed">
                              {aiReport}
                          </div>
                      </div>
                  )}

                  <div className="mt-6 flex justify-end">
                      <button onClick={() => setShowAiInsights(false)} className="px-6 py-2.5 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-colors">Close Brief</button>
                  </div>
              </div>
          </div>
      )}

      {/* 1. HERO METRICS ROW */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-8">
        {[
            { 
                label: 'Gross Revenue', 
                value: `₹${metrics.revenue.toLocaleString('en-IN')}`, 
                icon: Wallet, 
                color: isEmerald ? 'text-emerald-600' : 'text-orange-600', 
                bg: isEmerald ? 'bg-emerald-50' : 'bg-orange-50', 
                sub: `${metrics.ordersCount} orders` 
            },
            { 
                label: 'Avg Ticket Size', 
                value: `₹${metrics.avgTicket.toFixed(0)}`, 
                icon: DollarSign, 
                color: 'text-green-600', 
                bg: 'bg-green-50', 
                sub: 'Per customer spend',
            },
            { 
                label: 'Top Selling Item', 
                value: metrics.topItems[0]?.name || 'N/A', 
                icon: ShoppingBag, 
                color: 'text-blue-600', 
                bg: 'bg-blue-50', 
                sub: `${metrics.topItems[0]?.quantity || 0} units sold` 
            },
            { 
                label: 'Inventory Alerts', 
                value: lowStockItems.length, 
                icon: Activity, 
                color: lowStockItems.length > 0 ? 'text-red-600' : 'text-purple-600', 
                bg: lowStockItems.length > 0 ? 'bg-red-50' : 'bg-purple-50', 
                sub: 'Items below threshold' 
            },
        ].map((stat, i) => (
            <div key={i} className="bg-white p-6 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:border-gray-200 transition-all group">
                <div className="flex justify-between items-start mb-3">
                    <div className={`p-3.5 rounded-2xl ${stat.bg} ${stat.color} transition-transform group-hover:scale-110`}>
                        <stat.icon size={22} strokeWidth={2.5} />
                    </div>
                </div>
                <div>
                    <h3 className={`text-2xl font-black mb-1 text-gray-900 truncate`}>{stat.value}</h3>
                    <div className="flex justify-between items-center">
                        <p className="text-sm text-gray-500 font-bold">{stat.label}</p>
                        <p className="text-xs text-gray-400 font-medium">{stat.sub}</p>
                    </div>
                </div>
            </div>
        ))}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-8">
        
        {/* 2. MAIN CHARTS AREA */}
        <div className="xl:col-span-2 space-y-8">
            
            {/* Sales Velocity */}
            <div className="bg-white p-8 rounded-3xl shadow-sm border border-gray-100 flex flex-col">
                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h3 className="font-bold text-gray-900 text-lg flex items-center gap-2"><TrendingUp size={18} className="text-gray-400" /> Hourly Velocity</h3>
                        <p className="text-xs text-gray-400 font-medium">Sales trend by hour of day</p>
                    </div>
                </div>
                <div className="h-[300px] w-full min-w-0" style={{ minHeight: '300px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={metrics.hourlyTraffic}>
                        <defs>
                            <linearGradient id="colorSales" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor={accentColor} stopOpacity={0.2}/>
                                <stop offset="95%" stopColor={accentColor} stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                        <XAxis dataKey="hour" stroke="#9ca3af" fontSize={11} tickLine={false} axisLine={false} dy={10} />
                        <YAxis stroke="#9ca3af" fontSize={11} tickLine={false} axisLine={false} dx={-10} tickFormatter={(value) => `₹${value}`} />
                        <Tooltip content={<CustomTooltip />} cursor={{ stroke: accentColor, strokeWidth: 1, strokeDasharray: '4 4' }} />
                        <Area type="monotone" dataKey="sales" name="Sales" stroke={accentColor} strokeWidth={3} fillOpacity={1} fill="url(#colorSales)" />
                    </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Category Mix */}
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col w-full">
                    <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><PieChartIcon size={18} className="text-gray-400" /> Category Split</h3>
                    <p className="text-xs text-gray-400 mb-6">Revenue distribution</p>
                    <div className="flex items-center gap-4 w-full">
                         <div className="h-[200px] flex-1 min-w-0 w-full" style={{ minHeight: '200px' }}>
                            {metrics.categorySplit.length > 0 ? (
                                <ResponsiveContainer width="100%" height="100%">
                                    <PieChart>
                                        <Pie data={metrics.categorySplit} innerRadius={40} outerRadius={60} paddingAngle={5} dataKey="value">
                                            {metrics.categorySplit.map((entry, index) => (
                                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                            ))}
                                        </Pie>
                                        <Tooltip content={<CustomTooltip />} />
                                    </PieChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full flex items-center justify-center text-gray-400 text-sm">No data</div>
                            )}
                         </div>
                         <div className="w-32 text-xs space-y-2 flex-shrink-0">
                             {metrics.categorySplit.slice(0, 4).map((entry, i) => (
                                 <div key={i} className="flex items-center justify-between">
                                     <div className="flex items-center gap-1.5">
                                         <div className="w-2 h-2 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }}></div>
                                         <span className="text-gray-600 truncate max-w-[60px] capitalize">{entry.name}</span>
                                     </div>
                                     <span className="font-bold">{(entry.value / Math.max(1, metrics.revenue) * 100).toFixed(0)}%</span>
                                 </div>
                             ))}
                         </div>
                    </div>
                </div>

                {/* Sales Channels */}
                <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col w-full">
                    <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><Bike size={18} className="text-gray-400" /> Channel Mix</h3>
                    <p className="text-xs text-gray-400 mb-6">Sales by Source</p>
                    <div className="h-[200px] w-full min-w-0" style={{ minHeight: '200px' }}>
                        {metrics.sourceSplit.length > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={metrics.sourceSplit} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="#f3f4f6" />
                                    <XAxis type="number" hide />
                                    <YAxis dataKey="name" type="category" width={60} tick={{fontSize: 10, fontWeight: 'bold', fill: '#6b7280'}} />
                                    <Tooltip cursor={{fill: '#f9fafb'}} content={<CustomTooltip />} />
                                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={20}>
                                        {metrics.sourceSplit.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={(SOURCE_COLORS as any)[entry.name] || '#6366f1'} />
                                        ))}
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        ) : (
                            <div className="h-full flex items-center justify-center text-gray-400 text-sm">No data</div>
                        )}
                    </div>
                </div>

            </div>
        </div>

        {/* 3. RIGHT SIDEBAR (TOP ITEMS & STAFFING) */}
        <div className="space-y-6">
            
            {/* Top Items */}
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col">
                <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><Globe size={18} className="text-gray-400" /> Top Performers</h3>
                <p className="text-xs text-gray-400 mb-6">Highest quantity sold</p>
                
                <div className="h-[200px] w-full min-w-0 overflow-y-auto pr-2">
                    {metrics.topItems.length > 0 ? (
                        <ul className="space-y-3">
                            {metrics.topItems.map((item, idx) => (
                                <li key={idx} className="flex items-center justify-between text-sm">
                                    <div className="flex items-center gap-3">
                                        <span className="w-5 h-5 bg-gray-100 rounded-full flex items-center justify-center text-[10px] font-bold text-gray-600">{idx + 1}</span>
                                        <span className="font-medium text-gray-700 truncate max-w-[120px]" title={item.name}>{item.name}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="font-bold text-gray-900 block">{item.quantity} sold</span>
                                        <span className="text-[10px] text-gray-400">₹{item.revenue}</span>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <div className="h-full flex items-center justify-center text-gray-400 text-sm">No sales yet</div>
                    )}
                </div>
            </div>

            {/* Staffing Guide */}
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex flex-col">
                <h3 className="font-bold text-gray-900 mb-1 flex items-center gap-2"><Clock size={18} className="text-gray-400" /> Busy Hours</h3>
                <p className="text-xs text-gray-400 mb-6">Order volume by hour</p>
                <div className="h-[160px] w-full min-w-0" style={{ minHeight: '160px' }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={metrics.hourlyTraffic}>
                            <Tooltip cursor={{fill: '#f3f4f6'}} content={<CustomTooltip />} />
                            <Bar dataKey="orders" name="Orders" fill={isEmerald ? '#34d399' : '#fb923c'} radius={[4, 4, 0, 0]} barSize={16} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Operational Health */}
            <div className={`p-6 rounded-3xl border ${lowStockItems.length > 0 ? 'bg-red-50 border-red-100' : 'bg-white border-gray-100'}`}>
                <h3 className={`font-bold text-lg mb-4 flex items-center gap-2 ${lowStockItems.length > 0 ? 'text-red-800' : 'text-gray-800'}`}>
                    <Activity size={20} /> Action Items
                </h3>
                
                <div className="space-y-3">
                    {/* Stock Alerts */}
                    {lowStockItems.slice(0, 4).map(item => (
                         <div key={item.id} onClick={() => setView(AppView.INVENTORY)} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-200/50 shadow-sm cursor-pointer hover:border-red-200 transition-colors group">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-orange-50 text-orange-500 rounded-lg group-hover:bg-red-50 group-hover:text-red-500 transition-colors"><Package size={16} /></div>
                                <div><p className="text-sm font-bold text-gray-800">{item.name}</p><p className="text-xs text-orange-600 font-semibold group-hover:text-red-600">{Number(item.quantity).toFixed(1)} {item.unit} left</p></div>
                            </div>
                        </div>
                    ))}

                    {lowStockItems.length === 0 && (
                        <div className="text-center py-6 text-gray-400">
                            <div className="bg-green-50 text-green-600 w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-2"><TrendingUp size={24} /></div>
                            <p className="text-sm font-medium text-gray-600">Operations Optimal</p>
                            <p className="text-xs">No critical inventory issues.</p>
                        </div>
                    )}
                </div>
            </div>

        </div>
      </div>
    </PageLayout>
  );
};
