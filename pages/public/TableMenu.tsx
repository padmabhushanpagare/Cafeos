
import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../../services/api';
import { MenuItem, OrderItem } from '../../types';
import { ShoppingBag, X, ChevronRight, Plus, Minus, User, UtensilsCrossed, CheckCircle2, Loader2, Coffee } from 'lucide-react';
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
    const [guestName, setGuestName] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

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
            const response = await fetch('/api/orders/public', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    tenantId,
                    items: cart,
                    customerName: guestName || `Guest (T${tableId})`,
                    tableId,
                    orderType: 'dine-in',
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
                setIsOrderPlaced(true);
                setCart([]);
            }
        } catch (e: any) {
            alert("Order failed: " + e.message);
        } finally {
            setIsSubmitting(false);
        }
    };

    const categories = useMemo(() => Array.from(new Set(menu.map(i => i.category))), [menu]);
    const filteredItems = selectedCategory === 'all' ? menu : menu.filter(i => i.category === selectedCategory);
    const cartTotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    if (loading) {
        return <div className="h-\[100dvh\] flex items-center justify-center bg-gray-50"><Loader2 className="animate-spin text-gray-400" /></div>;
    }

    if (isOrderPlaced) {
        return (
            <div className="h-\[100dvh\] bg-green-50 flex flex-col items-center justify-center p-8 text-center animate-fade-in">
                <div className="w-24 h-24 bg-green-100 rounded-full flex items-center justify-center text-green-600 mb-6 shadow-inner">
                    <CheckCircle2 size={48} />
                </div>
                <h1 className="text-3xl font-black text-gray-900 mb-2">Order Placed!</h1>
                <p className="text-gray-600 mb-8">
                    {tableId === 'Takeaway' || tableId === 'Counter' ? 'Sit back and relax. We will call your order number when it is ready.' : `Sit back and relax. Your food is on its way to Table ${tableId}.`}
                </p>
                <div className="bg-white p-4 rounded-xl shadow-sm border border-green-100 w-full max-w-xs mb-8">
                    <p className="text-xs text-gray-400 uppercase tracking-wider font-bold">Order ID</p>
                    <p className="text-xl font-mono font-black text-gray-800">#{placedOrderId.slice(0, 4).toUpperCase()}</p>
                </div>
                <button onClick={() => { setIsOrderPlaced(false); setIsCheckoutOpen(false); }} className="px-6 py-3 bg-white border border-gray-200 text-gray-900 font-bold rounded-xl shadow-sm hover:bg-gray-50 transition-colors">
                    Order More Items
                </button>
            </div>
        );
    }

    return (
        <div className="h-\[100dvh\] bg-gray-50 flex flex-col font-sans overflow-hidden">
            {/* Header */}
            <div className="bg-white px-6 py-4 shadow-sm border-b border-gray-100 z-10 flex justify-between items-center shrink-0">
                <div>
                    <h1 className="font-bold text-gray-900 leading-none text-lg">{tenantName}</h1>
                    <p className="text-xs text-gray-500 mt-1 font-medium flex items-center gap-1">
                        <UtensilsCrossed size={10} /> {tableId === 'Takeaway' || tableId === 'Counter' ? tableId : `Table ${tableId}`}
                    </p>
                </div>
                <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                    <Coffee size={20} className="text-gray-400" />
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
