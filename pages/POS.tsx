
import React, { useRef, useEffect, useState } from 'react';
import { usePOS } from '../hooks/usePOS';
import { Modifier, PaymentMethod, OrderSource, ModifierGroup, ModifierOption } from '../types';
import { ShoppingCart, Plus, Minus, X, ChevronRight, Check, Printer, Search, Mic, MicOff, Edit3, AlertTriangle, Coffee, Utensils, CreditCard, Banknote, Smartphone, Sparkles, User, ArrowRight, ArrowUp, LayoutGrid, Bike, ShoppingBag, UtensilsCrossed, Wand2, UserPlus, History, ChevronUp, Command, Loader2, Crown, CheckCircle2, Ticket, Percent, ToggleLeft, ToggleRight, Pizza, Sandwich, IceCream, Cigarette, Beer, Flame, Snowflake, Ban, MapPin, Globe, Heart } from 'lucide-react';
import { processNaturalLanguageOrder } from '../services/geminiService';
import { printReceipt } from '../utils/printService';
import { playSound } from '../utils/sound';

// Legacy Modifiers fallback
const LEGACY_MODIFIERS: Record<string, Modifier[]> = {
    'coffee': [{ name: 'Oat Milk', price: 50, category: 'milk' }, { name: 'Less Sugar', price: 0, category: 'option' }],
    'food': [{ name: 'Extra Cheese', price: 30, category: 'option' }, { name: 'Spicy', price: 0, category: 'option' }]
};

