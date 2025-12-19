
import { useState, useRef, useEffect, useMemo } from 'react';
import { useCafe } from '../context/CafeContext';
import { getUpsellRecommendations } from '../services/geminiService';
import { MenuItem, Modifier, OrderItem, PaymentMethod, Order, OrderType, OrderSource } from '../types';

export const usePOS = () => {
  const { menu, addOrder, customers, currentTenant, inventory, taxEnabled, setTaxEnabled } = useCafe();
  
  // Cart & Order State
  const [cart, setCart] = useState<OrderItem[]>([]);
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
  
  // Submission Lock
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filtering State
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeBrand, setActiveBrand] = useState<'hnt' | 'mmb'>('hnt');

  // Customization State
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [selectedModifiers, setSelectedModifiers] = useState<Modifier[]>([]);
  const [itemNote, setItemNote] = useState('');
  const [customQuantity, setCustomizingQuantity] = useState(1);
  
  // Edit Cart State
  const [editingCartIndex, setEditingCartIndex] = useState<number | null>(null);
  
  // AI & Voice State
  const [upsellRecommendations, setUpsellRecommendations] = useState<string[]>([]);
  const [loadingUpsell, setLoadingUpsell] = useState(false);
  const [activeVoiceField, setActiveVoiceField] = useState<'qty_new' | 'note_new' | 'qty_edit' | 'note_edit' | null>(null);

  const setCustomQuantity = setCustomizingQuantity;

  // --- HELPERS ---
  const calculateItemTotal = (item: OrderItem) => (item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity;
  const currentTotal = useMemo(() => cart.reduce((sum, item) => sum + calculateItemTotal(item), 0), [cart]);

  // --- ACTIONS ---

  const getAvailableStock = (item: MenuItem): number => {
      if (item.inStock === false) return 0;
      if (!item.recipe || item.recipe.length === 0) return 999; 
      if (!inventory || inventory.length === 0) return 999; 

      let maxPossible = 9999;

      for (const ing of item.recipe) {
          const invItem = inventory.find(i => i.id === ing.inventoryItemId);
          if (!invItem || invItem.quantity <= 0) {
              return 0;
          }
          const possible = Math.floor(invItem.quantity / ing.quantity);
          if (possible < maxPossible) {
              maxPossible = possible;
          }
      }
      return maxPossible;
  };

  const checkStockStatus = (item: MenuItem, extraQty: number = 0) => {
    if (item.inStock === false) {
        return { inStock: false, reason: "Item is 86'd (Marked Sold Out)" };
    }

    if (!inventory || inventory.length === 0) return { inStock: true };
    if (!item.recipe) return { inStock: true };
    
    const inCartQty = cart
        .filter(c => c.id === item.id)
        .reduce((sum, c) => sum + c.quantity, 0);

    for (const ing of item.recipe) {
        const invItem = inventory.find(i => i.id === ing.inventoryItemId);
        const totalRequired = ing.quantity * (inCartQty + extraQty);

        if (invItem && invItem.quantity < totalRequired) {
            return { inStock: false, reason: `Low ${invItem.name} (${invItem.quantity} avail)` };
        }
    }
    return { inStock: true };
  };

  const initiateAddToCart = async (item: MenuItem) => {
    const stock = checkStockStatus(item, 1);
    if (!stock.inStock) {
        alert(stock.reason);
        return;
    }
    setCustomizingItem(item);
    setSelectedModifiers([]);
    setItemNote('');
    setCustomQuantity(1);
    setEditingCartIndex(null); 
    
    setLoadingUpsell(true);
    setUpsellRecommendations([]);
    
    const availableItems = menu.filter(m => m.inStock).map(m => m.name);
    const recs = await getUpsellRecommendations(item.name, availableItems);
    
    setUpsellRecommendations(recs);
    setLoadingUpsell(false);
  };

  const addToCartDirect = (item: MenuItem, quantity: number, notes: string = '') => {
      const stock = checkStockStatus(item, quantity);
      if (!stock.inStock) {
          alert(`Cannot add ${item.name}: ${stock.reason}`);
          return;
      }
      
      const existingItemIndex = cart.findIndex(c => c.id === item.id && (c.notes || '') === notes && (!c.modifiers || c.modifiers.length === 0));
      
      if (existingItemIndex > -1) {
          setCart(prev => {
              const newCart = [...prev];
              newCart[existingItemIndex] = {
                  ...newCart[existingItemIndex],
                  quantity: newCart[existingItemIndex].quantity + quantity
              };
              return newCart;
          });
      } else {
          setCart(prev => [...prev, { ...item, quantity, modifiers: [], notes }]);
      }
  };

  const confirmAddToCart = () => {
    if (customizingItem) {
      const existingItemIndex = cart.findIndex(item => {
          const sameId = item.id === customizingItem.id;
          const sameNotes = (item.notes || '') === (itemNote || '');
          const itemMods = [...(item.modifiers || [])].sort((a,b) => a.name.localeCompare(b.name));
          const newMods = [...selectedModifiers].sort((a,b) => a.name.localeCompare(b.name));
          const sameModifiers = JSON.stringify(itemMods) === JSON.stringify(newMods);
          return sameId && sameNotes && sameModifiers;
      });

      if (existingItemIndex > -1) {
          setCart(prev => {
              const newCart = [...prev];
              newCart[existingItemIndex] = {
                  ...newCart[existingItemIndex],
                  quantity: newCart[existingItemIndex].quantity + customQuantity
              };
              return newCart;
          });
      } else {
          setCart(prev => [...prev, { ...customizingItem, quantity: customQuantity, modifiers: selectedModifiers, notes: itemNote }]);
      }
      setCustomizingItem(null);
    }
  };

  const removeFromCart = (index: number) => {
    setCart(prev => prev.filter((_, i) => i !== index));
    if (editingCartIndex === index) setEditingCartIndex(null);
  };

  const updateCartItem = () => {
    if (editingCartIndex === null) return;
    setCart(prev => prev.map((item, idx) => idx === editingCartIndex ? { 
        ...item, 
        quantity: customQuantity, 
        notes: itemNote,
        modifiers: selectedModifiers
    } : item));
    setEditingCartIndex(null);
    setCustomizingItem(null);
  };

  const initiateCheckout = () => {
      if(cart.length === 0) return;
      
      let initialTotal = cart.reduce((sum, item) => sum + calculateItemTotal(item), 0);
      if (taxEnabled) {
          initialTotal += initialTotal * 0.05;
      }
      initialTotal = Math.round(initialTotal);

      setIsSubmitting(false);
      setShowSuccessModal(false); 
      setTenderedAmount(0);
      setChangeDue(-initialTotal); 
      setShowPaymentModal(true);
  };

  useEffect(() => {
      if (!showPaymentModal) return;

      let finalTotal = currentTotal;
      if (discount) {
          if (discount.type === 'percent') {
              finalTotal = currentTotal * (1 - discount.value / 100);
          } else {
              finalTotal = Math.max(0, currentTotal - discount.value);
          }
      }
      if (taxEnabled) {
          finalTotal += finalTotal * 0.05;
      }
      finalTotal = Math.round(finalTotal);
      
      const newChange = tenderedAmount - finalTotal;
      if (changeDue !== newChange) {
          setChangeDue(newChange);
      }
  }, [tenderedAmount, currentTotal, discount, taxEnabled, showPaymentModal]);


  const finalizeCheckout = async () => {
    if (isSubmitting) return;
    if (cart.length === 0) return;
    
    setIsSubmitting(true);

    try {
        const customerObj = customers.find(c => c.id === selectedCustomer);
        const finalName = customerObj ? customerObj.name : (guestName || 'Guest');
        
        const orderItems = [...cart];
        const total = orderItems.reduce((sum, item) => sum + ((item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity), 0);
        
        let finalTotal = total;
        if (discount) {
            if (discount.type === 'percent') {
                finalTotal = total * (1 - discount.value / 100);
            } else {
                finalTotal = Math.max(0, total - discount.value);
            }
        }
        
        const tax = taxEnabled ? finalTotal * 0.05 : 0;
        const grandTotal = Math.round(finalTotal + tax);

        const newOrder = await addOrder(
            orderItems, 
            finalName, 
            paymentMethod, 
            orderType, 
            selectedTable, 
            selectedCustomer, 
            tenderedAmount, 
            changeDue, 
            orderSource, 
            discount
        );
        
        if (newOrder) {
            setLastPlacedOrder(newOrder);
            setShowPaymentModal(false);
            setShowSuccessModal(true);
            setTimeout(() => {
                setCart([]);
                setGuestName('');
                setSelectedCustomer('');
                setSelectedTable('');
                setOrderType('dine-in');
                setOrderSource('direct');
                setDiscount(undefined);
            }, 300); 
        } else {
            alert("Checkout processing failed. Please check network/inventory.");
        }

    } catch (e: any) {
        alert(`Checkout Failed: ${e.message || 'Unknown Error'}`);
    } finally {
        setIsSubmitting(false);
    }
  };

  const isHnt = currentTenant?.id === 'hnt';
  
  const categoriesToShow = useMemo(() => {
    return isHnt
      ? (activeBrand === 'hnt' 
          ? ['coffee', 'tea', 'pastry', 'food', 'chinese', 'pizza', 'burger', 'chaat', 'tobacco', 'beverage']
          : ['meal-box'])
      : null;
  }, [isHnt, activeBrand]);

  const filteredMenu = useMemo(() => {
    return menu.filter(item => {
      if (categoriesToShow && !categoriesToShow.includes(item.category)) return false;
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      return item.name.toLowerCase().includes(searchTerm.toLowerCase());
    });
  }, [menu, categoriesToShow, selectedCategory, searchTerm]);
  
  const categories = useMemo(() => {
    return Array.from(new Set(menu.filter(item => categoriesToShow ? categoriesToShow.includes(item.category) : true).map(i => i.category))) as string[];
  }, [menu, categoriesToShow]);

  useEffect(() => {
    setSelectedCategory('all');
  }, [activeBrand]);

  return {
    cart,
    menu: filteredMenu,
    categories,
    customers,
    currentTenant,
    isHnt,
    activeBrand,
    lastPlacedOrder,
    upsellRecommendations,
    loadingUpsell,
    currentTotal,
    
    selectedCategory,
    searchTerm,
    customizingItem,
    showSuccessModal,
    showPaymentModal,
    showTableModal,
    editingCartIndex,
    activeVoiceField,
    selectedCustomer,
    guestName,
    paymentMethod,
    customQuantity,
    itemNote,
    selectedModifiers,
    tenderedAmount,
    changeDue,
    orderType,
    orderSource,
    selectedTable,
    discount,
    isSubmitting,
    taxEnabled,

    setSelectedCategory,
    setSearchTerm,
    setActiveBrand,
    setCustomizingItem,
    setShowSuccessModal,
    setShowPaymentModal,
    setShowTableModal,
    setEditingCartIndex,
    setSelectedCustomer,
    setGuestName,
    setPaymentMethod,
    setCustomQuantity,
    setItemNote,
    setSelectedModifiers,
    setActiveVoiceField,
    setTenderedAmount,
    setChangeDue,
    setOrderType,
    setOrderSource,
    setSelectedTable,
    setDiscount,
    setTaxEnabled,

    initiateAddToCart,
    addToCartDirect,
    confirmAddToCart,
    removeFromCart,
    updateCartItem,
    initiateCheckout,
    finalizeCheckout,
    checkStockStatus,
    calculateItemTotal,
    getAvailableStock
  };
};
