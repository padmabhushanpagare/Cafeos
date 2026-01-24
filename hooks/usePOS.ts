
import { useState, useRef, useEffect, useMemo } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { getUpsellRecommendations } from '../services/geminiService.ts';
import { MenuItem, Modifier, OrderItem, PaymentMethod, Order, OrderType, OrderSource } from '../types.ts';

// Helper to validate UUIDs
const isValidUUID = (id: string) => {
    const regex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return regex.test(id);
};

export const usePOS = () => {
  const { menu, addOrder, customers, currentTenant, inventory, taxEnabled, setTaxEnabled, showToast } = useCafe();
  
  const [cart, setCart] = useState<OrderItem[]>(() => {
      try {
          const saved = localStorage.getItem('verve_cart');
          if (!saved) return [];
          const parsed = JSON.parse(saved) as OrderItem[];
          
          // STRICT SANITIZATION: Remove items with non-UUID ids (legacy custom items)
          const cleanCart = parsed.filter(item => {
              if (!isValidUUID(item.id)) {
                  console.warn(`[POS] Removing corrupt item from cart: ${item.id}`);
                  return false;
              }
              return true;
          });
          
          return cleanCart;
      } catch (e) {
          console.error("Failed to parse cart", e);
          localStorage.removeItem('verve_cart');
          return [];
      }
  });

  useEffect(() => {
      if (menu.length > 0 && cart.length > 0) {
          let hasDiscrepancy = false;
          const validatedCart = cart.map(cartItem => {
              // Skip price check for custom items (which might not be in menu array)
              const menuItem = menu.find(m => m.id === cartItem.id);
              if (menuItem && menuItem.price !== cartItem.price) {
                  hasDiscrepancy = true;
                  return { ...cartItem, price: menuItem.price };
              }
              return cartItem;
          });

          if (hasDiscrepancy) {
              console.warn("Security Alert: Cart prices synced with latest menu.");
              setCart(validatedCart);
          }
      }
  }, [menu]);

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
  const [discount, setDiscount] = useState<{ type: 'percent' | 'fixed', value: number, reason?: string } | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
  // --- GENERIC SUB-OUTLET LOGIC ---
  const hasSubOutlets = currentTenant?.subOutlets && currentTenant.subOutlets.length > 0;
  
  const [activeOutletId, setActiveOutletIdState] = useState<string>(() => {
      if (!hasSubOutlets) return 'main';
      const stored = localStorage.getItem('verve_active_outlet');
      if (stored && currentTenant?.subOutlets?.find(o => o.id === stored)) return stored;
      return currentTenant?.subOutlets?.[0].id || 'main';
  });

  const setActiveOutletId = (id: string) => {
      setActiveOutletIdState(id);
      localStorage.setItem('verve_active_outlet', id);
  };

  const activeOutlet = hasSubOutlets ? currentTenant?.subOutlets?.find(o => o.id === activeOutletId) : null;

  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Modifier[]>([]);
  const [itemNote, setItemNote] = useState('');
  const [customQuantity, setCustomizingQuantity] = useState(1);
  const [editingCartIndex, setEditingCartIndex] = useState<number | null>(null);
  const [upsellRecommendations, setUpsellRecommendations] = useState<string[]>([]);
  const [loadingUpsell, setLoadingUpsell] = useState(false);
  const [activeVoiceField, setActiveVoiceField] = useState<'qty_new' | 'note_new' | 'qty_edit' | 'note_edit' | null>(null);

  const calculateItemTotal = (item: OrderItem) => (item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity;
  const currentTotal = useMemo(() => cart.reduce((sum, item) => sum + calculateItemTotal(item), 0), [cart]);

  // --- GLOBAL INVENTORY AGGREGATION ---
  const checkStockStatus = (item: MenuItem, extraQty: number = 0, modifiers: Modifier[] = []) => {
    if (item.inStock === false) return { inStock: false, reason: "Item is 86'd" };
    if (!inventory || inventory.length === 0) return { inStock: true };
    if ((!item.recipe || item.recipe.length === 0) && modifiers.length === 0) return { inStock: true };

    const usageMap = new Map<string, number>();
    const addToUsage = (invId: string, qty: number) => {
        const current = usageMap.get(invId) || 0;
        usageMap.set(invId, current + qty);
    };

    cart.forEach(cartItem => {
        cartItem.recipe?.forEach(ing => addToUsage(ing.inventoryItemId, ing.quantity * cartItem.quantity));
        cartItem.modifiers?.forEach(mod => mod.recipe?.forEach(ing => addToUsage(ing.inventoryItemId, ing.quantity * cartItem.quantity)));
    });

    item.recipe?.forEach(ing => addToUsage(ing.inventoryItemId, ing.quantity * extraQty));
    modifiers.forEach(mod => {
        mod.recipe?.forEach(ing => addToUsage(ing.inventoryItemId, ing.quantity * extraQty));
    });

    for (const [invId, totalNeeded] of usageMap.entries()) {
        const invItem = inventory.find(i => i.id === invId);
        if (invItem && invItem.quantity < (totalNeeded - 0.001)) {
            return { 
                inStock: false, 
                reason: `Low ${invItem.name}: Need ${totalNeeded.toFixed(1)}${invItem.unit}, Have ${invItem.quantity.toFixed(1)}${invItem.unit}` 
            };
        }
    }
    
    return { inStock: true };
  };

  const initiateAddToCart = async (item: MenuItem) => {
    const stock = checkStockStatus(item, 1);
    if (!stock.inStock) { showToast(stock.reason, 'error'); return; }
    setCustomizingItem(item); setSelectedModifiers([]); setItemNote(''); setCustomizingQuantity(1); setEditingCartIndex(null); 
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
      const stock = checkStockStatus(customizingItem, customQuantity, selectedModifiers);
      if (!stock.inStock) { showToast(stock.reason, 'error'); return; }

      const idx = cart.findIndex(item => {
          const sameId = item.id === customizingItem.id;
          const sameNotes = (item.notes || '') === (itemNote || '');
          const sameModifiers = JSON.stringify([...(item.modifiers || [])].sort((a,b)=>a.name.localeCompare(b.name))) === JSON.stringify([...selectedModifiers].sort((a,b)=>a.name.localeCompare(b.name)));
          return sameId && sameNotes && sameModifiers;
      });
      if (idx > -1 && editingCartIndex !== idx) {
          setCart(prev => {
              const newCart = [...prev];
              newCart[idx] = { ...newCart[idx], quantity: newCart[idx].quantity + customQuantity };
              if (editingCartIndex !== null) return newCart.filter((_, i) => i !== editingCartIndex);
              return newCart;
          });
      } else if (editingCartIndex !== null) {
          setCart(prev => prev.map((item, i) => i === editingCartIndex ? { ...customizingItem, quantity: customQuantity, modifiers: selectedModifiers, notes: itemNote } : item));
      } else { 
          setCart(prev => [...prev, { ...customizingItem, quantity: customQuantity, modifiers: selectedModifiers, notes: itemNote }]); 
      }
      setCustomizingItem(null); setEditingCartIndex(null);
    }
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
    if (editingCartIndex === index) setEditingCartIndex(null);
  };

  const updateQuantity = (index: number, newQty: number) => {
      setCart(prev => {
          const newCart = [...prev];
          const item = newCart[index];
          const qty = parseInt(String(newQty), 10);
          
          if (isNaN(qty) || qty <= 0) return prev.filter((_, i) => i !== index);
          
          if (qty > item.quantity) {
              const delta = qty - item.quantity;
              const stock = checkStockStatus(item, delta, item.modifiers || []);
              if (!stock.inStock) {
                  showToast(stock.reason, 'error');
                  return prev;
              }
          }
          
          newCart[index] = { ...item, quantity: qty };
          return newCart;
      });
  };

  const initiateCheckout = () => {
      if(cart.length === 0) return;
      // Pre-calculate discount if loyalty is active logic (optional)
      let total = currentTotal;
      if (discount) {
          total = discount.type === 'percent' ? total * (1 - discount.value/100) : Math.max(0, total - discount.value);
      }
      let final = Math.round(total * (taxEnabled ? 1.05 : 1));
      
      setIsSubmitting(false); setTenderedAmount(0); setChangeDue(-final); setShowPaymentModal(true);
  };

  const finalizeCheckout = async () => {
    if (isSubmitting || cart.length === 0) return;
    setIsSubmitting(true);
    try {
        const customerObj = customers.find(c => c.id === selectedCustomer);
        const finalName = customerObj ? customerObj.name : (guestName || 'Guest');
        const validCustomerId = customerObj ? selectedCustomer : undefined;

        const newOrder = await addOrder(cart, finalName, paymentMethod, orderType, selectedTable, validCustomerId, tenderedAmount, changeDue, orderSource, discount);
        if (newOrder) {
            setLastPlacedOrder(newOrder); 
            setShowPaymentModal(false); 
            setShowSuccessModal(true);
            showToast("Order placed successfully!", "success");
            localStorage.removeItem('verve_cart');
            setTimeout(() => { setCart([]); setGuestName(''); setSelectedCustomer(''); setSelectedTable(''); setOrderType('dine-in'); setDiscount(undefined); }, 300); 
        }
    } catch (e: any) { 
        console.error("Checkout Error:", e);
        showToast(e.message || "Checkout Failed. Please try again.", 'error'); 
    } finally { setIsSubmitting(false); }
  };

  // FILTER MENU BY OUTLET ID (STRICT MODE)
  const filteredMenu = useMemo(() => {
      // Logic:
      // 1. activeOutletId is 'main' -> Show items where outletId is 'main' OR outletId is null (Global)
      // 2. activeOutletId is 'uuid' -> Show items where outletId is 'uuid' OR outletId is null (Global)
      
      if (activeOutletId === 'main') {
          return menu.filter(item => item.outletId === 'main' || !item.outletId);
      } else {
          return menu.filter(item => item.outletId === activeOutletId || !item.outletId);
      }
  }, [menu, activeOutletId]);

  const finalMenu = useMemo(() => {
      return filteredMenu.filter(item => {
          if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
          return item.name.toLowerCase().includes(searchTerm.toLowerCase());
      });
  }, [filteredMenu, selectedCategory, searchTerm]);

  // Derive categories from the filtered menu to avoid showing empty categories
  const availableCategories = Array.from(new Set(filteredMenu.map(i => i.category)));

  return {
    cart, menu: finalMenu, categories: availableCategories,
    customers, currentTenant, hasSubOutlets, activeOutletId, activeOutlet, lastPlacedOrder, upsellRecommendations, loadingUpsell, currentTotal,
    selectedCategory, searchTerm, customizingItem, showSuccessModal, showPaymentModal, showTableModal, editingCartIndex,
    activeVoiceField, selectedCustomer, guestName, paymentMethod, customQuantity, itemNote, selectedModifiers,
    tenderedAmount, changeDue, orderType, orderSource, selectedTable, discount, isSubmitting, taxEnabled,
    setSelectedCategory, setSearchTerm, setActiveOutletId, setCustomizingItem, setShowSuccessModal, setShowPaymentModal,
    setShowTableModal, setEditingCartIndex, setSelectedCustomer, setGuestName, setPaymentMethod, setCustomizingQuantity,
    setItemNote, setSelectedModifiers, setActiveVoiceField, setTenderedAmount, setChangeDue, setOrderType, setOrderSource,
    setSelectedTable, setDiscount, setTaxEnabled,
    initiateAddToCart, addToCartDirect, confirmAddToCart, removeFromCart, initiateCheckout, finalizeCheckout,
    checkStockStatus, calculateItemTotal, getAvailableStock: (i: MenuItem) => 999, updateQuantity
  };
};
