
import React, { useRef, useEffect, useState } from 'react';
import { usePOS } from '../hooks/usePOS.ts';
import { Modifier, PaymentMethod, OrderSource, ModifierGroup, ModifierOption } from '../types.ts';
import { ShoppingCart, Plus, Minus, X, ChevronRight, Check, Printer, Search, Mic, MicOff, Edit3, AlertTriangle, Coffee, Utensils, CreditCard, Banknote, Smartphone, Sparkles, User, ArrowRight, ArrowUp, LayoutGrid, Bike, ShoppingBag, UtensilsCrossed, Wand2, UserPlus, History, ChevronUp, Command, Loader2, Crown, CheckCircle2, Ticket, Percent, ToggleLeft, ToggleRight, Pizza, Sandwich, IceCream, Cigarette, Beer, Flame, Snowflake, Ban, MapPin, Globe, Heart, Lock } from 'lucide-react';
import { processNaturalLanguageOrder } from '../services/geminiService.ts';
import { printReceipt } from '../utils/printService.ts';
import { playSound } from '../utils/sound.ts';
import { ShiftManager } from '../components/ShiftManager.tsx';
import { useCafe } from '../context/CafeContext.tsx';

const LEGACY_MODIFIERS: Record<string, Modifier[]> = {
    'coffee': [{ name: 'Oat Milk', price: 50, category: 'milk' }, { name: 'Less Sugar', price: 0, category: 'option' }],
    'food': [{ name: 'Extra Cheese', price: 30, category: 'option' }, { name: 'Spicy', price: 0, category: 'option' }]
};

