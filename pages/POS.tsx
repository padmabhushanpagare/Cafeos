
import React, { useRef, useEffect, useState } from 'react';
import { usePOS } from '../hooks/usePOS.ts';
import { Modifier, PaymentMethod, OrderSource, ModifierGroup, ModifierOption } from '../types.ts';
import { ShoppingCart, Plus, Minus, X, ChevronRight, Check, Printer, Search, Mic, MicOff, Edit3, AlertTriangle, Coffee, UtensilsCrossed, CreditCard, Banknote, Smartphone, Sparkles, User, ArrowRight, ArrowUp, LayoutGrid, Bike, ShoppingBag, Wand2, UserPlus, History, ChevronUp, Command, Loader2, Crown, CheckCircle2, Ticket, Percent, ToggleLeft, ToggleRight, Pizza, Sandwich, IceCream, Cigarette, Beer, Flame, Snowflake, Ban, MapPin, Globe, Heart, Lock, PenTool, Gift, Store } from 'lucide-react';
import { processNaturalLanguageOrder } from '../services/geminiService.ts';
import { playSound } from '../utils/sound.ts';
import { ShiftManager } from '../components/ShiftManager.tsx';
import { useCafe } from '../context/CafeContext.tsx';
import { VoiceInput } from '../components/common/VoiceInput.tsx';
import { PinPad } from '../components/PinPad.tsx';
import { CompletedOrdersLog } from '../components/CompletedOrdersLog.tsx';

const LEGACY_MODIFIERS: Record<string, Modifier[]> = {
    'coffee': [{ name: 'Oat Milk', price: 50, category: 'milk' }, { name: 'Less Sugar', price: 0, category: 'option' }],
    'food': [{ name: 'Extra Cheese', price: 30, category: 'option' }, { name: 'Spicy', price: 0, category: 'option' }]
};

const THEME_STYLES = {
    emerald: { text: 'text-emerald-600', bg: 'bg-emerald-600', shadow: 'shadow-emerald-500/30', gradient: 'from-emerald-600 to-emerald-500', border: 'border-emerald-200' },
    rose: { text: 'text-rose-600', bg: 'bg-rose-600', shadow: 'shadow-rose-500/30', gradient: 'from-rose-600 to-rose-500', border: 'border-rose-200' },
    orange: { text: 'text-orange-600', bg: 'bg-orange-600', shadow: 'shadow-orange-500/30', gradient: 'from-orange-600 to-orange-500', border: 'border-orange-200' },
    blue: { text: 'text-blue-600', bg: 'bg-blue-600', shadow: 'shadow-blue-500/30', gradient: 'from-blue-600 to-blue-500', border: 'border-blue-200' },
    indigo: { text: 'text-indigo-600', bg: 'bg-indigo-600', shadow: 'shadow-indigo-500/30', gradient: 'from-indigo-600 to-indigo-500', border: 'border-indigo-200' }
};

const CATEGORY_ICONS: Record<string, React.ReactNode> = {
    'coffee': <Coffee size={16} />,
    'tea': <Coffee size={16} className="rotate-180" />, 
    'food': <UtensilsCrossed size={16} />,
    'pizza': <Pizza size={16} />,
    'burger': <Sandwich size={16} />,
    'pastry': <IceCream size={16} />,
    'beverage': <Beer size={16} />,
    'tobacco': <Cigarette size={16} />,
    'meal-box': <Heart size={16} />,
    'chinese': <UtensilsCrossed size={16} />,
    'chaat': <Sparkles size={16} />
};

