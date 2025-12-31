
import { useState, useRef, useEffect, useMemo } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { getUpsellRecommendations } from '../services/geminiService.ts';
import { MenuItem, Modifier, OrderItem, PaymentMethod, Order, OrderType, OrderSource } from '../types.ts';

export const usePOS = () => {
  const { menu, addOrder, customers, currentTenant, inventory, taxEnabled, setTaxEnabled, showToast } = useCafe();
  
  const [cart, setCart] = useState<OrderItem[]>(() => {
      try {
          const saved = localStorage.getItem('verve_cart');
          if (!saved) return [];
          return JSON.parse(saved) as OrderItem[];
      } catch (e) {
          return [];
      }
  });

  useEffect(() => {
      if (menu.length > 0 && cart.length > 0) {
          let hasDiscrepancy = false;
          const validatedCart = cart.map(cartItem => {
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
  const [discount, setDiscount] = useState<{ type: 'percent' | 'fixed', value: number } | undefined>(undefined);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  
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

  const calculateItemTotal = (item: OrderItem) => (item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity;
  const currentTotal = useMemo(() => cart.reduce((sum, item) => sum + calculateItemTotal(item), 0), [cart]);

  // --- INVENTORY LOGIC FIXED ---
  // Aggregates usage across the ENTIRE cart to catch shared ingredient overages (e.g. Milk used in 3 diff coffees)
  const checkStockStatus = (item: MenuItem, extraQty: number = 0) => {
    if (item.inStock === false) return { inStock: false, reason: "Item is 86'd" };
    
    // If no recipe or no inventory loaded, bypass check
    if (!inventory || inventory.length === 0) return { inStock: true };
    if (!item.recipe || item.recipe.length === 0) return { inStock: true };

    for (const ing of item.recipe) {
        const invItem = inventory.find(i => i.id === ing.inventoryItemId);
        if (!invItem) continue; // Skip if ingredient not found in tracking

        // 1. Calculate total current usage of this ingredient in the cart
        let totalUsedInCart = 0;
        
        cart.forEach(cartItem => {
            // A. Base Item Recipe
            if (cartItem.recipe) {
                const recipeMatch = cartItem.recipe.find(r => r.inventoryItemId === ing.inventoryItemId);
                if (recipeMatch) {
                    totalUsedInCart += (recipeMatch.quantity * cartItem.quantity);
                }
            }
            // B. Modifiers Recipe (e.g. Extra Cheese)
            if (cartItem.modifiers) {
                cartItem.modifiers.forEach(mod => {
                    if (mod.recipe) {
                        const modMatch = mod.recipe.find(r => r.inventoryItemId === ing.inventoryItemId);
                        if (modMatch) {
                            totalUsedInCart += (modMatch.quantity * cartItem.quantity);
                        }
                    }
                });
            }
        });

        // 2. Add the NEW requirement
        const requiredForNewAction = ing.quantity * extraQty;
        const totalProjected = totalUsedInCart + requiredForNewAction;

        // 3. Compare with Available Stock (with slight float tolerance)
        if (totalProjected > (invItem.quantity + 0.001)) {
            return { 
                inStock: false, 
                reason: `Low ${invItem.name}: Need ${totalProjected.toFixed(1)}${invItem.unit}, Have ${invItem.quantity.toFixed(1)}${invItem.unit}` 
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
      const idx = cart.findIndex(item => {
          const sameId = item.id === customizingItem.id;
          const sameNotes = (item.notes || '') === (itemNote || '');
          const sameModifiers = JSON.stringify([...(item.modifiers || [])].sort((a,b)=>a.name.localeCompare(b.name))) === JSON.stringify([...selectedModifiers].sort((a,b)=>a.name.localeCompare(b.name)));
          return sameId && sameNotes && sameModifiers;
      });
      if (idx > -1 && editingCartIndex !== idx) {
          // Merge with existing item if essentially same, but prevent self-merge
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
          
          if (isNaN(qty) || qty <= 0) {
              return prev.filter((_, i) => i !== index);
          }
          
          // Check stock with delta (New Total - Current Total)
          // Because checkStockStatus adds 'extraQty' to 'currentCartUsage',
          // we need to calculate how much *more* we are adding.
          if (qty > item.quantity) {
              const delta = qty - item.quantity;
              const stock = checkStockStatus(item, delta);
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
      let total = Math.round(currentTotal * (taxEnabled ? 1.05 : 1));
      setIsSubmitting(false); setTenderedAmount(0); setChangeDue(-total); setShowPaymentModal(true);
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
    setShowTableModal, setEditingCartIndex, setSelectedCustomer, setGuestName, setPaymentMethod, setCustomizingQuantity,
    setItemNote, setSelectedModifiers, setActiveVoiceField, setTenderedAmount, setChangeDue, setOrderType, setOrderSource,
    setSelectedTable, setDiscount, setTaxEnabled,
    initiateAddToCart, addToCartDirect, confirmAddToCart, removeFromCart, initiateCheckout, finalizeCheckout,
    checkStockStatus, calculateItemTotal, getAvailableStock: (i: MenuItem) => 999, updateQuantity
  };
};
