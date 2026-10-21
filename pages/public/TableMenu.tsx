
import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../services/api';
import { MenuItem, OrderItem, Order } from '../../types';
import { ShoppingBag, X, ChevronRight, Plus, Minus, User, UtensilsCrossed, CheckCircle2, Loader2, Coffee, Clock, ChefHat, Bell, AlertCircle } from 'lucide-react';
import { supabase } from '../../services/supabase';

interface TableMenuProps {
    tenantId: string;
    tableId: string;
}

export const TableMenu: React.FC<TableMenuProps> = ({ tenantId, tableId }) => {
    const [menu, setMenu] = useState<MenuItem[]>([]);
    const [tenantName, setTenantName] = useState('Cafe Menu');
    const [loading, setLoading] = useState(true);
    const [cart, setCart] = useState<OrderItem[]>([]);
    const [selectedCategory, setSelectedCategory] = useState<string>('all');
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [isOrderPlaced, setIsOrderPlaced] = useState(false);
    const [placedOrderId, setPlacedOrderId] = useState<string>('');
    const [placedOrderStatus, setPlacedOrderStatus] = useState<Order['status']>('pending');
    const [placedOrderItems, setPlacedOrderItems] = useState<OrderItem[]>([]);
    const [placedOrderTotal, setPlacedOrderTotal] = useState<number>(0);
    const [guestName, setGuestName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [toastMessage, setToastMessage] = useState<{ text: string; type: 'error' | 'info' } | null>(null);

    const showLocalToast = (text: string, type: 'error' | 'info' = 'error') => {
        setToastMessage({ text, type });
        setTimeout(() => setToastMessage(null), 4000);
    };

    useEffect(() => {
        const init = async () => {
            setLoading(true);
            try {
                // Fetch Tenant Info
                const { data: tenant } = await supabase.from('tenants').select('name').eq('id', tenantId).single();
                if (tenant) setTenantName(tenant.name);

                // Fetch Menu
                const menuItems = await api.getMenu(tenantId);
                setMenu(menuItems.filter(i => i.inStock));
            } catch (e) {
                console.error("Failed to load public menu", e);
            } finally {
                setLoading(false);
            }
        };
        init();
    }, [tenantId]);

    // Real-time & Polling Order Status Tracker
    useEffect(() => {
        if (!placedOrderId) return;

        const fetchOrderStatus = async () => {
            try {
                const res = await fetch(`/api/orders/public?orderId=${encodeURIComponent(placedOrderId)}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.success && data.order) {
                        setPlacedOrderStatus(data.order.status);
                    }
                }
            } catch (err) {
                // Silent fallback if offline
            }
        };

        fetchOrderStatus();
        const pollInterval = setInterval(fetchOrderStatus, 4000);

        const channel = supabase
            .channel(`public-order-${placedOrderId}`)
            .on(
                'postgres_changes',
                { event: 'UPDATE', schema: 'public', table: 'orders', filter: `id=eq.${placedOrderId}` },
                (payload) => {
                    if (payload.new && payload.new.status) {
                        setPlacedOrderStatus(payload.new.status as Order['status']);
                    }
                }
            )
            .subscribe();

        return () => {
            clearInterval(pollInterval);
            supabase.removeChannel(channel);
        };
    }, [placedOrderId]);

    const addToCart = (item: MenuItem) => {
        setCart(prev => {
            const existing = prev.find(i => i.id === item.id);
            if (existing) {
                return prev.map(i => i.id === item.id ? { ...i, quantity: i.quantity + 1 } : i);
            }
            return [...prev, { ...item, quantity: 1 }];
        });
    };

    const removeFromCart = (itemId: string) => {
        setCart(prev => {
            const existing = prev.find(i => i.id === itemId);
            if (existing && existing.quantity > 1) {
                return prev.map(i => i.id === itemId ? { ...i, quantity: i.quantity - 1 } : i);
            }
            return prev.filter(i => i.id !== itemId);
        });
    };

    const handleCheckout = async () => {
        if (cart.length === 0) return;
        setIsSubmitting(true);
        try {
            const isTakeaway = tableId === 'Takeaway' || tableId === 'Counter';
            const response = await fetch('/api/orders/public', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    tenantId,
                    items: cart,
                    customerName: guestName || (isTakeaway ? 'Guest (Takeaway)' : `Guest (T${tableId})`),
                    tableId,
                    orderType: isTakeaway ? 'takeaway' : 'dine-in',
                    paymentMethod: 'cash'
                })
            });

            if (!response.ok) {
                const errData = await response.json();
                throw new Error(errData.error || 'Failed to place order');
            }

            const data = await response.json();
            
            if (data.success) {
                setPlacedOrderId(data.orderId);
                setPlacedOrderStatus('pending');
                setPlacedOrderItems([...cart]);
                setPlacedOrderTotal(data.total || cartTotal);
                setIsOrderPlaced(true);
                setCart([]);
            }
        } catch (e: any) {
            showLocalToast("Order failed: " + (e.message || "Please try again."), 'error');
        } finally {
            setIsSubmitting(false);
        }
    };

    const categories = useMemo(() => Array.from(new Set(menu.map(i => i.category))), [menu]);
    const filteredItems = selectedCategory === 'all' ? menu : menu.filter(i => i.category === selectedCategory);
    const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    if (loading) {
        return <div className="h-[100dvh] flex items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-gray-400" /></div>;
    }

    if (isOrderPlaced) {
        const steps = [
            { key: 'pending', label: 'Order Received', desc: 'Sent to kitchen queue', icon: Clock },
            { key: 'preparing', label: 'Preparing', desc: 'Baristas & chefs are crafting your order', icon: ChefHat },
            { key: 'ready', label: 'Ready!', desc: tableId === 'Takeaway' || tableId === 'Counter' ? 'Ready for pickup at the counter' : `Ready to be served at Table ${tableId}`, icon: Bell }
        ];

        const getStepIndex = (status: Order['status']) => {
            if (status === 'pending') return 0;
            if (status === 'preparing') return 1;
            if (status === 'ready' || status === 'completed') return 2;
            return -1;
        };

        const currentStepIdx = getStepIndex(placedOrderStatus);

        return (
            <div className="h-[100dvh] bg-gray-50 flex flex-col items-center justify-between p-6 overflow-y-auto animate-fade-in font-sans">
                <div className="w-full max-w-md my-auto py-4">
                    <div className="bg-white rounded-3xl p-6 shadow-sm border border-gray-200 text-center mb-6">
                        <div className={`w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4 shadow-inner transition-colors ${
                            placedOrderStatus === 'cancelled' ? 'bg-red-100 text-red-600' :
                            currentStepIdx === 2 ? 'bg-green-100 text-green-600' :
                            currentStepIdx === 1 ? 'bg-amber-100 text-amber-600' : 'bg-indigo-50 text-indigo-600'
                        }`}>
                            {placedOrderStatus === 'cancelled' ? <AlertCircle size={40} /> :
                             currentStepIdx === 2 ? <CheckCircle2 size={40} /> :
                             currentStepIdx === 1 ? <ChefHat size={40} className="animate-bounce" /> : <Clock size={40} />}
                        </div>

                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-gray-100 text-gray-600 mb-2">
                            <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" /> Live Order Tracker
                        </div>

                        <h1 className="text-2xl font-black text-gray-900 mb-1">
                            {placedOrderStatus === 'cancelled' ? 'Order Cancelled' :
                             placedOrderStatus === 'completed' ? 'Order Completed' :
                             currentStepIdx === 2 ? 'Your Order is Ready!' :
                             currentStepIdx === 1 ? 'Preparing Your Order' : 'Order Sent to Kitchen'}
                        </h1>
                        <p className="text-sm text-gray-500 mb-6">
                            {tableId === 'Takeaway' || tableId === 'Counter' ? 'Takeaway / Counter Pickup' : `Dine-In • Table ${tableId}`}
                        </p>

                        <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 flex justify-between items-center mb-6">
                            <div className="text-left">
                                <p className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">Order Number</p>
                                <p className="text-2xl font-mono font-black text-gray-900">#{placedOrderId.slice(0, 4).toUpperCase()}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-[10px] text-gray-400 uppercase tracking-wider font-bold">Total Amount</p>
                                <p className="text-xl font-black text-gray-900">₹{placedOrderTotal}</p>
                            </div>
                        </div>

                        {/* Live Status Stepper */}
                        {placedOrderStatus !== 'cancelled' && (
                            <div className="text-left space-y-4 mb-6">
                                {steps.map((step, idx) => {
                                    const Icon = step.icon;
                                    const isDone = currentStepIdx > idx || placedOrderStatus === 'completed';
                                    const isCurrent = currentStepIdx === idx && placedOrderStatus !== 'completed';
                                    return (
                                        <div key={step.key} className={`flex items-start gap-4 p-3 rounded-2xl border transition-all ${
                                            isCurrent ? 'bg-gray-900 text-white border-gray-900 shadow-md' :
                                            isDone ? 'bg-green-50/60 border-green-100 text-gray-800' : 'bg-white border-gray-100 text-gray-400'
                                        }`}>
                                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                                                isCurrent ? 'bg-white/15 text-white' :
                                                isDone ? 'bg-green-100 text-green-600' : 'bg-gray-100 text-gray-400'
                                            }`}>
                                                {isDone ? <CheckCircle2 size={20} /> : <Icon size={20} />}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between">
                                                    <p className={`font-bold text-sm ${isCurrent ? 'text-white' : isDone ? 'text-gray-900' : 'text-gray-400'}`}>{step.label}</p>
                                                    {isCurrent && <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-white/20 rounded-full">In Progress</span>}
                                                </div>
                                                <p className={`text-xs mt-0.5 ${isCurrent ? 'text-gray-300' : 'text-gray-500'}`}>{step.desc}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {placedOrderItems.length > 0 && (
                            <div className="border-t border-gray-100 pt-4 text-left">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">Order Summary</p>
                                <div className="space-y-1.5 max-h-32 overflow-y-auto pr-1">
                                    {placedOrderItems.map((item, idx) => (
                                        <div key={idx} className="flex justify-between text-xs text-gray-600">
                                            <span><strong className="text-gray-900">{item.quantity}x</strong> {item.name}</span>
                                            <span className="font-mono font-bold text-gray-900">₹{item.price * item.quantity}</span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>

                    <button onClick={() => { setIsOrderPlaced(false); setIsCheckoutOpen(false); }} className="w-full py-4 bg-gray-900 text-white font-bold rounded-2xl shadow-lg hover:bg-black transition-colors">
                        Order More Items
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="h-[100dvh] bg-gray-50 flex flex-col font-sans overflow-hidden">
            {toastMessage && (
                <div className="fixed top-4 left-4 right-4 z-[100] bg-red-600 text-white px-4 py-3 rounded-xl shadow-xl flex items-center justify-between gap-3 animate-slide-up text-sm font-bold">
                    <div className="flex items-center gap-2">
                        <AlertCircle size={18} className="shrink-0" />
                        <span>{toastMessage.text}</span>
                    </div>
                    <button onClick={() => setToastMessage(null)} className="p-1 hover:bg-white/20 rounded-lg"><X size={16} /></button>
                </div>
            )}

            {/* Header */}
            <div className="bg-white px-6 py-4 shadow-sm border-b border-gray-100 z-10 flex justify-between items-center shrink-0">
                <div>
                    <h1 className="font-bold text-gray-900 leading-none text-lg">{tenantName}</h1>
                    <p className="text-xs text-gray-500 mt-1 font-medium flex items-center gap-1">
                        <UtensilsCrossed size={10} /> {tableId === 'Takeaway' || tableId === 'Counter' ? tableId : `Table ${tableId}`}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    {placedOrderId && (
                        <button
                            onClick={() => setIsOrderPlaced(true)}
                            className="px-3 py-1.5 bg-indigo-50 text-indigo-700 border border-indigo-100 rounded-full text-xs font-bold flex items-center gap-1.5 hover:bg-indigo-100 transition-colors"
                        >
                            <span className="w-2 h-2 rounded-full bg-indigo-600 animate-ping" />
                            Order #{placedOrderId.slice(0, 4).toUpperCase()} ({placedOrderStatus})
                        </button>
                    )}
                    <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                        <Coffee size={20} className="text-gray-400" />
                    </div>
                </div>
            </div>

            {/* Categories */}
            <div className="bg-white pb-2 px-4 overflow-x-auto scrollbar-hide shrink-0 shadow-[0_4px_6px_-4px_rgba(0,0,0,0.05)]">
                <div className="flex gap-2 py-2">
                    <button onClick={() => setSelectedCategory('all')} className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all ${selectedCategory === 'all' ? 'bg-black text-white shadow-lg' : 'bg-gray-100 text-gray-600'}`}>All</button>
                    {categories.map(cat => (
                        <button key={cat} onClick={() => setSelectedCategory(cat)} className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap capitalize transition-all ${selectedCategory === cat ? 'bg-black text-white shadow-lg' : 'bg-gray-100 text-gray-600'}`}>{cat}</button>
                    ))}
                </div>
            </div>

            {/* Menu Grid */}
            <div className="flex-1 overflow-y-auto p-4 pb-24">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {filteredItems.map(item => (
                        <div key={item.id} className="bg-white p-3 rounded-2xl border border-gray-100 shadow-sm flex gap-3">
                            <div className="w-24 h-24 bg-gray-100 rounded-xl shrink-0 overflow-hidden relative flex items-center justify-center">
                                <UtensilsCrossed className="absolute text-gray-300 w-8 h-8" strokeWidth={1} />
                                {item.image && !item.image.includes('placehold.co') && (
                                    <img src={item.image} className="absolute inset-0 w-full h-full object-cover z-10" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} loading="lazy" />
                                )}
                            </div>
                            <div className="flex-1 flex flex-col">
                                <h3 className="font-bold text-gray-900 text-sm line-clamp-1">{item.name}</h3>
                                <p className="text-[10px] text-gray-500 line-clamp-2 mt-0.5 mb-auto">{item.description}</p>
                                <div className="flex justify-between items-end mt-2">
                                    <span className="font-black text-gray-900">₹{item.price}</span>
                                    {cart.find(c => c.id === item.id) ? (
                                        <div className="flex items-center gap-3 bg-black text-white px-2 py-1 rounded-lg shadow-md">
                                            <button onClick={() => removeFromCart(item.id)} className="p-0.5 hover:text-gray-300"><Minus size={14}/></button>
                                            <span className="text-xs font-bold w-3 text-center">{cart.find(c => c.id === item.id)?.quantity}</span>
                                            <button onClick={() => addToCart(item)} className="p-0.5 hover:text-gray-300"><Plus size={14}/></button>
                                        </div>
                                    ) : (
                                        <button onClick={() => addToCart(item)} className="bg-gray-100 hover:bg-gray-200 text-gray-900 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors">ADD</button>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Floating Cart */}
            {cart.length > 0 && !isCheckoutOpen && (
                <div className="fixed bottom-6 left-4 right-4 z-20">
                    <button onClick={() => setIsCheckoutOpen(true)} className="w-full bg-black text-white p-4 rounded-2xl shadow-2xl flex justify-between items-center animate-slide-up hover:scale-[1.02] transition-transform">
                        <div className="flex items-center gap-3">
                            <div className="bg-gray-800 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold">{cartCount}</div>
                            <span className="font-bold">View Cart</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="font-black text-lg">₹{cartTotal}</span>
                            <ChevronRight size={20} />
                        </div>
                    </button>
                </div>
            )}

            {/* Checkout Modal */}
            {isCheckoutOpen && (
                <div className="fixed inset-0 z-50 flex flex-col bg-white animate-slide-up">
                    <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                        <h2 className="font-black text-xl text-gray-900">Your Order</h2>
                        <button onClick={() => setIsCheckoutOpen(false)} className="p-2 bg-white rounded-full shadow-sm hover:bg-gray-100 transition-colors"><X size={20} /></button>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-6">
                        <div className="space-y-4 mb-8">
                            {cart.map(item => (
                                <div key={item.id} className="flex justify-between items-center border-b border-dashed border-gray-100 pb-3 last:border-0">
                                    <div className="flex items-center gap-3">
                                        <div className="font-bold text-gray-400 text-sm">{item.quantity}x</div>
                                        <div className="font-bold text-gray-900 text-sm">{item.name}</div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                        <span className="font-mono font-bold text-sm">₹{item.price * item.quantity}</span>
                                        <div className="flex bg-gray-100 rounded-lg p-0.5">
                                            <button onClick={() => removeFromCart(item.id)} className="p-1 text-gray-600 hover:text-black"><Minus size={12}/></button>
                                            <button onClick={() => addToCart(item)} className="p-1 text-gray-600 hover:text-black"><Plus size={12}/></button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="bg-gray-50 p-4 rounded-xl space-y-4">
                            <div>
                                <label className="block text-xs font-bold text-gray-500 uppercase mb-1.5 ml-1">Your Name (Optional)</label>
                                <div className="relative">
                                    <User className="absolute left-3 top-3 text-gray-400" size={16} />
                                    <input 
                                        className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-black"
                                        placeholder="Enter name"
                                        value={guestName}
                                        onChange={(e) => setGuestName(e.target.value)}
                                    />
                                </div>
                            </div>
                            
                            <div className="pt-4 border-t border-gray-200">
                                <div className="flex justify-between mb-1">
                                    <span className="text-gray-500 text-sm">Subtotal</span>
                                    <span className="font-bold">₹{cartTotal}</span>
                                </div>
                                <div className="flex justify-between text-lg font-black mt-2">
                                    <span>Total</span>
                                    <span>₹{cartTotal}</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 border-t border-gray-100 bg-gray-50">
                        <button 
                            onClick={handleCheckout} 
                            disabled={isSubmitting}
                            className="w-full py-4 bg-black text-white font-black text-lg rounded-2xl shadow-xl hover:scale-[1.02] active:scale-95 transition-all flex items-center justify-center gap-2"
                        >
                            {isSubmitting ? <Loader2 className="animate-spin" /> : <>Place Order <ChevronRight size={18} /></>}
                        </button>
                        <p className="text-[10px] text-center text-gray-400 mt-3 font-medium">
                            Proceed to counter for payment after placing order.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
};