const THEME_STYLES = {
    emerald: { text: 'text-emerald-600', bg: 'bg-emerald-600', shadow: 'shadow-emerald-500/30', gradient: 'from-emerald-600 to-emerald-500', border: 'border-emerald-200', brand: 'HNT Cafe' },
    rose: { text: 'text-rose-600', bg: 'bg-rose-600', shadow: 'shadow-rose-500/30', gradient: 'from-rose-600 to-rose-500', border: 'border-rose-200', brand: "Mom's Meal Box" },
    orange: { text: 'text-orange-600', bg: 'bg-orange-600', shadow: 'shadow-orange-500/30', gradient: 'from-orange-600 to-orange-500', border: 'border-orange-200', brand: 'Buzz POS' }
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
  const { activeShift } = useCafe();
  const pos = usePOS();
  const {
    cart, menu, categories, currentTenant, isHnt, activeBrand, lastPlacedOrder, upsellRecommendations, loadingUpsell, currentTotal,
    selectedCategory, searchTerm, customizingItem, showSuccessModal, showPaymentModal, showTableModal, editingCartIndex, activeVoiceField, paymentMethod, customQuantity, itemNote, selectedModifiers, tenderedAmount, changeDue, selectedTable, discount,
    orderType, orderSource, selectedCustomer, guestName, isSubmitting, taxEnabled,
    setSelectedCategory, setSearchTerm, setActiveBrand, setCustomizingItem, setShowSuccessModal, setShowPaymentModal, setShowTableModal, setEditingCartIndex, setPaymentMethod, setCustomQuantity, setItemNote, setSelectedModifiers, setActiveVoiceField, setTenderedAmount, setChangeDue, setSelectedTable, setDiscount, setOrderType, setOrderSource, setSelectedCustomer, setGuestName, setTaxEnabled,
    confirmAddToCart, updateCartItem, finalizeCheckout, checkStockStatus, calculateItemTotal, getAvailableStock,
    removeFromCart, initiateCheckout,
    customers, initiateAddToCart, addToCartDirect
  } = pos;

  const searchInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null); 
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [isProcessingVoiceOrder, setIsProcessingVoiceOrder] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isListeningNote, setIsListeningNote] = useState(false);
  const [custSearchTerm, setCustSearchTerm] = useState('');
  const [showCustDropdown, setShowCustDropdown] = useState(false);
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [availableTables, setAvailableTables] = useState<string[]>([]);
  const [showTableSelector, setShowTableSelector] = useState(false);
  const [discountInput, setDiscountInput] = useState('');
  const [showDiscountInput, setShowDiscountInput] = useState(false);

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
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { alert("Voice recognition is not supported."); return; }
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);
      recognition.onresult = (event: any) => { const transcript = event.results[0][0].transcript; setSearchTerm(transcript); processMagicCommand(transcript); };
      recognition.start();
  };

  const handleVoiceNote = () => {
      if (isListeningNote) { recognitionRef.current?.stop(); setIsListeningNote(false); return; }
      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) { alert("Voice recognition not supported."); return; }
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.onstart = () => setIsListeningNote(true);
      recognition.onend = () => setIsListeningNote(false);
      recognition.onerror = () => setIsListeningNote(false);
      recognition.onresult = (event: any) => { const text = event.results[0][0].transcript; setItemNote(prev => prev ? prev + " " + text : text); };
      recognition.start();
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
              playSound('beep'); setSearchTerm(''); 
          }
      } catch (e) { console.error(e); } finally { setIsProcessingVoiceOrder(false); }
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
      setCustomizingItem(item); setCustomQuantity(item.quantity); setItemNote(item.notes || '');
      setSelectedModifiers(item.modifiers || []); setEditingCartIndex(idx);
  };
  
  const applyDiscount = () => {
      const val = parseFloat(discountInput);
      if (!isNaN(val) && val > 0) { setDiscount({ type: 'percent', value: val }); setShowDiscountInput(false); setDiscountInput(''); }
  };

  const handleCheckoutClick = (e: React.MouseEvent) => {
      e.preventDefault(); 
      if (!activeShift) { setShowShiftModal(true); return; }
      if (isMobileCartOpen) setIsMobileCartOpen(false); 
      initiateCheckout();
  };

  const themeKey = isHnt ? (activeBrand === 'hnt' ? 'emerald' : 'rose') : 'orange';
  // Fix: Explicitly cast themeKey as key of THEME_STYLES to avoid unknown index type error
  const theme = THEME_STYLES[themeKey as keyof typeof THEME_STYLES];
  const modifierGroups = customizingItem?.modifierGroups && customizingItem.modifierGroups.length > 0 
      ? customizingItem.modifierGroups 
      // Fix: Cast customizingItem.category as string for LEGACY_MODIFIERS index access
      : (customizingItem ? (LEGACY_MODIFIERS[customizingItem.category as string] ? [{ id: 'legacy', name: 'Options', selectionType: 'multiple', options: LEGACY_MODIFIERS[customizingItem.category as string] }] : []) : []);

  const totalWithDiscount = discount ? (discount.type === 'percent' ? currentTotal * (1 - discount.value / 100) : Math.max(0, currentTotal - discount.value)) : currentTotal;
  const taxAmount = taxEnabled ? totalWithDiscount * 0.05 : 0;
  const finalTotal = Math.round(totalWithDiscount + taxAmount);
  const isPayDisabled = isSubmitting || (paymentMethod === 'cash' && changeDue < 0);
  const payButtonLabel = isSubmitting ? <Loader2 size={24} className="animate-spin" /> : (paymentMethod === 'cash' && changeDue < 0) ? `Enter Amount (Short ₹${Math.abs(changeDue)})` : <><span>Pay ₹{finalTotal}</span><ArrowRight size={20} /></>;

  return (
    <div className="flex h-screen bg-gray-50/50 overflow-hidden relative font-sans">
      {showShiftModal && <ShiftManager onClose={() => setShowShiftModal(false)} />}
      <div className={`fixed inset-y-0 right-0 z-40 w-full md:w-96 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out ${isMobileCartOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'} md:border-l border-gray-100 flex flex-col`}>
            <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                <div><h2 className="text-xl font-black text-gray-900 flex items-center gap-2"><ShoppingCart className={theme.text} /> Checkout</h2><p className={`text-[10px] font-bold uppercase tracking-widest ${theme.text}`}>{theme.brand}</p></div>
                <button onClick={() => setIsMobileCartOpen(false)} className="md:hidden p-2 bg-gray-200 rounded-full"><X size={20} /></button>
            </div>
            {selectedCustomer && (
                <div className="px-6 py-3 bg-indigo-50 border-b border-indigo-100 flex justify-between items-center">
                    <div className="flex items-center gap-2"><div className="w-6 h-6 bg-indigo-200 rounded-full flex items-center justify-center text-xs font-bold text-indigo-800">{guestName.charAt(0)}</div><span className="font-bold text-sm text-indigo-900">{guestName}</span></div>
                    <button onClick={() => { setSelectedCustomer(''); setGuestName(''); }} className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700">CHANGE</button>
                </div>
            )}
            <div className="p-4 border-b border-gray-100 bg-white space-y-3 shadow-sm z-10 relative">
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setOrderType('dine-in')} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'dine-in' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500'}`}>Dine In</button>
                    <button onClick={() => { setOrderType('takeaway'); setSelectedTable(''); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'takeaway' ? 'bg-white shadow-sm text-blue-700' : 'text-gray-500'}`}>Takeaway</button>
                    <button onClick={() => { setOrderType('delivery'); setSelectedTable(''); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'delivery' ? 'bg-white shadow-sm text-orange-700' : 'text-gray-500'}`}>Delivery</button>
                </div>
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
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {cart.length === 0 && <div className="flex flex-col items-center justify-center h-full text-gray-400"><ShoppingBag size={48} className="mb-4 opacity-20" /><p className="font-bold">Your cart is empty</p></div>}
                {cart.map((item: any, idx: number) => (
                    <div key={idx} className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm group relative">
                        <div className="flex justify-between items-start mb-2">
                            <div><span className="font-bold text-gray-900 text-sm">{item.name}</span><div className="text-xs text-gray-500">{item.modifiers?.map((m: any) => m.name).join(', ')}</div>{item.notes && <div className="text-[10px] text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded inline-block mt-1 font-medium">"{item.notes}"</div>}</div>
                            <span className="font-bold text-gray-900">₹{calculateItemTotal(item)}</span>
                        </div>
                        <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center gap-3 bg-gray-50 rounded-lg p-1"><span className="text-sm font-bold w-6 text-center">{item.quantity}</span></div>
                            <div className="flex gap-2">
                                <button onClick={() => handleEditCartItem(idx)} className="p-1.5 text-gray-400 hover:text-blue-600"><Edit3 size={14} /></button>
                                <button onClick={() => removeFromCart(idx)} className="p-1.5 text-gray-400 hover:text-red-500"><X size={14} /></button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            <div className="p-6 bg-gray-50 border-t border-gray-200 space-y-4 mt-auto">
                <div className="flex justify-between text-xl font-black text-gray-900 pt-2 border-t border-gray-200"><span>Total</span><span>₹{finalTotal}</span></div>
                <button type="button" onClick={handleCheckoutClick} disabled={cart.length === 0 || isSubmitting} className={`w-full py-4 rounded-xl font-black text-white shadow-lg text-lg flex items-center justify-center gap-3 transition-all ${cart.length === 0 || isSubmitting ? 'bg-gray-300' : (activeShift ? theme.bg : 'bg-emerald-600')}`}>
                    {isSubmitting ? <Loader2 className="animate-spin" size={24} /> : !activeShift ? <><Lock size={20} /> Open Register To Sell</> : <>Checkout <ChevronRight size={20} /></>}
                </button>
            </div>
      </div>
      <div className="flex-1 mr-0 md:mr-96 p-6 h-full overflow-y-auto pb-32">
          <div className="sticky top-0 z-30 pt-2 bg-gray-50/50 backdrop-blur-sm space-y-4 mb-6">
              <div className="flex flex-col md:flex-row gap-4 items-center">
                  <div className="relative flex-1 group w-full">
                      <Search className={`absolute left-4 top-3.5 transition-colors ${isListening ? 'text-red-500' : 'text-gray-400'}`} size={20} />
                      <input type="text" placeholder={isListening ? "Listening..." : "Search item..."} className={`w-full pl-12 pr-12 py-3.5 rounded-2xl border-2 outline-none font-medium transition-all shadow-sm ${isListening ? 'border-red-400 bg-red-50' : 'border-gray-100 bg-white focus:border-indigo-500'}`} value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} />
                      <div className="absolute right-3 top-2.5 flex items-center gap-2"><button onClick={handleVoiceCommand} className={`p-1.5 rounded-xl transition-all ${isListening ? 'bg-red-500 text-white animate-pulse' : 'text-gray-400 hover:bg-gray-100'}`}>{isProcessingVoiceOrder ? <Loader2 size={20} className="animate-spin" /> : (isListening ? <MicOff size={20} /> : <Mic size={20} />)}</button></div>
                  </div>
                  {isHnt && (
                      <div className="flex bg-white p-1 rounded-2xl shadow-sm border border-gray-100 shrink-0">
                          <button onClick={() => setActiveBrand('hnt')} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeBrand === 'hnt' ? 'bg-emerald-600 text-white shadow-lg' : 'text-gray-500'}`}>HNT Cafe</button>
                          <button onClick={() => setActiveBrand('mmb')} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all ${activeBrand === 'mmb' ? 'bg-rose-600 text-white shadow-lg' : 'text-gray-500'}`}>Mom's Meal Box</button>
                      </div>
                  )}
              </div>
              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                  <button onClick={() => setSelectedCategory('all')} className={`whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold transition-all border flex items-center gap-2 ${selectedCategory === 'all' ? `bg-gray-900 text-white` : 'bg-white text-gray-600'}`}>All Items</button>
                  {/* Fix: Cast cat as string for CATEGORY_ICONS index access to avoid unknown index type error */}
                  {categories.map(cat => (<button key={cat} onClick={() => setSelectedCategory(cat)} className={`whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold transition-all border capitalize flex items-center gap-2 ${selectedCategory === cat ? `${theme.bg} text-white` : 'bg-white text-gray-600'}`}>{CATEGORY_ICONS[cat as string] || null} {cat}</button>))}
              </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {menu.map(item => {
                  const { inStock, reason } = checkStockStatus(item, 1);
                  return (
                  <div key={item.id} onClick={() => inStock ? initiateAddToCart(item) : alert(reason)} className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden group transition-all duration-300 ${inStock ? 'cursor-pointer hover:shadow-xl hover:scale-[1.02]' : 'cursor-not-allowed opacity-75 grayscale-[0.2]'}`}>
                      <div className="relative h-40 overflow-hidden bg-gray-100">
                          <img src={item.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/400'; }} />
                          {!inStock && <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex items-center justify-center z-10"><span className="bg-red-500 text-white px-3 py-1 rounded-full text-xs font-bold shadow-lg uppercase">SOLD OUT</span></div>}
                      </div>
                      <div className="p-4"><div className="flex justify-between items-start mb-2"><h3 className="font-bold text-gray-900 leading-tight group-hover:text-indigo-600 transition-colors line-clamp-2">{item.name}</h3><span className="font-black text-gray-900 whitespace-nowrap ml-2">₹{item.price}</span></div></div>
                  </div>
              )})}
          </div>
      </div>
    </div>
  );
};
