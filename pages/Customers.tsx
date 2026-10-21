
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useCafe } from '../context/CafeContext';
import { PageLayout } from '../components/PageLayout';
import { Phone, History, Plus, Search, User, X, Loader2, ArrowRight, Star, Crown, Award, Ticket, ShoppingCart, Calendar, TrendingUp, Mic, MicOff } from 'lucide-react';
import { Customer, Order, AppView } from '../types';
import { api } from '../services/api';

export const Customers: React.FC = () => {
  const { customers, addCustomer, currentTenant, setView, showToast } = useCafe();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '' });
  
  // Detail View State
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Voice Recognition Refs & State
  const searchRecognitionRef = useRef<any>(null);
  const nameRecognitionRef = useRef<any>(null);
  const [isListeningSearch, setIsListeningSearch] = useState(false);
  const [isListeningName, setIsListeningName] = useState(false);

  useEffect(() => {
      if (selectedCustomer && currentTenant) {
          setLoadingOrders(true);
          api.getCustomerOrders(currentTenant.id, selectedCustomer.id)
             .then(setCustomerOrders)
             .finally(() => setLoadingOrders(false));
      }
  }, [selectedCustomer, currentTenant]);

  const filteredCustomers = customers.filter(c => 
    c.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.phone.includes(searchTerm)
  );

  const topItems = useMemo(() => {
      const map = new Map<string, number>();
      customerOrders.forEach(o => o.items.forEach(i => map.set(i.name, (map.get(i.name) || 0) + i.quantity)));
      return Array.from(map.entries()).sort((a,b) => b[1] - a[1]).slice(0, 3);
  }, [customerOrders]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if(newCustomer.name && newCustomer.phone) {
        addCustomer({
            id: Date.now().toString(),
            name: newCustomer.name,
            phone: newCustomer.phone,
            totalVisits: 0,
            totalSpent: 0,
            lastVisit: Date.now(),
            tenantId: currentTenant?.id || 'buzz',
            loyaltyPoints: 0
        });
        setIsModalOpen(false);
        setNewCustomer({ name: '', phone: '' });
    }
  };

  const handleStartOrder = (customer: Customer) => {
      localStorage.setItem('verve_pos_customer', JSON.stringify({ id: customer.id, name: customer.name }));
      setView(AppView.POS);
  };

  const getTier = (points: number) => {
      if (points > 10000) return { name: 'Platinum', color: 'bg-slate-900 text-white border-slate-700', icon: Crown, gradient: 'from-slate-700 to-slate-900' };
      if (points > 5000) return { name: 'Gold', color: 'bg-yellow-100 text-yellow-800 border-yellow-200', icon: Award, gradient: 'from-yellow-400 to-orange-500' };
      return { name: 'Silver', color: 'bg-gray-100 text-gray-600 border-gray-200', icon: Star, gradient: 'from-gray-400 to-gray-500' };
  };

  // --- VOICE UTILS ---
  const startListening = (
      setListening: React.Dispatch<React.SetStateAction<boolean>>, 
      onResult: (text: string) => void,
      ref: React.MutableRefObject<any>
  ) => {
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
          showToast("Voice recognition is not supported in this browser.", "error");
          return;
      }
      
      // @ts-ignore
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      ref.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-IN';

      recognition.onstart = () => setListening(true);
      recognition.onend = () => setListening(false);
      recognition.onerror = () => setListening(false);
      recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          onResult(transcript);
      };
      recognition.start();
  };

  const stopListening = (
      setListening: React.Dispatch<React.SetStateAction<boolean>>,
      ref: React.MutableRefObject<any>
  ) => {
      if (ref.current) ref.current.stop();
      setListening(false);
  };

  const toggleSearchVoice = () => {
      if (isListeningSearch) stopListening(setIsListeningSearch, searchRecognitionRef);
      else startListening(setIsListeningSearch, setSearchTerm, searchRecognitionRef);
  };

  const toggleNameVoice = () => {
      if (isListeningName) stopListening(setIsListeningName, nameRecognitionRef);
      else startListening(setIsListeningName, (val) => setNewCustomer(prev => ({...prev, name: val})), nameRecognitionRef);
  };

  const actions = (
      <button onClick={() => setIsModalOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-black transition-all shadow-lg font-bold text-sm">
          <Plus size={18} /> Add Customer
      </button>
  );

  return (
    <PageLayout title="Customer Directory" subtitle="Manage loyalty and view purchase history" actions={actions}>
      
      {/* Search Bar */}
      <div className="mb-8">
        <div className="relative max-w-lg">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <Search className="text-gray-400" size={20} />
            </div>
            <input 
                type="text" 
                placeholder={isListeningSearch ? "Listening..." : "Search by name or mobile number..."}
                value={searchTerm} 
                onChange={e => setSearchTerm(e.target.value)} 
                className={`w-full pl-11 pr-12 py-4 bg-white border rounded-2xl focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none shadow-sm transition-all text-base font-medium ${isListeningSearch ? 'border-red-300 placeholder-red-400' : 'border-gray-200'}`}
            />
            <button 
                onClick={toggleSearchVoice}
                className={`absolute right-3 top-3 p-1.5 rounded-xl transition-all ${isListeningSearch ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30' : 'text-gray-400 hover:bg-gray-100 hover:text-gray-600'}`}
                title="Voice Search"
            >
                {isListeningSearch ? <MicOff size={20} /> : <Mic size={20} />}
            </button>
        </div>
      </div>

      {/* Customer Grid */}
      {filteredCustomers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-white rounded-3xl border border-dashed border-gray-200">
              <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                  <User size={32} className="text-gray-300" />
              </div>
              <h3 className="text-lg font-bold text-gray-900">No customers found</h3>
              <p className="text-gray-500 text-sm">Try searching for a different name or add a new customer.</p>
          </div>
      ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 pb-12">
            {filteredCustomers.map(customer => {
                const tier = getTier(customer.totalSpent);
                return (
                <div key={customer.id} onClick={() => setSelectedCustomer(customer)} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 hover:shadow-md hover:border-indigo-100 transition-all cursor-pointer group relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-50 group-hover:opacity-100 transition-opacity">
                        <ArrowRight size={20} className="text-gray-300 group-hover:text-indigo-500" />
                    </div>
                    
                    <div className="flex items-center gap-4 mb-6">
                        <div className={`w-16 h-16 rounded-2xl flex items-center justify-center text-2xl font-bold text-white shadow-lg bg-gradient-to-br ${tier.gradient}`}>
                            {customer.name.charAt(0)}
                        </div>
                        <div>
                            <h3 className="font-bold text-gray-900 text-lg leading-tight mb-1">{customer.name}</h3>
                            <div className="flex items-center gap-1.5 text-sm text-gray-500 font-medium">
                                <Phone size={14} /> {customer.phone}
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4 py-4 border-t border-gray-50">
                        <div>
                            <p className="text-xs text-gray-400 uppercase font-bold tracking-wider mb-1">Lifetime Spend</p>
                            <p className="text-lg font-black text-gray-900">₹{customer.totalSpent.toLocaleString()}</p>
                        </div>
                        <div>
                            <p className="text-xs text-gray-400 uppercase font-bold tracking-wider mb-1">Loyalty Points</p>
                            <p className="text-lg font-black text-indigo-600 flex items-center gap-1">
                                {customer.loyaltyPoints} <Ticket size={14} className="fill-indigo-600" />
                            </p>
                        </div>
                    </div>

                    <div className="mt-2 pt-4 border-t border-gray-50 flex justify-between items-center">
                        <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border ${tier.color}`}>
                            <tier.icon size={10} /> {tier.name} Tier
                        </div>
                        <div className="text-xs font-medium text-gray-400 flex items-center gap-1">
                            <History size={12} /> {new Date(customer.lastVisit).toLocaleDateString()}
                        </div>
                    </div>
                </div>
            )})}
          </div>
      )}

      {/* NEW CUSTOMER MODAL */}
      {isModalOpen && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[100] backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white p-8 rounded-3xl w-full max-w-md animate-in zoom-in-95 shadow-2xl relative">
                  <div className="flex justify-between items-center mb-6">
                      <h3 className="text-2xl font-bold text-gray-900">Add New Customer</h3>
                      <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full transition-colors"><X size={20} /></button>
                  </div>
                  <form onSubmit={handleAdd} className="space-y-5">
                      <div>
                          <label className="block text-sm font-bold text-gray-700 mb-1.5">Full Name</label>
                          <div className="relative">
                              <input 
                                required 
                                className={`w-full pl-3.5 pr-10 py-3.5 bg-gray-50 border rounded-xl focus:ring-2 focus:ring-gray-900 outline-none font-medium ${isListeningName ? 'border-red-300 placeholder-red-400' : 'border-gray-200'}`}
                                placeholder={isListeningName ? "Listening..." : "e.g. Rahul Sharma"}
                                value={newCustomer.name} 
                                onChange={e => setNewCustomer({...newCustomer, name: e.target.value})} 
                              />
                              <button 
                                type="button"
                                onClick={toggleNameVoice}
                                className={`absolute right-2 top-2 p-1.5 rounded-lg transition-all ${isListeningName ? 'bg-red-500 text-white animate-pulse' : 'text-gray-400 hover:bg-gray-200'}`}
                                title="Dictate Name"
                              >
                                  {isListeningName ? <MicOff size={16} /> : <Mic size={16} />}
                              </button>
                          </div>
                      </div>
                      <div>
                          <label className="block text-sm font-bold text-gray-700 mb-1.5">Phone Number</label>
                          <input 
                            required 
                            type="tel"
                            className="w-full p-3.5 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-gray-900 outline-none font-medium" 
                            placeholder="e.g. 9876543210"
                            value={newCustomer.phone} 
                            onChange={e => setNewCustomer({...newCustomer, phone: e.target.value})} 
                          />
                      </div>
                      <button type="submit" className="w-full py-4 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-colors shadow-lg mt-2">
                          Create Profile
                      </button>
                  </form>
              </div>
          </div>
      )}

      {/* CUSTOMER DETAIL SLIDEOVER */}
      {selectedCustomer && (
          <div className="fixed inset-0 z-[80] flex justify-end">
              <div className="absolute inset-0 bg-black/40 backdrop-blur-sm transition-opacity" onClick={() => setSelectedCustomer(null)}></div>
              <div className="relative w-full max-w-md bg-white h-full shadow-2xl animate-slide-left flex flex-col">
                  
                  {/* Digital Card Visual */}
                  <div className="p-8 bg-gray-900 text-white relative overflow-hidden shrink-0">
                      <div className="absolute top-[-50%] right-[-50%] w-full h-full bg-gradient-to-br from-indigo-600 to-purple-600 rounded-full blur-[80px] opacity-40"></div>
                      <div className="absolute bottom-[-20%] left-[-20%] w-full h-full bg-blue-600 rounded-full blur-[80px] opacity-20"></div>
                      
                      <div className="relative z-10">
                          <div className="flex justify-between items-start mb-8">
                              <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl font-bold bg-white/10 border border-white/20 backdrop-blur-md shadow-2xl">
                                  {selectedCustomer.name.charAt(0)}
                              </div>
                              <button onClick={() => setSelectedCustomer(null)} className="p-2 hover:bg-white/10 rounded-full transition-colors text-white/70 hover:text-white"><X size={24} /></button>
                          </div>
                          
                          <h2 className="text-3xl font-bold mb-1 tracking-tight">{selectedCustomer.name}</h2>
                          <p className="text-white/60 font-mono text-sm flex items-center gap-2 mb-6">
                              <Phone size={14} /> {selectedCustomer.phone}
                          </p>

                          <div className="flex items-end justify-between">
                              <div>
                                  <p className="text-xs font-bold text-indigo-300 uppercase tracking-widest mb-1">Balance</p>
                                  <p className="text-4xl font-black tracking-tight">{selectedCustomer.loyaltyPoints}</p>
                              </div>
                              <div className="text-right">
                                  <button 
                                    onClick={() => handleStartOrder(selectedCustomer)}
                                    className="px-4 py-2 bg-white text-gray-900 rounded-lg text-xs font-bold uppercase tracking-wide hover:bg-gray-100 transition-colors shadow-lg flex items-center gap-2"
                                  >
                                      <ShoppingCart size={14} /> New Order
                                  </button>
                              </div>
                          </div>
                      </div>
                  </div>
                  
                  {/* Key Stats */}
                  <div className="grid grid-cols-3 border-b border-gray-100 bg-gray-50/50">
                      <div className="p-4 text-center border-r border-gray-100">
                          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1">Visits</p>
                          <p className="text-xl font-black text-gray-900">{selectedCustomer.totalVisits}</p>
                      </div>
                      <div className="p-4 text-center border-r border-gray-100">
                          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1">Total</p>
                          <p className="text-xl font-black text-gray-900">₹{(selectedCustomer.totalSpent / 1000).toFixed(1)}k</p>
                      </div>
                      <div className="p-4 text-center">
                          <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mb-1">Avg</p>
                          <p className="text-xl font-black text-emerald-600">₹{selectedCustomer.totalVisits > 0 ? (selectedCustomer.totalSpent / selectedCustomer.totalVisits).toFixed(0) : 0}</p>
                      </div>
                  </div>

                  {/* Top Items */}
                  {topItems.length > 0 && (
                      <div className="px-6 py-5 border-b border-gray-100 bg-yellow-50/50">
                          <h4 className="text-xs font-bold text-yellow-800 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                              <Star size={12} className="fill-yellow-600 text-yellow-600"/> Favorites
                          </h4>
                          <div className="flex gap-2 flex-wrap">
                              {topItems.map(([name, count]) => (
                                  <span key={name} className="px-3 py-1.5 bg-white border border-yellow-200 rounded-lg text-xs font-bold text-gray-700 shadow-sm flex items-center gap-1.5">
                                      {name} <span className="bg-yellow-100 text-yellow-800 px-1.5 rounded-md text-[10px]">{count}</span>
                                  </span>
                              ))}
                          </div>
                      </div>
                  )}

                  {/* Order History */}
                  <div className="flex-1 overflow-y-auto bg-gray-50/30">
                      <div className="p-6 sticky top-0 bg-white/95 backdrop-blur-sm border-b border-gray-100 z-10">
                          <h3 className="font-bold text-gray-900 flex items-center gap-2"><History size={18} /> Recent Activity</h3>
                      </div>
                      
                      <div className="p-6 space-y-4">
                          {loadingOrders ? (
                              <div className="flex flex-col items-center justify-center py-10">
                                  <Loader2 className="animate-spin text-indigo-600 mb-2" size={32} />
                                  <p className="text-xs font-bold text-gray-400">Loading history...</p>
                              </div>
                          ) : customerOrders.length === 0 ? (
                              <div className="text-center py-10">
                                  <div className="w-12 h-12 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3 text-gray-400"><Calendar size={20} /></div>
                                  <p className="text-sm text-gray-500 font-medium">No orders yet.</p>
                              </div>
                          ) : (
                              customerOrders.map(order => (
                                  <div key={order.id} className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm hover:border-gray-200 transition-colors">
                                      <div className="flex justify-between items-start mb-3 pb-3 border-b border-dashed border-gray-100">
                                          <div>
                                              <div className="flex items-center gap-2">
                                                  <span className="font-bold text-gray-900 text-sm">Order #{order.id.slice(0,4).toUpperCase()}</span>
                                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${order.status === 'completed' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>{order.status}</span>
                                              </div>
                                              <div className="text-xs text-gray-500 mt-0.5">{new Date(order.timestamp).toLocaleDateString()} • {new Date(order.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</div>
                                          </div>
                                          <div className="text-right">
                                              <div className="font-bold text-gray-900">₹{order.total}</div>
                                              {order.pointsEarned && order.pointsEarned > 0 && (
                                                  <div className="text-[10px] font-bold text-purple-600 flex items-center justify-end gap-0.5">+{order.pointsEarned} <Ticket size={10} /></div>
                                              )}
                                          </div>
                                      </div>
                                      <div className="space-y-1.5">
                                          {order.items.map((item, i) => (
                                              <div key={i} className="flex justify-between text-xs text-gray-600">
                                                  <span className="font-medium"><span className="text-gray-900 font-bold">{item.quantity}x</span> {item.name}</span>
                                              </div>
                                          ))}
                                      </div>
                                  </div>
                              ))
                          )}
                      </div>
                  </div>
              </div>
          </div>
      )}
    </PageLayout>
  );
};
