
import { useState, useRef, useEffect, useMemo } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { getUpsellRecommendations } from '../services/geminiService.ts';
import { MenuItem, Modifier, OrderItem, PaymentMethod, Order, OrderType, OrderSource } from '../types.ts';

export const usePOS = () => {
  const { menu, addOrder, customers, currentTenant, inventory, taxEnabled, setTaxEnabled, showToast } = useCafe();
  
  // Lazy Initialization with Security Validation
  const [cart, setCart] = useState<OrderItem[]>(() => {
      try {
          const saved = localStorage.getItem('verve_cart');
          if (!saved) return [];
          const items = JSON.parse(saved) as OrderItem[];
          
          // Note: Full price validation requires 'menu' which isn't available during this lazy init closure.
          // We trust local storage initially for UI speed, but should re-validate in an effect.
          return items;
      } catch (e) {
          return [];
      }
  });

  // SECURITY: Re-validate cart prices against source of truth (Menu)
  useEffect(() => {
      if (menu.length > 0 && cart.length > 0) {
          let hasDiscrepancy = false;
          const validatedCart = cart.map(cartItem => {
              const menuItem = menu.find(m => m.id === cartItem.id);
              if (menuItem && menuItem.price !== cartItem.price) {
                  hasDiscrepancy = true;
                  return { ...cartItem, price: menuItem.price }; // Auto-correct price
              }
              return cartItem;
          });

          if (hasDiscrepancy) {
              console.warn("Security Alert: Cart prices synced with latest menu.");
              setCart(validatedCart);
          }
      }
  }, [menu]); // Only run when menu loads/updates

  // Auto-Save Cart
  useEffect(() => {
      localStorage.setItem('verve_cart', JSON.stringify(cart));
  }, [cart]);

  const [selectedCustomer, setSelectedCustomer] = useState<string>('');
  const [guestName, setGuestName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [orderType, setOrderType] = useState<OrderType>('dine-in');
  const [orderSource, setOrderSource] = useState<OrderSource>('direct');
  const [selectedTable, setSelectedTable] = useState<string>('');
  const [lastPlacedOrder, setLastPlacedOrder] = useState<Order | null>(null);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showTableModal, setShowTableModal] = useState(false);
  const [tenderedAmount, setTenderedAmount] = useState<number>(0);
  const [changeDue, setChangeDue] = useState<number>(0);
  const [discount, setDiscount] = useState<{ type: 'percent' | 'fixed', value: number } | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  // Persist Active Brand
  const [activeBrand, setActiveBrandState] = useState<'hnt' | 'mmb'>(() => {
      return (localStorage.getItem('verve_pos_brand') as 'hnt' | 'mmb') || 'hnt';
  });

  const setActiveBrand = (brand: 'hnt' | 'mmb') => {
      setActiveBrandState(brand);
      localStorage.setItem('verve_pos_brand', brand);
  };

  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Modifier[]>([]);
  const [itemNote, setItemNote] = useState('');
  const [customQuantity, setCustomizingQuantity] = useState(1);
  const [editingCartIndex, setEditingCartIndex] = useState<number | null>(null);
  const [upsellRecommendations, setUpsellRecommendations] = useState<string[]>([]);
  const [loadingUpsell, setLoadingUpsell] = useState(false);
  const [activeVoiceField, setActiveVoiceField] = useState<'qty_new' | 'note_new' | 'qty_edit' | 'note_edit' | null>(null);

  const setCustomQuantity = setCustomizingQuantity;
  const calculateItemTotal = (item: OrderItem) => (item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity;
  const currentTotal = useMemo(() => cart.reduce((sum, item) => sum + calculateItemTotal(item), 0), [cart]);

  const checkStockStatus = (item: MenuItem, extraQty: number = 0) => {
    if (item.inStock === false) return { inStock: false, reason: "Item is 86'd" };
    if (!inventory || inventory.length === 0 || !item.recipe) return { inStock: true };
    const inCartQty = cart.filter(c => c.id === item.id).reduce((sum, c) => sum + c.quantity, 0);
    for (const ing of item.recipe) {
        const invItem = inventory.find(i => i.id === ing.inventoryItemId);
        const totalRequired = ing.quantity * (inCartQty + extraQty);
        if (invItem && invItem.quantity < totalRequired) return { inStock: false, reason: `Low ${invItem.name}` };
    }
    return { inStock: true };
  };

  const initiateAddToCart = async (item: MenuItem) => {
    const stock = checkStockStatus(item, 1);
    if (!stock.inStock) { showToast(stock.reason, 'error'); return; }
    setCustomizingItem(item); setSelectedModifiers([]); setItemNote(''); setCustomQuantity(1); setEditingCartIndex(null); 
    setLoadingUpsell(true); setUpsellRecommendations([]);
    const availableItems = menu.filter(m => m.inStock).map(m => m.name);
    const recs = await getUpsellRecommendations(item.name, availableItems);
    setUpsellRecommendations(recs); setLoadingUpsell(false);
  };

  const addToCartDirect = (item: MenuItem, quantity: number, notes: string = '') => {
      const stock = checkStockStatus(item, quantity);
      if (!stock.inStock) { showToast(`Cannot add ${item.name}: ${stock.reason}`, 'error'); return; }
      const idx = cart.findIndex(c => c.id === item.id && (c.notes || '') === notes && (!c.modifiers || c.modifiers.length === 0));
      if (idx > -1) {
          setCart(prev => {
              const newCart = [...prev];
              newCart[idx] = { ...newCart[idx], quantity: newCart[idx].quantity + quantity };
              return newCart;
          });
      } else { setCart(prev => [...prev, { ...item, quantity, modifiers: [], notes }]); }
  };

  const confirmAddToCart = () => {
    if (customizingItem) {
      const idx = cart.findIndex(item => {
          const sameId = item.id === customizingItem.id;
          const sameNotes = (item.notes || '') === (itemNote || '');
          const sameModifiers = JSON.stringify([...(item.modifiers || [])].sort((a,b)=>a.name.localeCompare(b.name))) === JSON.stringify([...selectedModifiers].sort((a,b)=>a.name.localeCompare(b.name)));
          return sameId && sameNotes && sameModifiers;
      });
      if (idx > -1) {
          setCart(prev => {
              const newCart = [...prev];
              newCart[idx] = { ...newCart[idx], quantity: newCart[idx].quantity + customQuantity };
              return newCart;
          });
      } else { setCart(prev => [...prev, { ...customizingItem, quantity: customQuantity, modifiers: selectedModifiers, notes: itemNote }]); }
      setCustomizingItem(null);
    }
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
    if (editingCartIndex === index) setEditingCartIndex(null);
  };

  const updateCartItem = () => {
    if (editingCartIndex === null) return;
    setCart(prev => prev.map((item, idx) => idx === editingCartIndex ? { ...item, quantity: customQuantity, notes: itemNote, modifiers: selectedModifiers } : item));
    setEditingCartIndex(null); setCustomizingItem(null);
  };

  const initiateCheckout = () => {
      if(cart.length === 0) return;
      let total = Math.round(currentTotal * (taxEnabled ? 1.05 : 1));
      setIsSubmitting(false); setTenderedAmount(0); setChangeDue(-total); setShowPaymentModal(true);
  };

  const finalizeCheckout = async () => {
    if (isSubmitting || cart.length === 0) return;
    setIsSubmitting(true);
    try {
        // ROBUSTNESS FIX: Validate selectedCustomer exists in current tenant context
        const customerObj = customers.find(c => c.id === selectedCustomer);
        const finalName = customerObj ? customerObj.name : (guestName || 'Guest');
        // Only pass customerId if we actually found the object, otherwise it's a guest order
        const validCustomerId = customerObj ? selectedCustomer : undefined;

        const newOrder = await addOrder(cart, finalName, paymentMethod, orderType, selectedTable, validCustomerId, tenderedAmount, changeDue, orderSource, discount);
        if (newOrder) {
            setLastPlacedOrder(newOrder); 
            setShowPaymentModal(false); 
            setShowSuccessModal(true);
            showToast("Order placed successfully!", "success");
            
            // Clear Persistence on Success
            localStorage.removeItem('verve_cart');
            
            // Only clear cart on success
            setTimeout(() => { setCart([]); setGuestName(''); setSelectedCustomer(''); setSelectedTable(''); setOrderType('dine-in'); setDiscount(undefined); }, 300); 
        }
    } catch (e: any) { 
        console.error("Checkout Error:", e);
        // Display specific RPC error messages (e.g. "Insufficient Stock")
        showToast(e.message || "Checkout Failed. Please try again.", 'error'); 
        // Cart is NOT cleared, allowing user to fix the issue
    } finally { setIsSubmitting(false); }
  };

  const isHnt = currentTenant?.id === 'hnt';
  const categoriesToShow = isHnt ? (activeBrand === 'hnt' ? ['coffee', 'tea', 'pastry', 'food', 'chinese', 'pizza', 'burger', 'chaat', 'tobacco', 'beverage'] : ['meal-box']) : null;
  const filteredMenu = useMemo(() => menu.filter(item => {
      if (categoriesToShow && !categoriesToShow.includes(item.category)) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      return item.name.toLowerCase().includes(searchTerm.toLowerCase());
  }), [menu, categoriesToShow, selectedCategory, searchTerm]);

  return {
    cart, menu: filteredMenu, categories: Array.from(new Set(menu.filter(i => categoriesToShow ? categoriesToShow.includes(i.category) : true).map(i => i.category))),
    customers, currentTenant, isHnt, activeBrand, lastPlacedOrder, upsellRecommendations, loadingUpsell, currentTotal,
    selectedCategory, searchTerm, customizingItem, showSuccessModal, showPaymentModal, showTableModal, editingCartIndex,
    activeVoiceField, selectedCustomer, guestName, paymentMethod, customQuantity, itemNote, selectedModifiers,
    tenderedAmount, changeDue, orderType, orderSource, selectedTable, discount, isSubmitting, taxEnabled,
    setSelectedCategory, setSearchTerm, setActiveBrand, setCustomizingItem, setShowSuccessModal, setShowPaymentModal,
    setShowTableModal, setEditingCartIndex, setSelectedCustomer, setGuestName, setPaymentMethod, setCustomQuantity,
    setItemNote, setSelectedModifiers, setActiveVoiceField, setTenderedAmount, setChangeDue, setOrderType, setOrderSource,
    setSelectedTable, setDiscount, setTaxEnabled,
    initiateAddToCart, addToCartDirect, confirmAddToCart, removeFromCart, updateCartItem, initiateCheckout, finalizeCheckout,
    checkStockStatus, calculateItemTotal, getAvailableStock: (i: MenuItem) => 999
  };
};