// Dynamic Quick Notes by Category
const CATEGORY_NOTES: Record<string, string[]> = {
    'coffee': ["Less Sugar", "No Sugar", "Extra Hot", "Strong", "No Ice", "Less Ice", "Oat Milk"],
    'tea': ["Less Sugar", "No Sugar", "Extra Hot", "Strong", "No Milk", "Ginger+"],
    'beverage': ["No Ice", "Less Ice", "No Sugar", "Less Sugar", "Room Temp", "Salted"],
    'food': ["Spicy", "Less Spicy", "No Onion", "No Garlic", "Pack Separately", "Extra Sauce"],
    'pizza': ["Crispy", "Extra Cheese", "No Onion", "Spicy", "Oregano+", "Chili Flakes+"],
    'burger': ["No Mayo", "No Onion", "Extra Cheese", "Spicy", "Toasted Bun", "Cut in 1/2"],
    'chinese': ["Spicy", "Less Spicy", "No MSG", "Dry", "Gravy", "No Onion/Garlic"],
    'chaat': ["Spicy", "Sweet", "Medium", "No Onion", "Extra Curd", "Extra Chutney"],
    'pastry': ["Warm Up", "With Ice Cream", "Pack Separately", "Eggless"],
    'meal-box': ["Spicy", "Less Spicy", "No Rice", "Extra Roti", "Pickle+"],
    'tobacco': ["Loose", "Pack"],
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
                  const tableLabels = nodes.map((n: any) => n.label).sort((a: string, b: string) => {
                      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
                  });
                  setAvailableTables(tableLabels);
              } else {
                  setAvailableTables(['T1', 'T2', 'T3', 'T4', 'T5']);
              }
          } catch (e) {
              setAvailableTables(['T1', 'T2', 'T3']);
          }
      }

      const preSelectedTable = localStorage.getItem('verve_pos_table');
      if (preSelectedTable) { 
          setSelectedTable(preSelectedTable); 
          setOrderType('dine-in'); 
          localStorage.removeItem('verve_pos_table'); 
      }

      const preSelectedCustomer = localStorage.getItem('verve_pos_customer');
      if (preSelectedCustomer) {
          try {
              const cust = JSON.parse(preSelectedCustomer);
              setSelectedCustomer(cust.id);
              setGuestName(cust.name);
              localStorage.removeItem('verve_pos_customer');
          } catch(e) {
              console.error("Failed to parse pre-selected customer");
          }
      }
  }, [currentTenant]);

  const handleVoiceCommand = () => {
      if (isListening) {
          recognitionRef.current?.stop();
          setIsListening(false);
          return;
      }

      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
          alert("Voice recognition is not supported in this browser.");
          return;
      }
      
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-IN';

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = () => setIsListening(false);
      recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setSearchTerm(transcript);
          processMagicCommand(transcript);
      };
      recognition.start();
  };

  const handleVoiceNote = () => {
      if (isListeningNote) {
          recognitionRef.current?.stop();
          setIsListeningNote(false);
          return;
      }

      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
          alert("Voice recognition is not supported in this browser.");
          return;
      }

      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-IN';

      recognition.onstart = () => setIsListeningNote(true);
      recognition.onend = () => setIsListeningNote(false);
      recognition.onerror = () => setIsListeningNote(false);
      recognition.onresult = (event: any) => {
          const text = event.results[0][0].transcript;
          setItemNote(prev => prev ? prev + " " + text : text);
      };
      recognition.start();
  };

  const processMagicCommand = async (command: string) => {
      if(!command.trim()) return;
      setIsProcessingVoiceOrder(true);
      try {
          const orderedItems = await processNaturalLanguageOrder(command, menu);
          if (orderedItems.length > 0) {
              let addedCount = 0;
              orderedItems.forEach(match => {
                  const menuItem = menu.find(m => m.id === match.id);
                  if (menuItem) { addToCartDirect(menuItem, match.quantity || 1, match.notes || ''); addedCount++; }
              });
              if (addedCount > 0) { 
                  playSound('beep'); 
                  setSearchTerm(''); 
              } else { 
                  alert("I understood the items, but couldn't add them. Check stock."); 
              }
          }
      } catch (e) {
          console.error(e);
      } finally {
          setIsProcessingVoiceOrder(false);
      }
  }

  const toggleModifier = (modOption: ModifierOption, groupName: string, selectionType: 'single' | 'multiple') => {
      setSelectedModifiers(prev => {
          const existingIdx = prev.findIndex(m => m.name === modOption.name && m.category === groupName);
          if (selectionType === 'single') {
              const others = prev.filter(m => m.category !== groupName);
              if (existingIdx > -1) return others;
              return [...others, { name: modOption.name, price: modOption.price, category: groupName as any, recipe: modOption.recipe }];
          } else {
              if (existingIdx > -1) {
                  return prev.filter((_, i) => i !== existingIdx);
              }
              return [...prev, { name: modOption.name, price: modOption.price, category: groupName as any, recipe: modOption.recipe }];
          }
      });
  };

  const handleEditCartItem = (idx: number) => {
      const item = cart[idx];
      setCustomizingItem(item);
      setCustomQuantity(item.quantity);
      setItemNote(item.notes || '');
      setSelectedModifiers(item.modifiers || []);
      setEditingCartIndex(idx);
  };
  
  const applyDiscount = () => {
      const val = parseFloat(discountInput);
      if (!isNaN(val) && val > 0) {
          setDiscount({ type: 'percent', value: val });
          setShowDiscountInput(false);
          setDiscountInput('');
      }
  };

  const handleCheckoutClick = (e: React.MouseEvent) => {
      e.preventDefault(); 
      e.stopPropagation(); 
      if (isMobileCartOpen) setIsMobileCartOpen(false); 
      initiateCheckout();
  };

  const themeKey = isHnt ? (activeBrand === 'hnt' ? 'emerald' : 'rose') : 'orange';
  const theme = THEME_STYLES[themeKey];
  
  const modifierGroups = customizingItem?.modifierGroups && customizingItem.modifierGroups.length > 0 
      ? customizingItem.modifierGroups 
      : (customizingItem ? (LEGACY_MODIFIERS[customizingItem.category] ? [{ id: 'legacy', name: 'Options', selectionType: 'multiple', options: LEGACY_MODIFIERS[customizingItem.category] }] : []) : []);

  const totalWithDiscount = discount ? (discount.type === 'percent' ? currentTotal * (1 - discount.value / 100) : Math.max(0, currentTotal - discount.value)) : currentTotal;
  const taxAmount = taxEnabled ? totalWithDiscount * 0.05 : 0;
  const finalTotal = Math.round(totalWithDiscount + taxAmount);
  
  const isPayDisabled = isSubmitting || (paymentMethod === 'cash' && changeDue < 0);
  
  const payButtonLabel = isSubmitting 
    ? <Loader2 size={24} className="animate-spin" />
    : (paymentMethod === 'cash' && changeDue < 0)
        ? `Enter Amount (Short ₹${Math.abs(changeDue)})`
        : <><span>Pay ₹{finalTotal}</span><ArrowRight size={20} /></>;

  return (
    <div className="flex h-screen bg-gray-50/50 overflow-hidden relative font-sans">
      
      {/* CART SIDEBAR */}
      <div className={`fixed inset-y-0 right-0 z-40 w-full md:w-96 bg-white shadow-2xl transform transition-transform duration-300 ease-in-out ${isMobileCartOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'} md:border-l border-gray-100 flex flex-col`}>
            <div className="p-6 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                <div>
                    <h2 className={`text-xl font-black text-gray-900 flex items-center gap-2`}><ShoppingCart className={theme.text} /> Checkout</h2>
                    <p className={`text-[10px] font-bold uppercase tracking-widest ${theme.text}`}>{theme.brand}</p>
                </div>
                <button onClick={() => setIsMobileCartOpen(false)} className="md:hidden p-2 bg-gray-200 rounded-full"><X size={20} /></button>
            </div>
            
            {selectedCustomer && (
                <div className="px-6 py-3 bg-indigo-50 border-b border-indigo-100 flex justify-between items-center">
                    <div className="flex items-center gap-2">
                        <div className="w-6 h-6 bg-indigo-200 rounded-full flex items-center justify-center text-xs font-bold text-indigo-800">{guestName.charAt(0)}</div>
                        <span className="font-bold text-sm text-indigo-900">{guestName}</span>
                    </div>
                    <button onClick={() => { setSelectedCustomer(''); setGuestName(''); }} className="text-[10px] font-bold text-indigo-500 hover:text-indigo-700">CHANGE</button>
                </div>
            )}

            <div className="p-4 border-b border-gray-100 bg-white space-y-3 shadow-[0_4px_6px_-1px_rgba(0,0,0,0.05)] z-10 relative">
                <div className="flex bg-gray-100 p-1 rounded-lg">
                    <button onClick={() => setOrderType('dine-in')} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'dine-in' ? 'bg-white shadow-sm text-gray-900' : 'text-gray-500 hover:text-gray-700'}`}>Dine In</button>
                    <button onClick={() => { setOrderType('takeaway'); setSelectedTable(''); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'takeaway' ? 'bg-white shadow-sm text-blue-700' : 'text-gray-500 hover:text-gray-700'}`}>Takeaway</button>
                    <button onClick={() => { setOrderType('delivery'); setSelectedTable(''); }} className={`flex-1 py-2 text-xs font-bold rounded-md transition-all ${orderType === 'delivery' ? 'bg-white shadow-sm text-orange-700' : 'text-gray-500 hover:text-gray-700'}`}>Delivery</button>
                </div>

                {orderType === 'dine-in' && (
                    <div className="relative">
                        <button onClick={() => setShowTableSelector(!showTableSelector)} className="w-full py-2.5 px-3 bg-white border border-gray-200 rounded-lg text-sm font-bold flex justify-between items-center text-gray-700 hover:border-gray-300 hover:bg-gray-50 transition-all">
                            <span className="flex items-center gap-2"><LayoutGrid size={16}/> {selectedTable ? `Table: ${selectedTable}` : 'Select Table'}</span>
                            <ChevronUp size={16} className={`transition-transform text-gray-400 ${showTableSelector ? '' : 'rotate-180'}`}/>
                        </button>
                        
                        {showTableSelector && (
                            <div className="absolute top-full left-0 w-full mt-2 bg-white border border-gray-200 shadow-xl rounded-xl z-30 p-2 grid grid-cols-4 gap-2 animate-in fade-in zoom-in-95">
                                {availableTables.map(t => (
                                    <button key={t} onClick={() => {setSelectedTable(t); setShowTableSelector(false);}} className={`py-2 text-xs font-bold rounded-lg border transition-all ${selectedTable === t ? 'bg-gray-900 text-white border-gray-900' : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'}`}>{t}</button>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider shrink-0 flex items-center gap-1"><MapPin size={10}/> Source:</span>
                    <div className="flex gap-1 flex-1 justify-end">
                        <button onClick={() => setOrderSource('direct')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all ${orderSource === 'direct' ? 'bg-gray-100 text-gray-900 border-gray-300' : 'border-transparent text-gray-400 hover:bg-gray-50'}`}>Store</button>
                        <button onClick={() => setOrderSource('zomato')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all ${orderSource === 'zomato' ? 'bg-red-50 text-red-600 border-red-100' : 'border-transparent text-gray-400 hover:bg-gray-50'}`}>Zomato</button>
                        <button onClick={() => setOrderSource('swiggy')} className={`px-2.5 py-1 rounded-md text-[10px] font-bold border transition-all ${orderSource === 'swiggy' ? 'bg-orange-50 text-orange-600 border-orange-100' : 'border-transparent text-gray-400 hover:bg-gray-50'}`}>Swiggy</button>
                    </div>
                </div>
            </div>
            
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {cart.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-full text-gray-400">
                        <ShoppingBag size={48} className="mb-4 opacity-20" />
                        <p className="font-bold">Your cart is empty</p>
                    </div>
                )}
                {cart.map((item: any, idx: number) => (
                    <div key={idx} className="bg-white border border-gray-100 rounded-xl p-3 shadow-sm hover:border-gray-300 transition-colors group relative">
                        <div className="flex justify-between items-start mb-2">
                            <div>
                                <span className="font-bold text-gray-900 text-sm">{item.name}</span>
                                <div className="text-xs text-gray-500">{item.modifiers?.map((m: any) => m.name).join(', ')}</div>
                                {item.notes && <div className="text-[10px] text-orange-600 bg-orange-50 px-1.5 py-0.5 rounded inline-block mt-1 font-medium">"{item.notes}"</div>}
                            </div>
                            <span className="font-bold text-gray-900">₹{calculateItemTotal(item)}</span>
                        </div>
                        <div className="flex items-center justify-between mt-2">
                            <div className="flex items-center gap-3 bg-gray-50 rounded-lg p-1"><span className="text-sm font-bold w-6 text-center">{item.quantity}</span></div>
                            <div className="flex gap-2">
                                <button onClick={() => handleEditCartItem(idx)} className="p-1.5 text-gray-400 hover:text-blue-600 rounded-md"><Edit3 size={14} /></button>
                                <button onClick={() => removeFromCart(idx)} className="p-1.5 text-gray-400 hover:text-red-500 rounded-md"><X size={14} /></button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
            
            <div className="p-6 bg-gray-50 border-t border-gray-200 space-y-4 mt-auto">
                <div className="flex justify-between text-xl font-black text-gray-900 pt-2 border-t border-gray-200"><span>Total</span><span>₹{finalTotal}</span></div>
                <button 
                    type="button"
                    onClick={handleCheckoutClick}
                    disabled={cart.length === 0 || isSubmitting} 
                    className={`w-full py-4 rounded-xl font-bold text-white shadow-lg text-lg flex items-center justify-center gap-2 transition-all ${cart.length === 0 || isSubmitting ? 'bg-gray-300 cursor-not-allowed' : theme.bg}`}
                >
                    {isSubmitting ? <Loader2 className="animate-spin" size={24} /> : <>Checkout <ChevronRight size={20} /></>}
                </button>
            </div>
      </div>

      {/* MENU GRID */}
      <div className="flex-1 mr-0 md:mr-96 p-6 h-full overflow-y-auto pb-32">
          {/* Brand & Search Header */}
          <div className="sticky top-0 z-30 pt-2 bg-gray-50/50 backdrop-blur-sm space-y-4 mb-6">
              <div className="flex flex-col md:flex-row gap-4 items-center">
                  <div className="relative flex-1 group w-full">
                      <Search className={`absolute left-4 top-3.5 transition-colors ${isListening ? 'text-red-500' : 'text-gray-400 group-focus-within:text-indigo-500'}`} size={20} />
                      <input 
                          ref={searchInputRef}
                          type="text" 
                          placeholder={isListening ? "Listening..." : "Search item..."}
                          className={`w-full pl-12 pr-12 py-3.5 rounded-2xl border-2 outline-none font-medium transition-all shadow-sm ${isListening ? 'border-red-400 bg-red-50 text-red-700 placeholder-red-400' : 'border-gray-100 bg-white focus:border-indigo-500 text-gray-800'}`}
                          value={searchTerm}
                          onChange={(e) => setSearchTerm(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && processMagicCommand(searchTerm)}
                      />
                      <div className="absolute right-3 top-2.5 flex items-center gap-2">
                          <button onClick={handleVoiceCommand} disabled={isProcessingVoiceOrder} className={`p-1.5 rounded-xl transition-all ${isListening ? 'bg-red-500 text-white animate-pulse shadow-lg' : 'text-gray-400 hover:bg-gray-100'}`}>
                              {isProcessingVoiceOrder ? <Loader2 size={20} className="animate-spin" /> : (isListening ? <MicOff size={20} /> : <Mic size={20} />)}
                          </button>
                      </div>
                  </div>
                  {isHnt && (
                      <div className="flex bg-white p-1 rounded-2xl shadow-sm border border-gray-100 shrink-0">
                          <button onClick={() => setActiveBrand('hnt')} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${activeBrand === 'hnt' ? 'bg-emerald-600 text-white shadow-lg' : 'text-gray-500 hover:bg-gray-50'}`}>
                              <Coffee size={16} /> HNT Cafe
                          </button>
                          <button onClick={() => setActiveBrand('mmb')} className={`px-6 py-2.5 rounded-xl text-sm font-bold transition-all flex items-center gap-2 ${activeBrand === 'mmb' ? 'bg-rose-600 text-white shadow-lg' : 'text-gray-500 hover:bg-gray-50'}`}>
                              <Heart size={16} /> Mom's Meal Box
                          </button>
                      </div>
                  )}
              </div>

              <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide">
                  <button onClick={() => setSelectedCategory('all')} className={`whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold transition-all border flex items-center gap-2 ${selectedCategory === 'all' ? `bg-gray-900 text-white border-gray-900 shadow-lg` : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>
                      <LayoutGrid size={16} /> All Items
                  </button>
                  {categories.map(cat => (
                      <button key={cat} onClick={() => setSelectedCategory(cat)} className={`whitespace-nowrap px-5 py-2.5 rounded-full text-sm font-bold transition-all border capitalize flex items-center gap-2 ${selectedCategory === cat ? `${theme.bg} text-white border-transparent shadow-lg` : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}>
                          {CATEGORY_ICONS[cat] || null} {cat}
                      </button>
                  ))}
              </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {menu.map(item => {
                  const { inStock, reason } = checkStockStatus(item, 1);
                  return (
                  <div 
                    key={item.id} 
                    onClick={() => inStock ? initiateAddToCart(item) : alert(reason)} 
                    className={`bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden group transition-all duration-300 ${inStock ? 'cursor-pointer hover:shadow-xl hover:scale-[1.02]' : 'cursor-not-allowed opacity-75 grayscale-[0.2]'}`}
                  >
                      <div className="relative h-40 overflow-hidden bg-gray-100">
                          <img src={item.image} className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500" onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/400x300/f3f4f6/9ca3af?text=No+Image'; }} />
                          {!inStock && (
                              <div className="absolute inset-0 bg-white/60 backdrop-blur-[2px] flex items-center justify-center z-10">
                                  <span className="bg-red-50 text-white px-3 py-1 rounded-full text-xs font-bold shadow-lg uppercase">
                                      {!item.inStock ? 'SOLD OUT' : 'NO STOCK'}
                                  </span>
                              </div>
                          )}
                      </div>
                      <div className="p-4">
                          <div className="flex justify-between items-start mb-2">
                              <h3 className="font-bold text-gray-900 leading-tight group-hover:text-indigo-600 transition-colors line-clamp-2">{item.name}</h3>
                              <span className="font-black text-gray-900 whitespace-nowrap ml-2">₹{item.price}</span>
                          </div>
                      </div>
                  </div>
              )})}
          </div>
      </div>

      {/* MOBILE CART BAR */}
      {!isMobileCartOpen && cart.length > 0 && (
        <div className="md:hidden fixed bottom-6 left-6 right-6 z-30">
            <button type="button" onClick={() => setIsMobileCartOpen(true)} className={`w-full ${theme.bg} text-white p-4 rounded-xl shadow-2xl flex justify-between items-center animate-slide-up`}>
                <div className="flex flex-col items-start"><span className="text-xs text-white/80 font-bold uppercase">{cart.reduce((a,b)=>a+b.quantity,0)} Items</span><span className="font-black text-xl">₹{finalTotal}</span></div>
                <div className="flex items-center gap-2 font-bold text-base bg-white/20 px-3 py-1.5 rounded-lg">View Cart <ShoppingBag size={18} /></div>
            </button>
        </div>
      )}

      {/* CUSTOMIZATION MODAL */}
      {customizingItem && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in zoom-in-95">
              <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
                  <div className="h-48 relative shrink-0">
                      <img src={customizingItem.image} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/400x600/f3f4f6/9ca3af?text=No+Image'; }} />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent flex flex-col justify-end p-6 z-10">
                          <h3 className="text-xl font-black text-white leading-tight">{customizingItem.name}</h3>
                          <div className="text-xl font-bold text-emerald-400 mt-1">₹{customizingItem.price}</div>
                      </div>
                      <button onClick={() => setCustomizingItem(null)} className="absolute top-4 right-4 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 z-20"><X size={20} /></button>
                  </div>

                  <div className="flex-1 flex flex-col bg-white overflow-hidden relative">
                      <div className="flex-1 overflow-y-auto p-6 space-y-6">
                          {loadingUpsell ? (
                              <div className="flex items-center gap-2 text-xs text-purple-600 font-bold animate-pulse"><Sparkles size={14} /> AI Pairing...</div>
                          ) : upsellRecommendations.length > 0 && (
                              <div className="bg-purple-50 p-4 rounded-xl border border-purple-100">
                                  <div className="text-xs font-bold text-purple-800 uppercase tracking-wider mb-2 flex items-center gap-1"><Sparkles size={12} /> Pairs Well With</div>
                                  <div className="flex flex-wrap gap-2">
                                      {upsellRecommendations.map((rec, i) => (
                                          <button key={i} onClick={() => { const item = menu.find(m => m.name === rec); if (item) initiateAddToCart(item); }} className="bg-white text-purple-700 px-3 py-1.5 rounded-lg text-xs font-bold border border-purple-200 hover:bg-purple-100 transition-colors shadow-sm">{rec}</button>
                                      ))}
                                  </div>
                              </div>
                          )}

                          {modifierGroups.map((group: any, idx: number) => (
                              <div key={idx}>
                                  <h4 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-2 flex justify-between">{group.name} <span className="bg-gray-100 px-1.5 rounded text-[10px]">{group.selectionType}</span></h4>
                                  <div className="grid grid-cols-2 gap-2">
                                      {group.options.map((opt: ModifierOption) => {
                                          const isSelected = selectedModifiers.some(m => m.name === opt.name && m.category === group.name);
                                          return (
                                              <button key={opt.name} onClick={() => toggleModifier(opt, group.name, group.selectionType)} className={`p-2.5 rounded-lg border text-left transition-all ${isSelected ? 'border-gray-900 bg-gray-900 text-white shadow-md' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                                                  <div className="text-xs font-bold">{opt.name}</div>
                                                  <div className={`text-[10px] ${isSelected ? 'text-gray-400' : 'text-gray-400'}`}>{opt.price > 0 ? `+₹${opt.price}` : 'Free'}</div>
                                              </button>
                                          );
                                      })}
                                  </div>
                              </div>
                          ))}

                          <div className="relative">
                              <label className="text-xs font-bold text-gray-500 uppercase tracking-wider block mb-2">Instructions</label>
                              <div className="relative">
                                  <textarea 
                                    value={itemNote} 
                                    onChange={e => setItemNote(e.target.value)} 
                                    placeholder="e.g. Less Ice, Spicy..." 
                                    className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-gray-900 outline-none resize-none h-20" 
                                  />
                                  <div className="absolute right-2 bottom-2 flex gap-2">
                                      <button onClick={handleVoiceNote} className={`p-1.5 rounded-lg transition-colors ${isListeningNote ? 'bg-red-500 text-white animate-pulse shadow-red-500/50 shadow-sm' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'}`}>
                                          {isListeningNote ? <MicOff size={14} /> : <Mic size={14} />}
                                      </button>
                                  </div>
                              </div>
                          </div>
                      </div>

                      <div className="p-4 border-t border-gray-100 bg-white shrink-0 shadow-[0_-20px_40px_rgba(0,0,0,0.1)] z-10">
                          <div className="flex items-center gap-4">
                              <div className="flex items-center gap-3 bg-gray-100 rounded-xl p-1">
                                  <button onClick={() => setCustomQuantity(Math.max(1, customQuantity - 1))} className="w-10 h-10 flex items-center justify-center bg-white rounded-lg shadow-sm text-gray-900 hover:bg-gray-50"><Minus size={18} /></button>
                                  <span className="w-6 text-center font-black text-lg text-gray-900">{customQuantity}</span>
                                  <button onClick={() => setCustomQuantity(customQuantity + 1)} className="w-10 h-10 flex items-center justify-center bg-white rounded-lg shadow-sm text-gray-900 hover:bg-gray-50"><Plus size={18} /></button>
                              </div>
                              <button onClick={editingCartIndex !== null ? updateCartItem : confirmAddToCart} className={`flex-1 h-12 ${theme.bg} text-white rounded-xl font-bold text-base shadow-xl hover:opacity-90 transition-opacity flex items-center justify-center gap-2`}>
                                  <span>{editingCartIndex !== null ? 'Update' : 'Add'}</span>
                                  <span className="bg-black/20 px-2 py-0.5 rounded text-xs">₹{((customizingItem.price + selectedModifiers.reduce((a,b)=>a+b.price,0)) * customQuantity).toFixed(0)}</span>
                              </button>
                          </div>
                      </div>
                  </div>
              </div>
          </div>
      )}

      {/* PAYMENT MODAL */}
      {showPaymentModal && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
                <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col md:flex-row max-h-[90vh]">
                    {/* LEFT: Order Summary */}
                    <div className="w-full md:w-1/3 bg-gray-50 border-r border-gray-100 flex flex-col">
                        <div className="p-6 border-b border-gray-100">
                            <h3 className="font-bold text-gray-900 mb-1">Order Summary</h3>
                            <div className="flex items-center gap-2 text-xs text-gray-500">
                                <span className="uppercase font-bold text-gray-400">{orderType}</span>
                                {selectedTable && <span className="px-1.5 py-0.5 bg-gray-200 text-gray-700 rounded font-bold">{selectedTable}</span>}
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-6 space-y-4">
                            {cart.map((item, i) => (
                                <div key={i} className="flex justify-between text-sm">
                                    <div><span className="font-bold text-gray-800">{item.quantity}x</span> <span className="text-gray-600">{item.name}</span></div>
                                    <div className="font-medium text-gray-900">₹{calculateItemTotal(item)}</div>
                                </div>
                            ))}
                        </div>
                        <div className="p-6 bg-white border-t border-gray-100 space-y-3">
                            <div className="flex justify-between text-sm text-gray-500"><span>Subtotal</span><span>₹{currentTotal}</span></div>
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-gray-500">Discount</span>
                                {discount ? (
                                    <div className="flex items-center gap-2">
                                        <span className="text-red-500 font-bold">-{discount.type === 'percent' ? `${discount.value}%` : `₹${discount.value}`}</span>
                                        <button onClick={() => setDiscount(undefined)} className="p-1 hover:bg-gray-100 rounded text-gray-400"><X size={12} /></button>
                                    </div>
                                ) : (
                                    showDiscountInput ? (
                                        <div className="flex items-center gap-2">
                                            <input type="number" className="w-12 px-1 py-0.5 text-xs border border-gray-300 rounded outline-none" placeholder="%" value={discountInput} onChange={e => setDiscountInput(e.target.value)} autoFocus />
                                            <button onClick={applyDiscount} className="text-xs font-bold text-blue-600">Apply</button>
                                        </div>
                                    ) : (
                                        <button onClick={() => setShowDiscountInput(true)} className="text-xs bg-gray-100 px-2 py-1 rounded font-bold text-gray-600"><Percent size={10} className="inline mr-1" /> Add</button>
                                    )
                                )}
                            </div>
                            <div className="flex justify-between text-xl font-black text-gray-900 pt-3 border-t border-gray-100">
                                <span>Total</span>
                                <span>₹{finalTotal}</span>
                            </div>
                        </div>
                    </div>

                    {/* RIGHT: Payment Details */}
                    <div className="flex-1 flex flex-col bg-white">
                        <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                            <h3 className="text-xl font-bold text-gray-900">Payment</h3>
                            <button onClick={() => setShowPaymentModal(false)} className="p-2 hover:bg-gray-100 rounded-full"><X size={20} /></button>
                        </div>
                        
                        <div className="flex-1 overflow-y-auto p-8 space-y-8">
                            <div className="space-y-4">
                                <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2"><User size={14} /> Customer</label>
                                <div className="relative">
                                    <Search className="absolute left-4 top-3.5 text-gray-400" size={18} />
                                    <input 
                                        type="text" 
                                        placeholder="Search Name or Mobile..." 
                                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl font-medium outline-none"
                                        value={custSearchTerm}
                                        onChange={(e) => { setCustSearchTerm(e.target.value); setShowCustDropdown(true); }}
                                    />
                                    {showCustDropdown && custSearchTerm && (
                                        <div className="absolute top-full left-0 w-full mt-2 bg-white rounded-xl shadow-xl border border-gray-100 z-20 max-h-48 overflow-y-auto">
                                            {customers.filter(c => c.name.toLowerCase().includes(custSearchTerm.toLowerCase()) || c.phone.includes(custSearchTerm)).map(c => (
                                                <button key={c.id} onClick={() => { setSelectedCustomer(c.id); setGuestName(c.name); setCustSearchTerm(c.name); setShowCustDropdown(false); }} className="w-full text-left px-4 py-3 hover:bg-gray-50 border-b border-gray-50 flex justify-between">
                                                    <span className="font-bold text-gray-800">{c.name}</span>
                                                    <span className="text-gray-500 text-xs">{c.phone}</span>
                                                </button>
                                            ))}
                                            <button onClick={() => { setSelectedCustomer(''); setGuestName(custSearchTerm); setShowCustDropdown(false); }} className="w-full text-left px-4 py-3 hover:bg-gray-50 text-blue-600 font-bold text-sm">Use "{custSearchTerm}" as Guest</button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-4">
                                <label className="text-xs font-bold text-gray-500 uppercase flex items-center gap-2"><CreditCard size={14} /> Payment Method</label>
                                <div className="grid grid-cols-3 gap-3">
                                    <button onClick={() => setPaymentMethod('cash')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 transition-all ${paymentMethod === 'cash' ? 'border-green-500 bg-green-50 text-green-700' : 'border-gray-100 hover:border-gray-200 text-gray-600'}`}><Banknote size={24} /> <span className="font-bold text-sm">Cash</span></button>
                                    <button onClick={() => setPaymentMethod('upi')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 transition-all ${paymentMethod === 'upi' ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-gray-100 hover:border-gray-200 text-gray-600'}`}><Smartphone size={24} /> <span className="font-bold text-sm">UPI</span></button>
                                    <button onClick={() => setPaymentMethod('card')} className={`p-4 rounded-xl border-2 flex flex-col items-center gap-2 transition-all ${paymentMethod === 'card' ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-gray-100 hover:border-gray-200 text-gray-600'}`}><CreditCard size={24} /> <span className="font-bold text-sm">Card</span></button>
                                </div>
                            </div>

                            {paymentMethod === 'cash' && (
                                <div className="bg-gray-50 p-6 rounded-2xl space-y-4 border border-gray-100">
                                    <div className="flex justify-between items-end">
                                        <label className="text-sm font-bold text-gray-500">Tendered Amount</label>
                                        <span className={`text-sm font-bold ${changeDue < 0 ? 'text-red-500' : 'text-green-600'}`}>{changeDue < 0 ? `Short by ₹${Math.abs(changeDue)}` : `Change: ₹${changeDue}`}</span>
                                    </div>
                                    <input type="number" className="w-full p-4 text-2xl font-bold rounded-xl border border-gray-200 outline-none" value={tenderedAmount || ''} onChange={e => setTenderedAmount(parseFloat(e.target.value) || 0)} placeholder="0" autoFocus />
                                    <div className="flex gap-2 flex-wrap">
                                        {[10, 20, 50, 100, 200, 500].map(amt => (
                                            <button key={amt} onClick={() => setTenderedAmount((tenderedAmount || 0) + amt)} className="px-4 py-2 bg-white border border-gray-200 rounded-lg text-sm font-bold shadow-sm">+₹{amt}</button>
                                        ))}
                                        <button onClick={() => { setTenderedAmount(finalTotal); setChangeDue(0); }} className="px-4 py-2 bg-blue-100 text-blue-700 rounded-lg text-sm font-bold">Exact</button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-6 border-t border-gray-100 bg-gray-50/50">
                            <button 
                                type="button" 
                                onClick={(e) => { e.preventDefault(); e.stopPropagation(); finalizeCheckout(); }} 
                                disabled={isPayDisabled} 
                                className={`w-full py-4 rounded-xl font-bold text-lg shadow-xl flex items-center justify-center gap-3 ${isPayDisabled ? 'bg-gray-300 text-gray-500 cursor-not-allowed' : 'bg-gray-900 text-white hover:bg-black'}`}
                            >
                                {payButtonLabel}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
      )}

      {/* SUCCESS MODAL */}
      {showSuccessModal && lastPlacedOrder && (
            <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in zoom-in-95">
                <div className="bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden text-center p-8 relative">
                    <div className="w-20 h-20 bg-green-100 text-green-500 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg shadow-green-100">
                        <Check size={40} strokeWidth={4} />
                    </div>
                    <h2 className="text-2xl font-black text-gray-900 mb-2">Order Confirmed!</h2>
                    <p className="text-gray-500 font-medium">Order #{lastPlacedOrder.id.slice(0,6).toUpperCase()} successful.</p>
                    <div className="mt-8 space-y-3">
                        <div className="grid grid-cols-2 gap-3">
                            <button onClick={() => printReceipt(lastPlacedOrder, 'bill', currentTenant)} className="py-3 bg-white border-2 border-gray-100 hover:border-gray-300 rounded-xl font-bold text-gray-700 flex items-center justify-center gap-2 transition-all">
                                <Printer size={18} /> Bill
                            </button>
                            <button onClick={() => printReceipt(lastPlacedOrder, 'kot-full', currentTenant)} className="py-3 bg-white border-2 border-gray-100 hover:border-gray-300 rounded-xl font-bold text-gray-700 flex items-center justify-center gap-2 transition-all">
                                <Utensils size={18} /> KOT
                            </button>
                        </div>
                        <button onClick={() => setShowSuccessModal(false)} className="w-full py-4 bg-gray-900 text-white rounded-xl font-bold shadow-lg hover:bg-black transition-all flex items-center justify-center gap-2">
                            New Order <ArrowRight size={18} />
                        </button>
                    </div>
                </div>
            </div>
      )}
    </div>
  );
};