export const POS: React.FC = () => {
  const { activeShift, showToast, triggerPrint } = useCafe();
  const pos = usePOS();
  const {
    cart, menu, categories, currentTenant, hasSubOutlets, activeOutletId, activeOutlet, lastPlacedOrder, upsellRecommendations, loadingUpsell, currentTotal,
    selectedCategory, searchTerm, customizingItem, showSuccessModal, showPaymentModal, showTableModal, editingCartIndex, activeVoiceField, paymentMethod, customQuantity, itemNote, selectedModifiers, tenderedAmount, changeDue, selectedTable, discount,
    orderType, orderSource, selectedCustomer, guestName, isSubmitting, taxEnabled,
    setSelectedCategory, setSearchTerm, setActiveOutletId, setCustomizingItem, setShowSuccessModal, setShowPaymentModal, setShowTableModal, setEditingCartIndex, setPaymentMethod, setCustomizingQuantity, setItemNote, setSelectedModifiers, setActiveVoiceField, setTenderedAmount, setChangeDue, setSelectedTable, setDiscount, setOrderType, setOrderSource, setSelectedCustomer, setGuestName, setTaxEnabled,
    confirmAddToCart, finalizeCheckout, checkStockStatus, calculateItemTotal, getAvailableStock,
    removeFromCart, initiateCheckout, updateQuantity,
    customers, initiateAddToCart, addToCartDirect
  } = pos;

  const searchInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null); 
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isProcessingVoiceOrder, setIsProcessingVoiceOrder] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [availableTables, setAvailableTables] = useState<string[]>([]);
  const [showTableSelector, setShowTableSelector] = useState(false);
  
  // Custom Item & Discount State
  const [showCustomItemModal, setShowCustomItemModal] = useState(false);
  const [customItemName, setCustomItemName] = useState('');
  const [customItemPrice, setCustomItemPrice] = useState('');
  const [customItemCategory, setCustomItemCategory] = useState<'food'|'coffee'|'beverage'>('food');
  
  const [showDiscountModal, setShowDiscountModal] = useState(false);
  const [showPinForDiscount, setShowPinForDiscount] = useState(false);
  const [pendingDiscount, setPendingDiscount] = useState<{type: 'percent'|'fixed', value: number, reason: string} | null>(null);
  const [discountForm, setDiscountForm] = useState({ type: 'percent', value: '', reason: 'Promo' });

  useEffect(() => {
      if (currentTenant) {
          try {
              const savedLayout = localStorage.getItem(`verve_layout_${currentTenant.id}`);
              if (savedLayout) {
                  const nodes = JSON.parse(savedLayout);
                  const tableLabels = nodes.map((n: any) => n.label).sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }));
                  setAvailableTables(tableLabels);
              } else {
                  setAvailableTables(['T1', 'T2', 'T3', 'T4', 'T5']);
              }
          } catch (e) {
              setAvailableTables(['T1', 'T2', 'T3']);
          }
      }
      const preSelectedTable = localStorage.getItem('verve_pos_table');
      if (preSelectedTable) { setSelectedTable(preSelectedTable); setOrderType('dine-in'); localStorage.removeItem('verve_pos_table'); }
      const preSelectedCustomer = localStorage.getItem('verve_pos_customer');
      if (preSelectedCustomer) {
          try {
              const cust = JSON.parse(preSelectedCustomer);
              setSelectedCustomer(cust.id); setGuestName(cust.name); localStorage.removeItem('verve_pos_customer');
          } catch(e) { console.error("Failed to parse pre-selected customer"); }
      }
  }, [currentTenant]);

  const handleVoiceCommand = () => {
      if (isListening) { recognitionRef.current?.stop(); setIsListening(false); return; }
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { showToast("Voice recognition not supported.", 'error'); return; }
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognition.continuous = false; 
      recognition.interimResults = false;
      recognition.lang = 'en-IN';
      recognitionRef.current = recognition;
      recognition.onstart = () => { setIsListening(true); setSearchTerm(''); };
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);
      recognition.onresult = (event: any) => { const transcript = event.results[0][0].transcript; setSearchTerm(transcript); processMagicCommand(transcript); };
      try { recognition.start(); } catch (e) { setIsListening(false); }
  };

  const processMagicCommand = async (command: string) => {
      if(!command.trim()) return;
      setIsProcessingVoiceOrder(true);
      try {
          const orderedItems = await processNaturalLanguageOrder(command, menu);
          if (orderedItems.length > 0) {
              orderedItems.forEach(match => {
                  const menuItem = menu.find(m => m.id === match.id);
                  if (menuItem) { addToCartDirect(menuItem, match.quantity || 1, match.notes || ''); }
              });
              playSound('beep');
              setSearchTerm(''); 
              showToast(`Added ${orderedItems.length} items`);
          } else {
              showToast("Couldn't match any items.", 'error');
          }
      } catch (e) { showToast("AI processing failed.", 'error'); } finally { setIsProcessingVoiceOrder(false); }
  }

  const toggleModifier = (modOption: ModifierOption, groupName: string, selectionType: 'single' | 'multiple') => {
      setSelectedModifiers(prev => {
          const existingIdx = prev.findIndex(m => m.name === modOption.name && m.category === groupName);
          if (selectionType === 'single') {
              const others = prev.filter(m => m.category !== groupName);
              if (existingIdx > -1) return others;
              return [...others, { name: modOption.name, price: modOption.price, category: groupName as any, recipe: modOption.recipe }];
          } else {
              if (existingIdx > -1) return prev.filter((_, i) => i !== existingIdx);
              return [...prev, { name: modOption.name, price: modOption.price, category: groupName as any, recipe: modOption.recipe }];
          }
      });
  };

  const handleEditCartItem = (idx: number) => {
      const item = cart[idx];
      setCustomizingItem(item); setCustomizingQuantity(item.quantity); setItemNote(item.notes || '');
      setSelectedModifiers(item.modifiers || []); setEditingCartIndex(idx);
  };
  
  const handleApplyDiscount = (bypassPin = false) => {
      const val = parseFloat(discountForm.value);
      if (isNaN(val) || val <= 0) return;
      
      const disc = { type: discountForm.type as 'percent' | 'fixed', value: val, reason: discountForm.reason };
      
      // Security Check: >10% or >₹500 needs PIN
      const needsPin = (disc.type === 'percent' && val > 10) || (disc.type === 'fixed' && val > 500);
      
      if (needsPin && !bypassPin) {
          setPendingDiscount(disc);
          setShowPinForDiscount(true);
      } else {
          setDiscount(disc);
          setShowDiscountModal(false);
          setPendingDiscount(null);
          setDiscountForm({ type: 'percent', value: '', reason: 'Promo' });
      }
  };

  const handleLoyaltyRedeem = () => {
      const customer = customers.find(c => c.id === selectedCustomer);
      if (!customer) return;
      
      // 1 Point = 1 Rupee Logic
      const maxRedeemable = Math.min(customer.loyaltyPoints, currentTotal);
      
      if (maxRedeemable <= 0) {
          showToast("No redeemable points available.", "error");
          return;
      }
      
      // Use "fixed" discount type for loyalty
      setDiscount({ type: 'fixed', value: maxRedeemable, reason: 'Loyalty Redemption' });
      showToast(`Redeemed ${maxRedeemable} points!`);
  };

  const handleCheckoutClick = (e: React.MouseEvent) => {
      e.preventDefault(); 
      if (!activeShift) { setShowShiftModal(true); return; }
      if (isMobileCartOpen) setIsMobileCartOpen(false); 
      initiateCheckout();
  };

  const handleAddCustomItem = (e: React.FormEvent) => {
      e.preventDefault();
      if (!customItemName || !customItemPrice) return;
      const price = parseFloat(customItemPrice);
      if (isNaN(price)) return;
      
      const customItem: any = {
          id: crypto.randomUUID(), 
          name: customItemName,
          price: price,
          category: customItemCategory,
          inStock: true,
          quantity: 1,
          description: 'Open Item',
          isCustom: true // CRITICAL FLAG for DB Compatibility
      };
      
      addToCartDirect(customItem, 1, 'Custom Item');
      setCustomItemName('');
      setCustomItemPrice('');
      setCustomItemCategory('food');
      setShowCustomItemModal(false);
  };

  const handlePopupPrint = () => {
      if (!lastPlacedOrder || !lastPlacedOrder.id) {
          showToast("Error: No order available to print.", "error");
          return;
      }
      
      const url = `/?print=order&id=${lastPlacedOrder.id}`;
      const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
      if (isMobile) {
          window.open(url, '_blank');
      } else {
          window.open(url, 'Receipt', 'width=400,height=600,scrollbars=yes');
      }
  };

  // Determine Active Theme based on selected outlet configuration
  const themeColor = activeOutlet?.themeColor || currentTenant?.themeColor || 'orange';
  const theme = THEME_STYLES[themeColor as keyof typeof THEME_STYLES] || THEME_STYLES.orange;
  const brandName = activeOutlet?.name || currentTenant?.name || 'VERVE POS';

  const modifierGroups = customizingItem?.modifierGroups && customizingItem.modifierGroups.length > 0 
      ? customizingItem.modifierGroups 
      : (customizingItem ? (LEGACY_MODIFIERS[customizingItem.category as string] ? [{ id: 'legacy', name: 'Options', selectionType: 'multiple', options: LEGACY_MODIFIERS[customizingItem.category as string] }] : []) : []);

  const totalWithDiscount = discount ? (discount.type === 'percent' ? currentTotal * (1 - discount.value / 100) : Math.max(0, currentTotal - discount.value)) : currentTotal;
  const taxAmount = taxEnabled ? totalWithDiscount * 0.05 : 0;
  const finalTotal = Math.round(totalWithDiscount + taxAmount);
  const isPayDisabled = isSubmitting || (paymentMethod === 'cash' && changeDue < 0);
  const payButtonLabel = isSubmitting ? <Loader2 size={24} className="animate-spin" /> : (paymentMethod === 'cash' && changeDue < 0) ? `Enter Amount (Short ₹${Math.abs(changeDue)})` : <><span>Pay ₹{finalTotal}</span><ArrowRight size={20} /></>;

  const activeCustomerObj = customers.find(c => c.id === selectedCustomer);

  return (
    <div className="flex h-\[100dvh\] bg-gray-50/50 overflow-hidden relative font-sans">
      {/* SHIFT MANAGER */}
      {showShiftModal && <ShiftManager onClose={() => setShowShiftModal(false)} />}
      
      {/* PIN PAD */}
      <PinPad isOpen={showPinForDiscount} onClose={() => setShowPinForDiscount(false)} onSuccess={() => { handleApplyDiscount(true); setShowPinForDiscount(false); }} title="Manager Authorization" description="High Value Discount" />
      
      {/* CUSTOM ITEM MODAL */}
      {showCustomItemModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                  <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <h3 className="font-bold text-lg text-gray-900">Custom Amount</h3>
                      <button onClick={() => setShowCustomItemModal(false)} className="p-1 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                  </div>
                  <form onSubmit={handleAddCustomItem} className="p-6 space-y-4">
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Item Description</label>
                          <input autoFocus className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-gray-900 font-medium" placeholder="e.g. Misc Food" value={customItemName} onChange={e => setCustomItemName(e.target.value)} required />
                      </div>
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Price (₹)</label>
                          <input type="number" className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-gray-900 font-bold text-lg" placeholder="0" value={customItemPrice} onChange={e => setCustomItemPrice(e.target.value)} required />
                      </div>
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Station Category</label>
                          <select 
                            className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-gray-900"
                            value={customItemCategory}
                            onChange={e => setCustomItemCategory(e.target.value as any)}
                          >
                              <option value="food">Kitchen (Food)</option>
                              <option value="coffee">Bar (Coffee)</option>
                              <option value="beverage">Bar (Drinks)</option>
                          </select>
                      </div>
                      <button type="submit" className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black transition-colors">Add to Cart</button>
                  </form>
              </div>
          </div>
      )}

      {/* DISCOUNT MODAL */}
      {showDiscountModal && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                  <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2"><Percent size={20} /> Apply Discount</h3>
                      <button onClick={() => setShowDiscountModal(false)} className="p-1 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                  </div>
                  <div className="p-6 space-y-4">
                      <div className="flex bg-gray-100 p-1 rounded-lg">
                          <button onClick={() => setDiscountForm({...discountForm, type: 'percent'})} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${discountForm.type === 'percent' ? 'bg-white shadow text-indigo-600' : 'text-gray-500'}`}>Percentage (%)</button>
                          <button onClick={() => setDiscountForm({...discountForm, type: 'fixed'})} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${discountForm.type === 'fixed' ? 'bg-white shadow text-indigo-600' : 'text-gray-500'}`}>Fixed Amount (₹)</button>
                      </div>
                      
                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Value</label>
                          <input type="number" autoFocus className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 font-bold text-lg" placeholder="0" value={discountForm.value} onChange={e => setDiscountForm({...discountForm, value: e.target.value})} />
                      </div>

                      <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Reason</label>
                          <select className="w-full p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500" value={discountForm.reason} onChange={e => setDiscountForm({...discountForm, reason: e.target.value})}>
                              <option value="Promo">Promotion / Offer</option>
                              <option value="Staff">Staff Meal</option>
                              <option value="Spillage">Spillage / Waste</option>
                              <option value="Loyalty">Manual Loyalty</option>
                              <option value="Other">Other</option>
                          </select>
                      </div>

                      <button onClick={() => handleApplyDiscount()} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl hover:bg-indigo-700 transition-colors">Apply</button>
                  </div>
              </div>
          </div>
      )}

      {/* CART BACKDROP */}
      {isMobileCartOpen && (
          <div 
            className="fixed inset-0 bg-black/50 backdrop-blur-sm z-30 lg:hidden animate-fade-in"
            onClick={() => setIsMobileCartOpen(false)}
          />
      )}

      {/* RIGHT SIDEBAR (CART) */}
      <div className={`fixed inset-y-0 right-0 z-40 w-full sm:w-96 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out ${isMobileCartOpen ? 'translate-x-0' : 'translate-x-full lg:translate-x-0'} lg:border-l border-gray-100 flex flex-col`}>
            <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                <div>
                    <h2 className="text-xl font-black text-gray-900 flex items-center gap-2"><ShoppingCart className={theme.text} /> Checkout</h2>
                    <p className={`text-[10px] font-bold uppercase tracking-widest ${theme.text}`}>
                        {brandName}
                    </p>
                </div>
                <button onClick={() => setIsMobileCartOpen(false)} className="lg:hidden p-2 bg-gray-200 rounded-full"><X size={20} /></button>
            </div>
            
            {/* Customer Info */}
            {selectedCustomer && (
                <div className="px-6 py-3 bg-indigo-50 border-b border-indigo-100 flex justify-between items-center">
                    <div className="flex items-center gap-2"><div className="w-6 h-6 bg-indigo-200 rounded-full flex items-center justify-center text-xs font-bold text-indigo-800">{guestName.charAt(0)}</div><span className="font-bold text-sm text-indigo-900">{guestName}</span></div>
                    <button onClick={() => { setSelectedCustomer(''); setGuestName(''); }} className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700">CHANGE</button>
                </div>
            )}
            <div className="p-4 border-b border-gray-100 bg-white space-y-3 shadow-sm z-10 relative">
                {/* Order Type Selectors */}
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setOrderType('dine-in')} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'dine-in' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>Dine In</button>
                    <button onClick={() => { setOrderType('takeaway'); setSelectedTable(''); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'takeaway' ? 'bg-white shadow-sm text-blue-700' : 'text-gray-500'}`}>Takeaway</button>
                    <button onClick={() => { setOrderType('delivery'); setSelectedTable(''); setOrderSource('direct'); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'delivery' ? 'bg-white shadow-sm text-orange-700' : 'text-gray-500'}`}>Delivery</button>
                </div>
                
                {orderType === 'delivery' && (
                    <div className="grid grid-cols-4 gap-2 animate-fade-in">
                        <button onClick={() => setOrderSource('direct')} className={`py-2 px-1 rounded-lg border text-[10px] font-bold uppercase transition-all ${orderSource === 'direct' ? 'bg-gray-100 border-gray-300 text-gray-700' : 'border-gray-100 text-gray-400 hover:border-gray-200'}`}>Direct</button>
                        <button onClick={() => setOrderSource('zomato')} className={`py-2 px-1 rounded-lg border text-[10px] font-bold uppercase transition-all ${orderSource === 'zomato' ? 'bg-red-50 border-red-200 text-red-600' : 'border-gray-100 text-gray-400 hover:border-red-100 hover:text-red-400'}`}>Zomato</button>
                        <button onClick={() => setOrderSource('swiggy')} className={`py-2 px-1 rounded-lg border text-[10px] font-bold uppercase transition-all ${orderSource === 'swiggy' ? 'bg-orange-50 border-orange-200 text-orange-600' : 'border-gray-100 text-gray-400 hover:border-orange-100 hover:text-orange-400'}`}>Swiggy</button>
                        <button onClick={() => setOrderSource('uber-eats')} className={`py-2 px-1 rounded-lg border text-[10px] font-bold uppercase transition-all ${orderSource === 'uber-eats' ? 'bg-green-50 border-green-200 text-green-600' : 'border-gray-100 text-gray-400 hover:border-green-100 hover:text-green-400'}`}>Uber</button>
                    </div>
                )}

                {orderType === 'dine-in' && (
                    <div className="relative">
                        <button onClick={() => setShowTableSelector(!showTableSelector)} className="w-full py-2.5 px-3 bg-white border border-gray-200 rounded-lg text-sm font-bold flex justify-between items-center text-gray-700 hover:border-gray-300 transition-all">
                            <span className="flex items-center gap-2"><LayoutGrid size={16}/> {selectedTable ? `Table: ${selectedTable}` : 'Select Table'}</span>
                            <ChevronUp size={16} className={`transition-transform text-gray-400 ${showTableSelector ? '' : 'rotate-180'}`}/>
                        </button>
                        {showTableSelector && (
                            <div className="absolute top-full left-0 w-full mt-2 bg-white border border-gray-200 shadow-xl rounded-xl z-30 p-2 grid grid-cols-4 gap-2 animate-in fade-in zoom-in-95">
                                {availableTables.map(t => (<button key={t} onClick={() => {setSelectedTable(t); setShowTableSelector(false);}} className={`py-2 text-xs font-bold rounded-lg border transition-all ${selectedTable === t ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-600 border-gray-200'}`}>{t}</button>))}
                            </div>
                        )}
                    </div>
                )}
            </div>
            
            {/* Cart Items List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {cart.length === 0 && <div className="flex flex-col items-center justify-center h-full text-gray-400"><ShoppingBag size={48} className="mb-4 opacity-20" /><p className="font-bold">Your cart is empty</p></div>}
                {cart.map((item: any, idx: number) => (
                    <div key={idx} className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm group relative">
                        <div className="flex justify-between items-start mb-2">
                            <div><span className="font-bold text-gray-900 text-sm">{item.name}</span><div className="text-xs text-gray-500">{item.modifiers?.map((m: any) => m.name).join(', ')}</div>{item.notes && <div className="text-[10px] text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded inline-block mt-1 font-medium">"{item.notes}"</div>}</div>
                            <span className="font-bold text-gray-900">₹{calculateItemTotal(item)}</span>
                        </div>
                        <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center gap-3 bg-gray-50 rounded-lg p-1">
                                <button onClick={() => updateQuantity(idx, item.quantity - 1)} className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-red-500 transition-colors"><Minus size={12} /></button>
                                <span className="text-sm font-bold w-6 text-center">{item.quantity}</span>
                                <button onClick={() => updateQuantity(idx, item.quantity + 1)} className="w-6 h-6 flex items-center justify-center text-gray-500 hover:text-green-600 transition-colors"><Plus size={12} /></button>
                            </div>
                            <div className="flex gap-2">
                                <button onClick={() => handleEditCartItem(idx)} className="p-1.5 text-gray-400 hover:text-blue-600"><Edit3 size={14} /></button>
                                <button onClick={() => removeFromCart(idx)} className="p-1.5 text-gray-400 hover:text-red-500"><X size={14} /></button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            
            {/* Cart Footer */}
            <div className="p-6 bg-gray-50 border-t border-gray-200 space-y-4 mt-auto">
                <div className="flex justify-between items-center">
                    <span className="text-gray-500 font-bold">Subtotal</span>
                    <span className="text-lg font-bold">₹{currentTotal}</span>
                </div>
                {discount && (
                    <div className="flex justify-between items-center text-green-600">
                        <span className="font-bold text-sm flex items-center gap-1"><Ticket size={14} /> Discount ({discount.reason})</span>
                        <span className="font-bold">-₹{discount.type === 'percent' ? Math.round(currentTotal * discount.value / 100) : discount.value}</span>
                    </div>
                )}
                <div className="flex justify-between text-xl font-black text-gray-900 pt-2 border-t border-gray-200"><span>Total</span><span>₹{finalTotal}</span></div>
                
                <div className="grid grid-cols-2 gap-3">
                    <button onClick={() => setShowDiscountModal(true)} className="py-2.5 bg-white border border-gray-300 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-50 flex items-center justify-center gap-1">
                        <Percent size={14} /> {discount ? 'Edit Discount' : 'Add Discount'}
                    </button>
                    <button type="button" onClick={handleCheckoutClick} disabled={cart.length === 0 || isSubmitting} className={`py-2.5 rounded-xl font-black text-white shadow-md text-sm flex items-center justify-center gap-2 transition-all ${cart.length === 0 || isSubmitting ? 'bg-gray-300' : (activeShift ? theme.bg : 'bg-gray-900')}`}>
                        {isSubmitting ? <Loader2 className="animate-spin" size={16} /> : !activeShift ? <Lock size={14} /> : <>Checkout <ChevronRight size={14} /></>}
                    </button>
                </div>
            </div>
      </div>

      {/* Main Grid */}
      <div className="flex-1 mr-0 lg:mr-96 flex flex-col h-full overflow-hidden min-h-0">
          {/* Header */}
          <div className="pt-4 md:pt-6 pr-6 pl-16 md:px-6 pb-2 bg-gray-50/50 backdrop-blur-sm z-30 space-y-4">
              <div className="flex flex-col md:flex-row gap-4 items-center">
                  <div className="relative flex-1 group w-full">
                      <Search className={`absolute left-4 top-3.5 transition-colors ${isListening ? 'text-red-500' : 'text-gray-400'}`} size={20} />
                      <input 
                        ref={searchInputRef}
                        type="text" 
                        placeholder={isListening ? "Listening..." : "Search item..."} 
                        className={`w-full pl-12 pr-20 py-3.5 rounded-2xl border-2 outline-none font-medium transition-all shadow-sm ${isListening ? 'border-red-400 bg-red-50' : 'border-gray-100 bg-white focus:border-indigo-500'}`} 
                        value={searchTerm} 
                        onChange={(e) => setSearchTerm(e.target.value)} 
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                processMagicCommand(searchTerm);
                            }
                        }}
                      />
                      <div className="absolute right-3 top-2.5 flex items-center gap-2">
                          {searchTerm && (
                              <button onClick={() => { setSearchTerm(''); searchInputRef.current?.focus(); }} className="p-1.5 text-gray-400 hover:text-gray-600 rounded-full hover:bg-gray-100 transition-colors">
                                  <X size={18} />
                              </button>
                          )}
                          <button onClick={handleVoiceCommand} className={`p-1.5 rounded-xl transition-all ${isListening ? 'bg-red-500 text-white animate-pulse shadow-md shadow-red-500/20' : 'text-gray-400 hover:bg-gray-100'}`}>
                              {isProcessingVoiceOrder ? <Loader2 size={20} className="animate-spin" /> : (isListening ? <MicOff size={20} /> : <Mic size={20} />)}
                          </button>
                      </div>
                  </div>
                  <button onClick={() => setShowCustomItemModal(true)} className="hidden md:flex px-4 py-3 bg-white border border-gray-200 text-gray-700 font-bold rounded-2xl hover:bg-gray-50 transition-colors items-center gap-2 whitespace-nowrap shadow-sm"><PenTool size={18} /> Custom Item</button>
                  
                  {/* Generic Outlet Switcher */}
                  {hasSubOutlets && (
                      <div className="flex items-center p-1 bg-white border border-gray-200 rounded-xl shadow-sm shrink-0 overflow-hidden">
                          {/* Main / All Toggle */}
                          <button 
                            onClick={() => setActiveOutletId('main')} 
                            className={`
                                relative px-4 py-2 rounded-lg text-sm font-bold transition-all duration-300 ease-out whitespace-nowrap flex items-center gap-2
                                ${activeOutletId === 'main' 
                                    ? 'bg-gray-900 text-white shadow-md ring-1 ring-black/5 translate-y-0' 
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                                }
                            `}
                          >
                              <Store size={16} className={activeOutletId === 'main' ? 'text-indigo-300' : 'opacity-50'} /> 
                              <span>{currentTenant?.name || 'Main'}</span>
                          </button>

                          {/* Subtle Divider */}
                          <div className="w-px h-5 bg-gray-200 mx-2"></div>

                          {/* Sub Outlets */}
                          <div className="flex items-center gap-1">
                              {currentTenant?.subOutlets?.map(outlet => {
                                  const outletTheme = THEME_STYLES[outlet.themeColor as keyof typeof THEME_STYLES] || THEME_STYLES.orange;
                                  const isActive = activeOutletId === outlet.id;
                                  
                                  return (
                                      <button 
                                        key={outlet.id} 
                                        onClick={() => setActiveOutletId(outlet.id)} 
                                        className={`
                                            relative px-4 py-2 rounded-lg text-sm font-bold transition-all duration-300 ease-out whitespace-nowrap flex items-center gap-2
                                            ${isActive 
                                                ? `${outletTheme.bg} text-white shadow-md ring-1 ring-white/20` 
                                                : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                                            }
                                        `}
                                      >
                                          {isActive && <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                                          <span>{outlet.name}</span>
                                      </button>
                                  );
                              })}
                          </div>
                      </div>
                  )}
              </div>
              <div className="flex gap-3 overflow-x-auto py-2 -my-2 scrollbar-hide">
                  <button onClick={() => setShowCustomItemModal(true)} className="md:hidden whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold bg-white text-gray-600 border flex items-center gap-2">Custom</button>
                  <button onClick={() => setSelectedCategory('all')} className={`whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold transition-all border flex items-center gap-2 ${selectedCategory === 'all' ? `bg-gray-900 text-white shadow-md` : 'bg-white text-gray-600 hover:bg-gray-50'}`}>All Items</button>
                  {categories.map(cat => (<button key={cat} onClick={() => setSelectedCategory(cat)} className={`whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold transition-all border capitalize flex items-center gap-2 ${selectedCategory === cat ? `${theme.bg} text-white shadow-md` : 'bg-white text-gray-600 hover:bg-gray-50'}`}>{CATEGORY_ICONS[cat as string] || null} {cat}</button>))}
              </div>
          </div>
          
          <div className="flex-1 flex flex-col lg:flex-row overflow-hidden min-h-0">
              {/* Product Grid */}
              <div className="flex-1 overflow-y-auto p-6 pt-2 pb-32 md:pb-6">
                  <div key={activeOutletId} className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 animate-fade-in">
                      {menu.map(item => {
                          const { inStock, reason } = checkStockStatus(item, 1);
                          return (
                          <div key={item.id} onClick={() => inStock ? initiateAddToCart(item) : showToast(reason, 'error')} className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden group transition-all duration-300 ${inStock ? 'cursor-pointer hover:shadow-xl hover:scale-[1.02]' : 'cursor-not-allowed opacity-75 grayscale-[0.2]'}`}>
                              <div className="relative h-32 overflow-hidden bg-gray-100 flex items-center justify-center">
                                  <UtensilsCrossed className="absolute text-gray-300 w-12 h-12" strokeWidth={1} />
                                  {item.image && !item.image.includes('placehold.co') && (
                                      <img src={item.image} className="absolute inset-0 w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 z-10" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                  )}
                                  {!inStock && <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex items-center justify-center z-20"><span className="bg-red-500 text-white px-3 py-1 rounded-full text-xs font-bold shadow-lg uppercase">SOLD OUT</span></div>}
                              </div>
                              <div className="p-4"><div className="flex justify-between items-start mb-2"><h3 className="font-bold text-gray-900 leading-tight group-hover:text-indigo-600 transition-colors line-clamp-2 text-sm">{item.name}</h3><span className="font-black text-gray-900 whitespace-nowrap ml-2">₹{item.price}</span></div></div>
                          </div>
                      )})}
                  </div>
              </div>

              {/* Today's Log Sidebar (Desktop Only) */}
              <div className="hidden lg:block w-72 p-6 pt-2 border-l border-gray-200 bg-gray-50/50">
                  <CompletedOrdersLog />
              </div>
          </div>
      </div>

      {/* MOBILE FLOATING CART BAR (SAME AS BEFORE) */}
      {!isMobileCartOpen && cart.length > 0 && (
        <div className="lg:hidden fixed bottom-6 left-6 right-6 z-30">
            <button 
                onClick={() => setIsMobileCartOpen(true)}
                className="w-full bg-gray-900/90 backdrop-blur-md text-white p-4 rounded-2xl shadow-2xl flex justify-between items-center animate-slide-up border border-white/10"
            >
                <div className="flex flex-col items-start">
                    <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">{cart.reduce((acc, item: any) => acc + (item.quantity || 1), 0)} Items</span>
                    <span className="text-xl font-black">₹{finalTotal}</span>
                </div>
                <div className="flex items-center gap-2 font-bold text-sm bg-white/10 px-4 py-2 rounded-xl">
                    View Cart <ChevronRight size={16} />
                </div>
            </button>
        </div>
      )}

      {/* ITEM CUSTOMIZATION MODAL (SAME AS BEFORE) */}
      {customizingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90vh]">
                <div className="relative h-48 bg-gray-100 flex items-center justify-center">
                    <UtensilsCrossed className="absolute text-gray-300 w-16 h-16" strokeWidth={1} />
                    {customizingItem.image && !customizingItem.image.includes('placehold.co') && (
                        <img src={customizingItem.image} className="absolute inset-0 w-full h-full object-cover z-10" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                    )}
                    <button onClick={() => setCustomizingItem(null)} className="absolute top-4 right-4 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 backdrop-blur-md z-30"><X size={20} /></button>
                    <div className="absolute bottom-0 left-0 w-full p-4 bg-gradient-to-t from-black/80 to-transparent z-20">
                        <h3 className="text-2xl font-bold text-white">{customizingItem.name}</h3>
                        <p className="text-white/80 text-sm">{customizingItem.description}</p>
                    </div>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    {modifierGroups.map((group: any) => (
                        <div key={group.id} className="space-y-3">
                            <h4 className="font-bold text-gray-900 text-sm uppercase tracking-wider">{group.name} <span className="text-gray-400 font-normal text-xs">({group.selectionType})</span></h4>
                            <div className="grid grid-cols-2 gap-3">
                                {group.options.map((opt: any) => {
                                    const isSelected = selectedModifiers.some(m => m.name === opt.name && m.category === group.name);
                                    return (
                                        <button 
                                            key={opt.name} 
                                            onClick={() => toggleModifier(opt, group.name, group.selectionType)}
                                            className={`p-3 rounded-xl border text-left transition-all ${isSelected ? 'border-indigo-600 bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600' : 'border-gray-200 hover:border-gray-300'}`}
                                        >
                                            <div className="font-bold text-sm">{opt.name}</div>
                                            <div className="text-xs opacity-70">+{opt.price}</div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ))}

                    <div className="flex items-center justify-between bg-gray-50 p-4 rounded-2xl border border-gray-100">
                        <span className="font-bold text-gray-700">Quantity</span>
                        <div className="flex items-center gap-4 bg-white rounded-xl shadow-sm border border-gray-200 p-1">
                            <button onClick={() => setCustomizingQuantity(Math.max(1, customQuantity - 1))} className="w-10 h-10 flex items-center justify-center text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"><Minus size={20} /></button>
                            <span className="text-xl font-black text-gray-900 w-8 text-center">{customQuantity}</span>
                            <button onClick={() => setCustomizingQuantity(customQuantity + 1)} className="w-10 h-10 flex items-center justify-center text-gray-900 hover:bg-gray-100 rounded-lg transition-colors"><Plus size={20} /></button>
                        </div>
                    </div>

                    <div>
                        <label className="font-bold text-gray-900 text-sm mb-2 block">Special Instructions</label>
                        <VoiceInput 
                            as="textarea"
                            value={itemNote}
                            onChange={setItemNote}
                            placeholder="Allergies, extra spicy, etc..."
                        />
                    </div>

                    {loadingUpsell ? (
                        <div className="flex items-center justify-center gap-2 text-purple-600 text-xs font-bold py-2"><Sparkles size={14} className="animate-spin" /> Finding pairings...</div>
                    ) : upsellRecommendations.length > 0 && (
                        <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
                            <h4 className="text-xs font-bold text-purple-800 uppercase tracking-wider mb-2 flex items-center gap-1"><Sparkles size={12} /> AI Recommends</h4>
                            <div className="flex gap-2 overflow-x-auto scrollbar-hide">
                                {upsellRecommendations.map(recName => {
                                    const recItem = menu.find(m => m.name === recName);
                                    if (!recItem) return null;
                                    return (
                                        <button key={recName} onClick={() => addToCartDirect(recItem, 1)} className="flex items-center gap-2 bg-white px-3 py-2 rounded-lg border border-purple-200 shadow-sm text-xs font-bold text-purple-700 whitespace-nowrap hover:bg-purple-100 transition-colors">
                                            <Plus size={12} /> {recItem.name}
                                        </button>
                                    )
                                })}
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-6 border-t border-gray-100 bg-white">
                    <button onClick={confirmAddToCart} className="w-full py-4 bg-gray-900 text-white font-bold rounded-2xl text-lg hover:bg-black shadow-xl flex items-center justify-center gap-2 transition-all">
                        <span>{editingCartIndex !== null ? 'Update Item' : 'Add to Order'}</span>
                        <span className="bg-white/20 px-2 py-0.5 rounded text-sm">₹{((customizingItem.price + selectedModifiers.reduce((s,m)=>s+m.price, 0)) * customQuantity).toFixed(0)}</span>
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* PAYMENT MODAL */}
      {showPaymentModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in zoom-in-95">
                <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                    <h3 className="text-xl font-bold text-gray-900">Finalize Payment</h3>
                    <button onClick={() => setShowPaymentModal(false)} className="p-2 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                </div>
                <div className="p-8">
                    <div className="text-center mb-8">
                        <p className="text-gray-500 font-bold uppercase text-xs tracking-widest mb-1">Total Payable</p>
                        <h2 className="text-5xl font-black text-gray-900">₹{finalTotal}</h2>
                    </div>

                    <div className="grid grid-cols-3 gap-3 mb-6">
                        {(['cash', 'upi', 'card'] as const).map(method => (
                            <button 
                                key={method}
                                onClick={() => setPaymentMethod(method)}
                                className={`py-3 rounded-xl border-2 font-bold uppercase text-sm flex flex-col items-center gap-1 transition-all ${paymentMethod === method ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-500 hover:border-gray-300'}`}
                            >
                                {method === 'cash' && <Banknote size={20} />}
                                {method === 'upi' && <Smartphone size={20} />}
                                {method === 'card' && <CreditCard size={20} />}
                                {method}
                            </button>
                        ))}
                    </div>

                    {paymentMethod === 'cash' && (
                        <div className="space-y-4 mb-6 animate-slide-up">
                            <div className="relative">
                                <span className="absolute left-4 top-3.5 text-gray-400 font-bold">₹</span>
                                <input 
                                    type="number" 
                                    autoFocus
                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:border-indigo-500 outline-none font-bold text-lg"
                                    placeholder="Amount Received"
                                    value={tenderedAmount || ''}
                                    onChange={e => {
                                        const val = parseFloat(e.target.value);
                                        setTenderedAmount(isNaN(val) ? 0 : val);
                                        setChangeDue((isNaN(val) ? 0 : val) - finalTotal);
                                    }}
                                />
                            </div>
                            <div className="flex gap-2">
                                {[100, 200, 500, 2000].map(amt => (
                                    <button 
                                        key={amt} 
                                        onClick={() => { setTenderedAmount(amt); setChangeDue(amt - finalTotal); }}
                                        className="flex-1 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg text-xs font-bold text-gray-600"
                                    >
                                        ₹{amt}
                                    </button>
                                ))}
                                <button 
                                    onClick={() => { setTenderedAmount(finalTotal); setChangeDue(0); }}
                                    className="flex-1 py-2 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg text-xs font-bold"
                                >
                                    Exact
                                </button>
                            </div>
                            {changeDue !== 0 && (
                                <div className={`p-4 rounded-xl flex justify-between items-center ${changeDue < 0 ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
                                    <span className="font-bold text-sm">{changeDue < 0 ? 'Short' : 'Change Due'}</span>
                                    <span className="font-black text-xl">₹{Math.abs(changeDue)}</span>
                                </div>
                            )}
                        </div>
                    )}

                    {activeCustomerObj && (
                        <div className="flex items-center justify-between p-4 bg-purple-50 rounded-xl border border-purple-100 mb-6">
                            <div className="flex items-center gap-3">
                                <div className="p-2 bg-purple-100 rounded-lg text-purple-700"><Gift size={18} /></div>
                                <div>
                                    <p className="text-xs font-bold text-purple-900 uppercase tracking-wide">Loyalty Balance</p>
                                    <p className="text-lg font-black text-purple-700">{activeCustomerObj.loyaltyPoints} Pts</p>
                                </div>
                            </div>
                            <button onClick={handleLoyaltyRedeem} disabled={activeCustomerObj.loyaltyPoints <= 0} className="px-4 py-2 bg-white text-purple-700 font-bold rounded-lg text-xs shadow-sm hover:bg-purple-50 disabled:opacity-50">
                                Redeem
                            </button>
                        </div>
                    )}

                    <div className="flex justify-between items-center mb-6 pt-6 border-t border-gray-100">
                        <button onClick={() => { setShowPaymentModal(false); setShowDiscountModal(true); }} className="text-sm font-bold text-indigo-600 hover:underline flex items-center gap-1">
                            <Percent size={14} /> {discount ? `Edit Discount (${discount.value}${discount.type === 'percent' ? '%' : '₹'})` : 'Add Discount'}
                        </button>
                    </div>

                    <button 
                        onClick={finalizeCheckout} 
                        disabled={isPayDisabled} 
                        className="w-full py-4 bg-gray-900 text-white font-black text-xl rounded-2xl hover:bg-black disabled:opacity-50 disabled:cursor-not-allowed shadow-xl transition-all flex items-center justify-center gap-2"
                    >
                        {payButtonLabel}
                    </button>
                </div>
            </div>
        </div>
      )}

      {/* SUCCESS MODAL (UPDATED FOR ORDER ID) */}
      {showSuccessModal && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-3xl shadow-2xl p-8 text-center max-w-sm w-full animate-in zoom-in-95">
                  <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
                      <CheckCircle2 size={40} />
                  </div>
                  <h3 className="text-2xl font-black text-gray-900 mb-2">Order Placed!</h3>
                  <p className="text-gray-500 font-medium mb-6">
                      <span className="font-mono font-bold text-indigo-600">
                          {lastPlacedOrder?.orderNumber || (lastPlacedOrder?.id ? `#${lastPlacedOrder.id.slice(0, 4).toUpperCase()}` : 'Order')}
                      </span> has been sent to the kitchen.
                  </p>
                  
                  <div className="space-y-3">
                      <button onClick={handlePopupPrint} className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black flex items-center justify-center gap-2">
                          <Printer size={18} /> Print Receipt
                      </button>
                      <button onClick={() => setShowSuccessModal(false)} className="w-full py-3 bg-gray-100 text-gray-700 font-bold rounded-xl hover:bg-gray-200">
                          Start New Order
                      </button>
                  </div>
              </div>
          </div>
      )}
    </div>
  );
};
