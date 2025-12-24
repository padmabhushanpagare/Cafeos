
import React, { useEffect, useState, useMemo, useRef } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { FileText, RotateCcw, LayoutGrid, ShoppingBag, Bike, RefreshCw, Filter, List, ChefHat, Coffee, Monitor, Volume2, VolumeX, AlertCircle, Clock, CheckCircle } from 'lucide-react';
import { playSound } from '../utils/sound.ts';
import { supabase } from '../services/supabase.ts';

type StationType = 'all' | 'kitchen' | 'bar';

export const Kitchen: React.FC = () => {
  const { orders, updateOrderStatus, recallOrder, remakeOrder, currentTenant, showToast } = useCafe();
  const [now, setNow] = useState(Date.now());
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [filterType, setFilterType] = useState<'all' | 'dine-in' | 'takeaway' | 'delivery'>('all');
  const [viewMode, setViewMode] = useState<'tickets' | 'summary'>('tickets');
  const [muted, setMuted] = useState(false);
  const [newOrderAlert, setNewOrderAlert] = useState<string | null>(null);
  const [newlyAddedIds, setNewlyAddedIds] = useState<Set<string>>(new Set());
  
  const [station, setStation] = useState<StationType>(() => (localStorage.getItem('verve_kds_station') as StationType) || 'all');

  useEffect(() => {
    localStorage.setItem('verve_kds_station', station);
  }, [station]);
  
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 10000); 
    return () => clearInterval(interval);
  }, []);

  // --- REALTIME SUBSCRIPTION ---
  useEffect(() => {
      if (!currentTenant) return;

      const channel = supabase.channel('kds-orders')
          .on(
              'postgres_changes',
              {
                  event: '*', 
                  schema: 'public',
                  table: 'orders',
                  filter: `tenant_id=eq.${currentTenant.id}`
              },
              (payload) => {
                  if (payload.eventType === 'INSERT') {
                      const newOrder = payload.new;
                      
                      // 1. Audio Cue
                      if (!muted) {
                          playSound('ding');
                      }
                      
                      // 2. Visual Alert
                      const orderId = newOrder.id.slice(0, 4).toUpperCase();
                      setNewOrderAlert(`New Order #${orderId}`);
                      
                      // 3. New Badge Tracking
                      setNewlyAddedIds(prev => new Set(prev).add(newOrder.id));
                      
                      // Cleanup
                      setTimeout(() => setNewOrderAlert(null), 5000);
                      setTimeout(() => {
                          setNewlyAddedIds(prev => {
                              const next = new Set(prev);
                              next.delete(newOrder.id);
                              return next;
                          });
                      }, 60000); // Badge lasts 1 minute
                  }
              }
          )
          .subscribe();

      return () => {
          supabase.removeChannel(channel);
      };
  }, [currentTenant, muted]);

  const activeOrders = orders
    .filter(o => o.status !== 'completed' && o.status !== 'cancelled' && o.status !== 'refunded')
    .filter(o => filterType === 'all' || o.orderType === filterType)
    .sort((a, b) => a.timestamp - b.timestamp);
    
  const completedOrders = orders.filter(o => o.status === 'completed').sort((a, b) => b.timestamp - a.timestamp).slice(0, 10);

  const filterItemsByStation = (items: any[]) => {
      if (station === 'all') return items;
      const barCategories = ['coffee', 'tea', 'beverage', 'pastry'];
      if (station === 'bar') return items.filter(i => barCategories.includes(i.category));
      return items.filter(i => !barCategories.includes(i.category));
  };

  const categorySummary = useMemo(() => {
      const summary: Record<string, { qty: number, category: string }> = {};
      activeOrders.forEach(order => {
          const relevantItems = filterItemsByStation(order.items);
          relevantItems.forEach(item => {
              const key = item.name + (item.modifiers && item.modifiers.length > 0 ? ` (+${item.modifiers.map((m: any)=>m.name).join(', ')})` : '');
              if (!summary[key]) summary[key] = { qty: 0, category: item.category };
              summary[key].qty += item.quantity;
          });
      });
      const grouped: Record<string, { name: string, qty: number }[]> = {};
      Object.entries(summary).forEach(([name, data]) => {
          const cat = data.category || 'Other';
          if (!grouped[cat]) grouped[cat] = [];
          grouped[cat].push({ name, qty: data.qty });
      });
      return grouped;
  }, [activeOrders, station]);

  const getUrgencyStyles = (timestamp: number, status: string) => {
    // Only apply urgency styles to pending orders
    if (status !== 'pending') return 'border-gray-200 bg-white';

    const elapsed = (now - timestamp) / 60000;
    if (elapsed > 15) return 'border-red-500 border-2 bg-red-50/30'; // High urgency
    if (elapsed > 8) return 'border-yellow-400 border-2 bg-yellow-50/30'; // Medium urgency
    return 'border-gray-200 bg-white';
  };

  const getOrderTypeBadge = (order: any) => {
      if (order.orderType === 'dine-in') return <div className="flex items-center gap-1 bg-gray-900 text-white px-2 py-1 rounded text-xs font-bold uppercase"><LayoutGrid size={12} /> {order.tableId || 'Table'}</div>;
      if (order.orderType === 'takeaway') return <div className="flex items-center gap-1 bg-blue-100 text-blue-700 px-2 py-1 rounded text-xs font-bold uppercase"><ShoppingBag size={12} /> Takeaway</div>;
      if (order.orderType === 'delivery') return <div className="flex items-center gap-1 bg-orange-100 text-orange-700 px-2 py-1 rounded text-xs font-bold uppercase"><Bike size={12} /> Delivery</div>;
      return null;
  };

  return (
    <div className="p-6 h-screen overflow-y-auto bg-gray-100 flex flex-col relative">
      {newOrderAlert && (
          <div className="absolute top-6 left-1/2 -translate-x-1/2 z-50 bg-gray-900 text-white px-6 py-3 rounded-full shadow-2xl animate-bounce flex items-center gap-3 font-bold border-2 border-white pointer-events-none">
              <AlertCircle size={24} className="text-yellow-400" />
              {newOrderAlert}
          </div>
      )}

      <header className="mb-6 flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 bg-white p-4 rounded-xl shadow-sm border border-gray-200 flex-shrink-0">
        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
          <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight flex items-center gap-3">
              {station === 'kitchen' ? <ChefHat size={28} className="text-orange-600" /> : station === 'bar' ? <Coffee size={28} className="text-blue-600" /> : <Monitor size={28} />}
              {station === 'kitchen' ? 'Kitchen Display' : station === 'bar' ? 'Bar Display' : 'Master KDS'}
          </h2>
          <div className="flex bg-gray-100 p-1 rounded-lg">
              <button onClick={() => setStation('all')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${station === 'all' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>All</button>
              <button onClick={() => setStation('kitchen')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${station === 'kitchen' ? 'bg-white shadow text-orange-600' : 'text-gray-500'}`}>Kitchen</button>
              <button onClick={() => setStation('bar')} className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all ${station === 'bar' ? 'bg-white shadow text-blue-600' : 'text-gray-500'}`}>Bar</button>
          </div>
          <div className="flex bg-gray-100 p-1 rounded-lg">
            <button onClick={() => setActiveTab('active')} className={`px-4 py-1.5 rounded-md text-sm font-bold transition-all ${activeTab === 'active' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>Live ({activeOrders.length})</button>
            <button onClick={() => setActiveTab('completed')} className={`px-4 py-1.5 rounded-md text-sm font-bold transition-all ${activeTab === 'completed' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}>History</button>
          </div>
        </div>
        <div className="flex items-center gap-4 overflow-x-auto">
            {activeTab === 'active' && (
                <>
                    <button onClick={() => setMuted(!muted)} className={`p-2 rounded-full border transition-all ${muted ? 'bg-red-50 text-red-500 border-red-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`} title={muted ? "Sound Off" : "Sound On"}>
                        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                    </button>
                    <div className="flex bg-gray-100 p-1 rounded-lg">
                        <button onClick={() => setViewMode('summary')} className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${viewMode === 'summary' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}><List size={14}/> Summary</button>
                        <button onClick={() => setViewMode('tickets')} className={`px-3 py-1.5 rounded text-xs font-bold flex items-center gap-1 ${viewMode === 'tickets' ? 'bg-white shadow text-gray-900' : 'text-gray-500'}`}><LayoutGrid size={14}/> Tickets</button>
                    </div>
                    <div className="flex items-center gap-2 mr-4">
                        <Filter size={16} className="text-gray-400" />
                        <select value={filterType} onChange={e => setFilterType(e.target.value as any)} className="bg-gray-50 border border-gray-200 text-sm font-bold rounded-lg px-2 py-1 outline-none focus:ring-2 focus:ring-gray-200">
                            <option value="all">All Types</option>
                            <option value="dine-in">Dine-In Only</option>
                            <option value="delivery">Delivery Only</option>
                            <option value="takeaway">Takeaway Only</option>
                        </select>
                    </div>
                </>
            )}
        </div>
      </header>
      <div className="flex-1 overflow-y-auto">
        {activeTab === 'active' ? (
            viewMode === 'tickets' ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-5 pb-6">
                    {activeOrders.map((order) => {
                        const elapsedMinutes = Math.floor((now - order.timestamp) / 60000);
                        const relevantItems = filterItemsByStation(order.items);
                        const isNew = newlyAddedIds.has(order.id);
                        if (relevantItems.length === 0) return null;
                        
                        return (
                            <div key={order.id} className={`shadow-sm border rounded-t-lg flex flex-col h-full relative group transition-all duration-500 ${getUrgencyStyles(order.timestamp, order.status)}`} style={{ paddingBottom: '24px' }}>
                                {isNew && (
                                    <span className="absolute -top-3 -right-3 bg-red-600 text-white text-[10px] font-black px-3 py-1 rounded-full shadow-lg z-10 animate-pulse border-2 border-white uppercase tracking-wider">
                                        New Ticket
                                    </span>
                                )}
                                
                                <div className="absolute -bottom-3 left-0 w-full h-3 bg-inherit" style={{ background: 'inherit', maskImage: 'linear-gradient(45deg, transparent 50%, black 50%), linear-gradient(-45deg, transparent 50%, black 50%)', maskSize: '16px 16px', maskRepeat: 'repeat-x', WebkitMaskImage: 'linear-gradient(45deg, transparent 50%, black 50%), linear-gradient(-45deg, transparent 50%, black 50%)', WebkitMaskSize: '16px 16px', WebkitMaskRepeat: 'repeat-x' }}></div>
                                <div className="p-4 border-b border-black/5 flex justify-between items-start">
                                    <div>
                                        <div className="flex items-center gap-2 mb-1">
                                            <span className="text-2xl font-black text-gray-800 block">#{order.id.slice(0, 4).toUpperCase()}</span>
                                            {getOrderTypeBadge(order)}
                                        </div>
                                        <span className="text-xs font-bold text-gray-500 uppercase">{order.customerName}</span>
                                    </div>
                                    <div className="text-right">
                                        <div className={`text-xl font-mono font-bold flex items-center gap-1 justify-end ${elapsedMinutes > 15 ? 'text-red-600' : 'text-gray-700'}`}>
                                            <Clock size={16} /> {elapsedMinutes}m
                                        </div>
                                        <span className="block text-[10px] text-gray-400 uppercase font-bold">Elapsed</span>
                                    </div>
                                </div>
                                <div className="p-4 flex-1">
                                    <ul className="space-y-4">
                                        {relevantItems.map((item: any, i: number) => (
                                        <li key={i} className="flex items-start gap-3">
                                            <div className="w-8 h-8 bg-gray-900 text-white rounded-md flex items-center justify-center text-lg font-bold shrink-0 shadow-sm">{item.quantity}</div>
                                            <div className="flex-1">
                                                <span className="font-bold text-gray-900 text-lg leading-tight block">{item.name}</span>
                                                <div className="flex flex-wrap gap-1 mt-1.5">{item.modifiers?.map((mod: any, midx: number) => <span key={midx} className="text-[10px] uppercase font-bold bg-gray-200 text-gray-700 px-1.5 py-0.5 rounded">{mod.name}</span>)}</div>
                                                {item.notes && <div className="mt-2 bg-red-50 text-red-700 px-2 py-1.5 rounded border border-red-100 text-sm font-bold flex gap-2"><FileText size={16} /> {item.notes}</div>}
                                            </div>
                                        </li>
                                        ))}
                                    </ul>
                                </div>
                                <div className="p-3 bg-black/5 border-t border-black/5 mt-2 rounded-b-lg">
                                    {order.status === 'ready' ? (
                                        <button onClick={() => updateOrderStatus(order.id, 'completed')} className="w-full py-3 bg-green-600 text-white rounded-lg font-bold text-lg hover:bg-green-700 shadow-lg shadow-green-600/20 uppercase tracking-widest transition-all flex items-center justify-center gap-2"><CheckCircle size={20} /> Complete</button>
                                    ) : (
                                        <button onClick={() => updateOrderStatus(order.id, order.status === 'pending' ? 'preparing' : 'ready')} className={`w-full py-3 rounded-lg font-bold text-lg uppercase tracking-widest transition-all ${order.status === 'pending' ? 'bg-yellow-400 hover:bg-yellow-500 text-yellow-900' : 'bg-gray-900 hover:bg-black text-white'}`}>
                                            {order.status === 'pending' ? 'Start Prep' : 'Mark Ready'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                    {activeOrders.length === 0 && (
                        <div className="col-span-full flex flex-col items-center justify-center h-64 text-gray-400">
                            <FileText size={48} className="opacity-20 mb-2" />
                            <p className="font-bold">Kitchen Clear</p>
                        </div>
                    )}
                </div>
            ) : (
                <div className="max-w-4xl mx-auto space-y-6 pb-12">
                    {Object.keys(categorySummary).length > 0 ? (
                        Object.entries(categorySummary).map(([category, items]: [string, { name: string, qty: number }[]]) => (
                            <div key={category} className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
                                <div className="p-4 bg-gray-50 border-b border-gray-100 flex justify-between items-center">
                                    <h3 className="text-lg font-black text-gray-800 uppercase tracking-wide">{category}</h3>
                                    <span className="text-xs font-bold text-gray-500 bg-white px-2 py-1 rounded border border-gray-200">{items.reduce((s,i) => s + i.qty, 0)} Items</span>
                                </div>
                                <div className="divide-y divide-gray-100">
                                    {items.map((item, idx) => (
                                        <div key={idx} className="flex justify-between items-center p-5 hover:bg-gray-50/50 transition-colors">
                                            <div className="text-xl font-bold text-gray-900">{item.name}</div>
                                            <div className="w-14 h-14 bg-gray-900 text-white rounded-2xl flex items-center justify-center text-3xl font-black shadow-lg shadow-gray-200">
                                                {item.qty}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))
                    ) : (
                        <div className="flex flex-col items-center justify-center py-20 text-gray-400">
                            <ChefHat size={64} className="opacity-20 mb-4" />
                            <p className="text-xl font-bold">No Active Orders</p>
                            <p className="text-sm">Wait for incoming tickets.</p>
                        </div>
                    )}
                </div>
            )
        ) : (
            <div className="bg-white rounded-xl shadow border border-gray-200 overflow-hidden">
                <table className="w-full text-left">
                    <thead className="bg-gray-50 border-b border-gray-200">
                        <tr>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">ID</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">Type</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">Customer</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs">Time</th>
                            <th className="p-4 text-gray-500 font-bold uppercase text-xs text-right">Action</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                        {completedOrders.map(order => (
                            <tr key={order.id} className="hover:bg-gray-50">
                                <td className="p-4 font-mono font-bold">#{order.id.slice(0, 4).toUpperCase()}</td>
                                <td className="p-4">{getOrderTypeBadge(order)}</td>
                                <td className="p-4 font-medium">{order.customerName}</td>
                                <td className="p-4 text-gray-500">{new Date(order.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</td>
                                <td className="p-4 text-right flex justify-end gap-3">
                                  <button onClick={() => recallOrder(order.id)} className="text-sm text-blue-600 font-bold hover:underline flex items-center justify-end gap-1" title="Visual Recall"><RotateCcw size={14} /> Recall</button>
                                  <button onClick={() => remakeOrder(order.id)} className="text-sm text-orange-600 font-bold hover:underline flex items-center justify-end gap-1" title="Remake"><RefreshCw size={14} /> Remake</button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        )}
      </div>
    </div>
  );
};
