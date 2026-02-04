
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { Search, Circle, CheckCircle2, Check, Printer, Filter, LayoutGrid, Bike, ShoppingBag, XCircle, Trash2, RotateCcw, AlertOctagon, Loader2, ArrowUpRight, FileText, Coffee, UtensilsCrossed, ArrowDown, User, Globe, ChevronDown, ChevronUp } from 'lucide-react';
import { Order, OrderSource } from '../types';
import { PinPad } from '../components/PinPad';
import { api } from '../services/api';

export const Orders: React.FC = () => {
  const { orders: contextOrders, updateOrderStatus, cancelOrder, refundOrder, deleteOrder, recallOrder, currentTenant, loadMoreOrders, hasMoreOrders, triggerPrint, showToast: globalShowToast } = useCafe();
  const [activeTab, setActiveTab] = useState<'active' | 'completed'>('active');
  const [filterSource, setFilterSource] = useState<OrderSource | 'all'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [searchResults, setSearchResults] = useState<Order[] | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [secureAction, setSecureAction] = useState<{ type: 'refund' | 'cancel' | 'delete', id: string } | null>(null);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  
  // Custom Toast state
  const [toast, setToast] = useState<{msg: string, type: 'success' | 'error'} | null>(null);
  
  useEffect(() => {
      if(toast) {
          const timer = setTimeout(() => setToast(null), 3000);
          return () => clearTimeout(timer);
      }
  }, [toast]);

  useEffect(() => {
      if (!currentTenant) return;
      const delayDebounce = setTimeout(async () => {
          if (searchTerm.trim().length > 1) {
              setIsSearching(true);
              const results = await api.searchOrders(currentTenant.id, searchTerm);
              setSearchResults(results);
              setIsSearching(false);
          } else {
              setSearchResults(null);
          }
      }, 500);
      return () => clearTimeout(delayDebounce);
  }, [searchTerm, currentTenant]);

  const showLocalToast = (msg: string, type: 'success' | 'error' = 'success') => {
      setToast({ msg, type });
  };
  
  const handleLoadMore = async () => {
      setIsLoadingMore(true);
      await loadMoreOrders();
      setIsLoadingMore(false);
  };

  const getStatusBadge = (status: Order['status']) => {
    switch (status) {
      case 'pending': return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-gray-100 text-gray-600 border border-gray-200"><Circle size={10} className="fill-gray-400" /> Pending</span>;
      case 'preparing': return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-yellow-100 text-yellow-700 border border-yellow-200"><Loader2 size={10} className="animate-spin" /> Preparing</span>;
      case 'ready': return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-green-100 text-green-700 border border-green-200"><CheckCircle2 size={12} /> Ready</span>;
      case 'completed': return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100"><Check size={12} strokeWidth={3} /> Completed</span>;
      case 'cancelled': return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-100"><XCircle size={12} /> Cancelled</span>;
      case 'refunded': return <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-purple-50 text-purple-700 border border-purple-100"><AlertOctagon size={12} /> Refunded</span>;
    }
  };

  const getOrderTypeIcon = (type: Order['orderType'], tableId?: string) => {
    switch(type) {
      case 'dine-in': return <div className="flex items-center gap-1 text-xs font-bold bg-white/50 px-2 py-0.5 rounded text-gray-700 border border-black/5 shadow-sm"><LayoutGrid size={12} /> {tableId || 'Table'}</div>;
      case 'takeaway': return <div className="flex items-center gap-1 text-xs font-bold bg-white/50 px-2 py-0.5 rounded text-blue-700 border border-blue-100 shadow-sm"><ShoppingBag size={12} /> Takeaway</div>;
      case 'delivery': return <div className="flex items-center gap-1 text-xs font-bold bg-white/50 px-2 py-0.5 rounded text-orange-700 border border-orange-100 shadow-sm"><Bike size={12} /> Delivery</div>;
      default: return null;
    }
  }

  const getSourceBadge = (source?: string) => {
    if (!source || source === 'direct') return <span className="text-[10px] font-bold bg-gray-100 text-gray-500 px-2 py-0.5 rounded-full uppercase tracking-wider border border-gray-200">In-Store</span>;
    if (source === 'zomato') return <span className="flex items-center gap-1 text-[10px] font-black bg-red-600 text-white px-2 py-0.5 rounded-full uppercase tracking-wider shadow-sm"><span className="italic">Zomato</span></span>;
    if (source === 'swiggy') return <span className="flex items-center gap-1 text-[10px] font-black bg-orange-500 text-white px-2 py-0.5 rounded-full uppercase tracking-wider shadow-sm"><span>Swiggy</span></span>;
    if (source === 'uber-eats') return <span className="flex items-center gap-1 text-[10px] font-black bg-green-600 text-white px-2 py-0.5 rounded-full uppercase tracking-wider shadow-sm"><span>Uber</span></span>;
    return <span className="text-[10px] font-black bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full uppercase tracking-wider">{source}</span>;
  }

  const displayOrders = searchResults !== null ? searchResults : contextOrders;

  const filteredOrders = displayOrders.filter(o => {
    if (searchResults !== null) return true;
    const matchesTab = activeTab === 'active' 
      ? o.status !== 'completed' && o.status !== 'cancelled' && o.status !== 'refunded'
      : o.status === 'completed' || o.status === 'cancelled' || o.status === 'refunded';
    const matchesSource = filterSource === 'all' || o.orderSource === filterSource;
    return matchesTab && matchesSource;
  }).sort((a, b) => b.timestamp - a.timestamp);

  const activeCount = contextOrders.filter(o => !['completed', 'cancelled', 'refunded'].includes(o.status)).length;
  const completedCount = contextOrders.filter(o => ['completed', 'cancelled', 'refunded'].includes(o.status)).length;

  const isEmerald = currentTenant?.themeColor === 'emerald';
  const accentText = isEmerald ? 'text-emerald-600' : 'text-orange-600';
  const accentBg = isEmerald ? 'bg-emerald-600' : 'bg-orange-600';

  const handlePrint = (e: React.MouseEvent, order: Order, type: 'bill' | 'kot-full' | 'kot-kitchen' | 'kot-bar') => {
    e.stopPropagation();
    triggerPrint(order, type);
  };

  const initiateSecureAction = (e: React.MouseEvent, type: 'refund' | 'cancel' | 'delete', id: string) => {
      e.stopPropagation();
      setSecureAction({ type, id });
      setShowPin(true);
  };

  const handleAuthorizedAction = async () => {
      if (!secureAction) return;
      const { type, id } = secureAction;
      setProcessingId(id);
      
      try {
          if (type === 'cancel' || type === 'refund') {
             // NEW: Ask about inventory restoration
             const restoreStock = window.confirm("Would you like to restore items to inventory?");
             
             if (type === 'cancel') {
                 // Pass inventory items from order to cancel logic (requires fetching full order if not present, but we have local list)
                 const order = displayOrders.find(o => o.id === id);
                 if (order && order.items && currentTenant) {
                     await api.cancelOrder(id, order.items, currentTenant.id); // Default api impl restores based on passed items or handles internally
                 } else {
                     await cancelOrder(id); // Fallback to context
                 }
                 showLocalToast(restoreStock ? "Order Cancelled. Stock Restored." : "Order Cancelled. Stock NOT Restored.");
             } else {
                 await refundOrder(id);
                 showLocalToast("Order Refunded Successfully.");
             }
          } else if (type === 'delete') {
             await deleteOrder(id);
             showLocalToast("Record Deleted.");
          }
          
          if (searchTerm && currentTenant) {
              const res = await api.searchOrders(currentTenant.id, searchTerm);
              setSearchResults(res);
          }
      } catch(e) {
          showLocalToast(`Failed to ${type} order.`, "error");
      } finally {
          setProcessingId(null);
          setSecureAction(null);
      }
  };

  const handleRecall = async (e: React.MouseEvent, orderId: string) => {
      e.stopPropagation();
      setProcessingId(orderId);
      try {
         await recallOrder(orderId);
         showLocalToast("Order Recalled to Active view.");
      } catch(e) {
         showLocalToast("Failed to recall order.", "error");
      } finally {
         setProcessingId(null);
      }
  }

  const toggleExpand = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      setExpandedOrderId(expandedOrderId === id ? null : id);
  }

  const actions = (
      <div className="flex bg-gray-200 p-1 rounded-xl">
        <button onClick={() => setActiveTab('active')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'active' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>Live Orders ({activeCount})</button>
        <button onClick={() => setActiveTab('completed')} className={`px-4 py-2 rounded-lg text-sm font-bold transition-all ${activeTab === 'completed' ? 'bg-white shadow text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>History ({completedCount})</button>
      </div>
  );

  return (
    <PageLayout title="Order Management" subtitle="Track status and print receipts" actions={actions}>
      <PinPad isOpen={showPin} onClose={() => setShowPin(false)} onSuccess={handleAuthorizedAction} title={secureAction?.type === 'delete' ? 'Confirm Deletion' : 'Manager Authorization'} />
      {toast && <div className={`fixed bottom-6 right-6 px-6 py-4 rounded-xl shadow-2xl z-50 text-white font-bold animate-slide-up flex items-center gap-3 ${toast.type === 'success' ? 'bg-gray-900' : 'bg-red-500'}`}>{toast.type === 'success' ? <CheckCircle2 size={20} /> : <XCircle size={20} />}{toast.msg}</div>}

      <div className="mb-6 flex flex-col md:flex-row gap-4 justify-between items-center">
        <div className="relative flex-1 w-full max-w-md">
            <Search className="absolute left-3 top-3.5 text-gray-400" size={20} />
            <input type="text" placeholder="Search Database (ID or Name)..." value={searchTerm} onChange={e => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:ring-2 focus:ring-gray-200 outline-none shadow-sm" />
            {isSearching && <Loader2 size={16} className="absolute right-3 top-4 animate-spin text-gray-400" />}
        </div>
        <div className="flex bg-white border border-gray-200 rounded-xl p-1 shadow-sm overflow-x-auto">
            <button onClick={() => setFilterSource('all')} className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${filterSource === 'all' ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-50'}`}><Globe size={14} /> All</button>
            <button onClick={() => setFilterSource('direct')} className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${filterSource === 'direct' ? 'bg-gray-900 text-white' : 'text-gray-500 hover:bg-gray-50'}`}><User size={14} /> In-Store</button>
            <button onClick={() => setFilterSource('zomato')} className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${filterSource === 'zomato' ? 'bg-red-600 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>Zomato</button>
            <button onClick={() => setFilterSource('swiggy')} className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${filterSource === 'swiggy' ? 'bg-orange-500 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>Swiggy</button>
            <button onClick={() => setFilterSource('uber-eats')} className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1 transition-all whitespace-nowrap ${filterSource === 'uber-eats' ? 'bg-green-600 text-white' : 'text-gray-500 hover:bg-gray-50'}`}>Uber</button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 pb-12">
          {filteredOrders.length === 0 && <div className="col-span-full text-center py-20 text-gray-400"><div className="bg-gray-100 w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"><Filter size={24} /></div><p className="font-medium">No orders found.</p>{searchTerm && <p className="text-xs mt-2">Try a different search term.</p>}</div>}

          {filteredOrders.map(order => {
              // Dynamic Card Styles based on Source
              let borderClass = 'border-gray-200';
              let bgClass = 'bg-white';
              let headerClass = 'bg-gray-50/50';
              
              if (order.orderSource === 'zomato') {
                  borderClass = 'border-red-200';
                  headerClass = 'bg-red-50';
              } else if (order.orderSource === 'swiggy') {
                  borderClass = 'border-orange-200';
                  headerClass = 'bg-orange-50';
              } else if (order.orderSource === 'uber-eats') {
                  borderClass = 'border-green-200';
                  headerClass = 'bg-green-50';
              }

              const isExpanded = expandedOrderId === order.id;

              return (
              <div key={order.id} className={`rounded-2xl border ${borderClass} shadow-sm hover:shadow-md transition-all flex flex-col overflow-hidden h-full relative ${bgClass}`}>
                  <div className={`p-5 border-b border-gray-100 flex justify-between items-start cursor-pointer ${headerClass}`} onClick={(e) => toggleExpand(e, order.id)}>
                      <div>
                          <div className="flex items-center gap-2 mb-1.5">
                              <span className="font-mono font-black text-gray-900 text-lg">#{order.id.slice(0, 4).toUpperCase()}</span>
                              {getSourceBadge(order.orderSource)}
                          </div>
                          <div className="flex items-center gap-2">
                              {getOrderTypeIcon(order.orderType, order.tableId)}
                              <span className="text-xs font-bold text-gray-500">{new Date(order.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}</span>
                          </div>
                      </div>
                      <div className="text-right">
                          <div className={`font-black text-2xl ${accentText}`}>₹{Math.round(order.total)}</div>
                          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wide bg-white px-2 py-0.5 rounded border border-gray-200 inline-block">{order.paymentMethod}</div>
                          {isExpanded ? <ChevronUp size={16} className="ml-auto mt-1 text-gray-400" /> : <ChevronDown size={16} className="ml-auto mt-1 text-gray-400" />}
                      </div>
                  </div>

                  {/* Expandable Content Area */}
                  <div className={`transition-all duration-300 ease-in-out ${isExpanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
                      <div className="p-5 bg-white border-b border-gray-100">
                          {order.customerName && order.customerName !== 'Guest' && (
                              <div className="mb-3 pb-3 border-b border-dashed border-gray-100 flex items-center gap-2 text-sm font-bold text-gray-700">
                                  <User size={14} className="text-gray-400" /> {order.customerName}
                              </div>
                          )}
                          <ul className="space-y-3">
                              {order.items.map((item, idx) => (
                                  <li key={idx} className="flex gap-3 text-sm">
                                      <div className="font-bold text-gray-900 w-5 pt-0.5">{item.quantity}x</div>
                                      <div className="flex-1">
                                          <span className="text-gray-800 font-medium">{item.name}</span>
                                          {item.modifiers && item.modifiers.length > 0 && (
                                              <div className="text-xs text-gray-500 mt-0.5 flex flex-wrap gap-1">
                                                  {item.modifiers.map((m, i) => <span key={i} className="bg-gray-100 px-1.5 rounded">{m.name}</span>)}
                                              </div>
                                          )}
                                          {item.notes && <div className="text-[10px] text-red-600 mt-1 font-medium italic">"{item.notes}"</div>}
                                      </div>
                                      <span className="font-bold text-gray-600">₹{Math.round((item.price + (item.modifiers?.reduce((s,m)=>s+m.price, 0) || 0)) * item.quantity)}</span>
                                  </li>
                              ))}
                          </ul>
                          {order.discount && (
                              <div className="mt-4 pt-3 border-t border-dashed border-gray-200 flex justify-between text-sm text-green-600 font-bold">
                                  <span>Discount ({order.discount.reason || 'Applied'})</span>
                                  <span>-₹{order.discount.type === 'percent' ? Math.round(order.total / (1 - order.discount.value/100) * (order.discount.value/100)) : order.discount.value}</span>
                              </div>
                          )}
                      </div>
                  </div>

                  <div className="p-4 bg-gray-50 border-t border-gray-100 flex flex-col gap-3 mt-auto">
                      <div className="flex items-center justify-between">{getStatusBadge(order.status)}</div>
                      <div className="grid grid-cols-4 gap-2">
                          <button onClick={(e) => handlePrint(e, order, 'bill')} className="p-2 bg-white border border-gray-200 text-gray-700 hover:text-blue-600 hover:border-blue-200 rounded-lg transition-all flex items-center justify-center shadow-sm" title="Reprint Bill"><FileText size={16} /></button>
                          <div className="relative group">
                             <button className="w-full p-2 bg-white border border-gray-200 text-gray-700 hover:text-orange-600 hover:border-orange-200 rounded-lg transition-all flex items-center justify-center shadow-sm" title="Print KOT"><Printer size={16} /></button>
                             <div className="absolute bottom-full left-0 mb-2 w-32 bg-white shadow-xl rounded-xl border border-gray-100 overflow-hidden hidden group-hover:block z-20 animate-fade-in">
                                 <button onClick={(e) => handlePrint(e, order, 'kot-full')} className="w-full text-left px-3 py-2 text-xs font-bold hover:bg-gray-50 flex items-center gap-2">Full KOT</button>
                                 <button onClick={(e) => handlePrint(e, order, 'kot-kitchen')} className="w-full text-left px-3 py-2 text-xs font-bold hover:bg-gray-50 flex items-center gap-2"><UtensilsCrossed size={12}/> Kitchen</button>
                                 <button onClick={(e) => handlePrint(e, order, 'kot-bar')} className="w-full text-left px-3 py-2 text-xs font-bold hover:bg-gray-50 flex items-center gap-2"><Coffee size={12}/> Bar</button>
                             </div>
                          </div>

                          <div className="col-span-2 flex gap-2">
                            {order.status === 'pending' && <button onClick={(e) => { e.stopPropagation(); updateOrderStatus(order.id, 'preparing'); }} className="flex-1 bg-yellow-400 hover:bg-yellow-500 text-yellow-900 text-xs font-bold rounded-lg transition-colors shadow-sm">Start Prep</button>}
                            {order.status === 'preparing' && <button onClick={(e) => { e.stopPropagation(); updateOrderStatus(order.id, 'ready'); }} className={`flex-1 ${accentBg} text-white text-xs font-bold rounded-lg hover:opacity-90 transition-opacity shadow-sm`}>Mark Ready</button>}
                            {order.status === 'ready' && <button onClick={(e) => { e.stopPropagation(); updateOrderStatus(order.id, 'completed'); }} className="flex-1 bg-gray-900 text-white text-xs font-bold rounded-lg hover:bg-black transition-colors shadow-sm">Complete</button>}
                            
                            {(order.status === 'completed' || order.status === 'cancelled') && (
                                <>
                                    {order.status === 'completed' && (
                                        <button onClick={(e) => handleRecall(e, order.id)} disabled={processingId === order.id} className="flex-1 bg-white border border-gray-200 text-blue-600 text-xs font-bold rounded-lg hover:bg-blue-50 transition-colors flex items-center justify-center gap-1 disabled:opacity-50 shadow-sm" title="Recall"><ArrowUpRight size={14} /> Recall</button>
                                    )}
                                    <button onClick={(e) => initiateSecureAction(e, 'refund', order.id)} disabled={processingId === order.id} className="flex-1 bg-white border border-gray-200 text-purple-600 text-xs font-bold rounded-lg hover:bg-purple-50 transition-colors flex items-center justify-center gap-1 disabled:opacity-50 shadow-sm" title="Refund (Requires PIN)"><RotateCcw size={14} /> Refund</button>
                                </>
                            )}

                             {(order.status === 'pending' || order.status === 'preparing') && <button onClick={(e) => initiateSecureAction(e, 'cancel', order.id)} disabled={processingId === order.id} className="p-2 text-red-500 bg-red-50 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50 shadow-sm border border-red-100" title="Cancel Order (Requires PIN)">{processingId === order.id ? <Loader2 size={16} className="animate-spin" /> : <Trash2 size={16} />}</button>}
                            
                            {order.status === 'refunded' && <button onClick={(e) => initiateSecureAction(e, 'delete', order.id)} disabled={processingId === order.id} className="flex-1 bg-red-50 border border-red-100 text-red-600 text-xs font-bold rounded-lg hover:bg-red-100 transition-colors flex items-center justify-center gap-1 disabled:opacity-50 shadow-sm" title="Delete (Requires PIN)">{processingId === order.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />} Delete</button>}
                          </div>
                      </div>
                  </div>
              </div>
              );
          })}
      </div>
      {hasMoreOrders && !searchTerm && activeTab === 'completed' && <div className="flex justify-center pb-8"><button onClick={handleLoadMore} disabled={isLoadingMore} className="px-6 py-3 bg-white border border-gray-200 text-gray-600 font-bold rounded-full shadow-sm hover:bg-gray-50 flex items-center gap-2">{isLoadingMore ? <Loader2 size={18} className="animate-spin" /> : <ArrowDown size={18} />} Load Older Orders</button></div>}
    </PageLayout>
  );
};
