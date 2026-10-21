
import React, { useState, useRef, useMemo, useEffect } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { generateDailySpecial, parseMenuImage } from '../services/geminiService.ts';
import { supabase } from '../services/supabase.ts';
import { PageLayout } from '../components/PageLayout.tsx';
import { Sparkles, Plus, Trash2, Wand2, X, Image as ImageIcon, Search, ChefHat, ArrowRight, Edit3, CheckCircle2, ScanLine, QrCode, Loader2, Upload, Calculator, Copy, Layers, List, Link, MoreVertical, TrendingUp, AlertCircle, Save, Store, UtensilsCrossed, Tag, Globe } from 'lucide-react';
import { MenuItem, ModifierGroup, ModifierOption } from '../types.ts';
import { MenuItemModal } from '../components/menu/MenuItemModal.tsx';

const THEME_STYLES = {
    emerald: { text: 'text-emerald-600', bg: 'bg-emerald-600', shadow: 'shadow-emerald-500/30', gradient: 'from-emerald-600 to-emerald-500', border: 'border-emerald-200' },
    rose: { text: 'text-rose-600', bg: 'bg-rose-600', shadow: 'shadow-rose-500/30', gradient: 'from-rose-600 to-rose-500', border: 'border-rose-200' },
    orange: { text: 'text-orange-600', bg: 'bg-orange-600', shadow: 'shadow-orange-500/30', gradient: 'from-orange-600 to-orange-500', border: 'border-orange-200' },
    blue: { text: 'text-blue-600', bg: 'bg-blue-600', shadow: 'shadow-blue-500/30', gradient: 'from-blue-600 to-blue-500', border: 'border-blue-200' },
    indigo: { text: 'text-indigo-600', bg: 'bg-indigo-600', shadow: 'shadow-indigo-500/30', gradient: 'from-indigo-600 to-indigo-500', border: 'border-indigo-200' }
};

export const MenuManager: React.FC = () => {
  const { menu, inventory, addMenuItem, editMenuItem, removeMenuItem, currentTenant, showToast, refreshData } = useCafe();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [isGlobalQrModalOpen, setIsGlobalQrModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedItems, setScannedItems] = useState<Partial<MenuItem>[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Outlet State initialized from local storage
  const [activeOutletId, setActiveOutletId] = useState<string>(() => {
      return localStorage.getItem('verve_menu_outlet') || 'main';
  });

  useEffect(() => {
      localStorage.setItem('verve_menu_outlet', activeOutletId);
  }, [activeOutletId]);

  // Safety: If activeOutletId is not found in tenant config (e.g. after refresh if config lost), revert to main
  useEffect(() => {
      if (currentTenant && activeOutletId !== 'main') {
          const exists = currentTenant.subOutlets?.find(o => o.id === activeOutletId);
          if (!exists) setActiveOutletId('main');
      }
  }, [currentTenant, activeOutletId]);

  // Item Form State
  const [editingItem, setEditingItem] = useState<Partial<MenuItem> | undefined>(undefined);
  
  // --- FILTER LOGIC ---
  const activeOutlet = useMemo(() => {
      return currentTenant?.subOutlets?.find(o => o.id === activeOutletId);
  }, [currentTenant, activeOutletId]);

  const filteredMenu = useMemo(() => {
      // Main Tab: Show items explicitly for 'main' OR Global items (null)
      if (activeOutletId === 'main') {
          return menu.filter(item => item.outletId === 'main' || !item.outletId);
      }
      
      // Outlet Tab: Show ONLY items explicitly assigned to this outlet
      // We do NOT show global items here to keep the list clean for editing
      return menu.filter(item => item.outletId === activeOutletId);
  }, [menu, activeOutletId]);

  const handleGenerateSpecial = async () => { 
      showToast("Generating Special...", "info");
      const special = await generateDailySpecial(); 
      setEditingItem({ 
          name: special.name, 
          description: special.description, 
          price: special.price, 
          category: (activeOutlet?.categories?.[0] || 'coffee') as any, 
          outletId: activeOutletId, // Auto-assign to current context ('main' or uuid)
          image: `https://picsum.photos/200/200?random=${Math.random()}`, 
          recipe: [], 
          modifierGroups: [] 
      }); 
      setIsModalOpen(true); 
  };
  
  const handleScanMenu = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      setIsScanning(true);
      showToast("Uploading & Analyzing Menu...", "info");

      const reader = new FileReader();
      reader.onloadend = async () => {
          try {
              const base64 = reader.result as string;
              const items = await parseMenuImage(base64);
              if (!items || items.length === 0) throw new Error("AI could not identify any menu items.");

              setScannedItems(items.map(i => ({ 
                  ...i, 
                  inStock: true, 
                  image: 'https://placehold.co/200x200?text=Menu+Scan',
                  outletId: activeOutletId // Auto-assign to current context
              })));
              showToast(`Successfully recognized ${items.length} items!`, 'success');
          } catch (error: any) {
              showToast(error.message || "Unknown scanning error", 'error');
          } finally {
              setIsScanning(false);
              if (fileInputRef.current) fileInputRef.current.value = '';
          }
      };
      reader.readAsDataURL(file);
  };
  
  const handleImportScanned = async () => { 
      if(!currentTenant) return; 
      showToast(`Importing ${scannedItems.length} items...`, 'info');
      try {
          const dbItems = scannedItems.map(item => ({
              id: crypto.randomUUID(),
              tenant_id: currentTenant.id,
              outlet_id: item.outletId || 'main', // Default to 'main' if undefined, never null for scanned unless explicit
              name: item.name || 'Unknown Item',
              description: item.description || '',
              price: Number(item.price) || 0,
              category: item.category || 'food', 
              in_stock: true,
              image: item.image || null,
              modifier_groups: item.modifierGroups || []
          }));
          const { error } = await supabase.from('menu_items').insert(dbItems);
          if (error) throw new Error(error.message);
          showToast(`Successfully imported items!`, 'success');
          if (refreshData) await refreshData();
          setIsScanModalOpen(false); 
          setScannedItems([]); 
      } catch (e: any) {
          showToast(`Import Failed: ${e.message}`, 'error');
      }
  };

  const handleSaveItem = async (item: Partial<MenuItem>) => {
      if (!currentTenant) return;
      
      const itemData = { 
          name: item.name!, 
          description: item.description || '', 
          price: Number(item.price), 
          category: item.category as any, 
          inStock: item.inStock !== undefined ? item.inStock : true, 
          image: item.image, 
          recipe: item.recipe, 
          modifierGroups: item.modifierGroups,
          tenantId: currentTenant.id,
          // Explicit outlet ID handling. 
          // If user set to Global (null) in modal, respect it.
          // Otherwise use the value from state (which might be 'main' or uuid)
          outletId: item.outletId 
      }; 
      
      try {
          if (item.id) { 
              await editMenuItem({ ...itemData, id: item.id }); 
          } else { 
              await addMenuItem({ ...itemData, id: crypto.randomUUID() }); 
          } 
      } catch (e: any) {
          showToast(`Save Failed: ${e.message}`, 'error');
          throw e;
      }
  };

  const actions = (
      <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
        {/* OUTLET SWITCHER */}
        {currentTenant?.subOutlets && currentTenant.subOutlets.length > 0 && (
            <div className="flex items-center p-1 bg-white border border-gray-200 rounded-xl shadow-sm shrink-0 overflow-hidden mr-2">
                <button 
                    onClick={() => setActiveOutletId('main')} 
                    className={`
                        relative px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-300 ease-out whitespace-nowrap flex items-center gap-2
                        ${activeOutletId === 'main' 
                            ? 'bg-gray-900 text-white shadow-md ring-1 ring-black/5 translate-y-0' 
                            : 'text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                        }
                    `}
                >
                    <Store size={14} className={activeOutletId === 'main' ? 'text-indigo-300' : 'opacity-50'} /> 
                    <span>{currentTenant?.name || 'Main'}</span>
                </button>

                <div className="w-px h-4 bg-gray-200 mx-1"></div>

                <div className="flex items-center gap-1">
                    {currentTenant.subOutlets.map(outlet => {
                        const outletTheme = THEME_STYLES[outlet.themeColor as keyof typeof THEME_STYLES] || THEME_STYLES.orange;
                        const isActive = activeOutletId === outlet.id;
                        
                        return (
                            <button 
                                key={outlet.id} 
                                onClick={() => setActiveOutletId(outlet.id)} 
                                className={`
                                    relative px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-300 ease-out whitespace-nowrap flex items-center gap-2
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

        <button onClick={() => setIsGlobalQrModalOpen(true)} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm font-medium text-xs md:text-sm whitespace-nowrap"><QrCode size={16} /> <span className="hidden sm:inline">Menu QR</span></button>
        <button onClick={() => setIsScanModalOpen(true)} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm font-medium text-xs md:text-sm whitespace-nowrap"><ScanLine size={16} /> <span className="hidden sm:inline">Scan Menu</span></button>
        <button onClick={handleGenerateSpecial} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl hover:shadow-lg hover:shadow-purple-500/20 transition-all font-medium text-xs md:text-sm whitespace-nowrap"><Wand2 size={16} /> AI Special</button>
        <button 
            onClick={() => { 
                const defaultCat = (activeOutlet && activeOutlet.categories.length > 0) ? activeOutlet.categories[0] : 'coffee';
                // Assign to current outlet context ('main' or uuid). User can toggle Global in modal.
                setEditingItem({ category: defaultCat as any, outletId: activeOutletId }); 
                setIsModalOpen(true); 
            }} 
            className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-black transition-all shadow-lg font-medium text-xs md:text-sm whitespace-nowrap"
        >
            <Plus size={16} /> Add Item
        </button>
      </div>
  );

  // Helper to find outlet details for a given item (for Main view badges)
  const getItemOutlet = (itemOutletId?: string) => {
      if (!itemOutletId || itemOutletId === 'main') return null;
      return currentTenant?.subOutlets?.find(o => o.id === itemOutletId);
  };

  return (
    <PageLayout title="Menu Engineering" subtitle="Optimize catalog, pricing and margins" actions={actions}>
      {/* GLOBAL MENU QR MODAL */}
      {isGlobalQrModalOpen && currentTenant && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                  <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                      <h3 className="text-xl font-bold text-gray-900">Digital Menu QR</h3>
                      <button onClick={() => setIsGlobalQrModalOpen(false)} className="p-2 hover:bg-gray-100 rounded-full"><X size={20} /></button>
                  </div>
                  <div className="p-8 flex flex-col items-center justify-center bg-gray-50" id="qr-print-root">
                      <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200 mb-4">
                          <img 
                            src={`https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=${encodeURIComponent(`${window.location.origin}/menu/${currentTenant?.id}/Takeaway`)}`}
                            alt={`Digital Menu Local QR for ${currentTenant.name}`}
                            className="w-full h-full object-contain mx-auto"
                          />
                      </div>
                      <h2 className="text-2xl font-black text-gray-900 uppercase tracking-tight mb-1 text-center">Scan for Menu</h2>
                      <p className="text-[10px] text-gray-400 mt-4 text-center">{currentTenant?.name}</p>
                  </div>
                  <div className="p-6 border-t border-gray-100 bg-white">
                      <button onClick={() => {
                          window.print();
                      }} className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl shadow-lg flex items-center justify-center gap-2 hover:bg-black transition-colors">
                          <QrCode size={18} /> Print Signage
                      </button>
                  </div>
              </div>
          </div>
      )}

      {/* SCAN MODAL */}
      {isScanModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col animate-in zoom-in-95 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <div><h3 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Sparkles className="text-purple-600" /> AI Menu Scanner</h3></div>
                      <button onClick={() => { setIsScanModalOpen(false); setScannedItems([]); setIsScanning(false); }} className="p-2 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-6">
                      {isScanning ? (
                          <div className="h-64 flex flex-col items-center justify-center bg-gray-50 rounded-2xl border-2 border-gray-100 animate-pulse">
                              <Loader2 size={32} className="animate-spin text-purple-600 mb-4" />
                              <h3 className="font-bold text-gray-900">Analyzing Menu...</h3>
                          </div>
                      ) : scannedItems.length > 0 ? (
                          <div className="space-y-4">
                              <div className="flex justify-between items-center bg-green-50 p-4 rounded-xl border border-green-100">
                                  <div className="flex items-center gap-2 text-green-800 font-bold"><CheckCircle2 size={20} /><span>Found {scannedItems.length} Items</span></div>
                                  <button onClick={handleImportScanned} className="px-6 py-2 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 shadow-md">Import All</button>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {scannedItems.map((item, i) => (
                                      <div key={i} className="bg-white p-4 border border-gray-200 rounded-xl shadow-sm flex justify-between items-start">
                                          <div><h4 className="font-bold text-gray-900">{item.name}</h4><span className="text-xs bg-gray-100 px-2 py-0.5 rounded font-bold uppercase text-gray-600">{item.category}</span></div>
                                          <span className="font-black text-lg text-gray-900">₹{item.price}</span>
                                      </div>
                                  ))}
                              </div>
                          </div>
                      ) : (
                          <div className="h-64 border-2 border-dashed border-gray-300 rounded-2xl flex flex-col items-center justify-center bg-gray-50/50 hover:bg-gray-50 transition-colors cursor-pointer group" onClick={() => fileInputRef.current?.click()}>
                              <div className="w-16 h-16 bg-white text-gray-400 rounded-full flex items-center justify-center mb-4 shadow-sm border border-gray-200 group-hover:border-purple-200 group-hover:text-purple-500 transition-colors"><Upload size={32} /></div>
                              <h3 className="font-bold text-gray-700 group-hover:text-purple-700">Click to Upload Menu Image</h3>
                              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleScanMenu} />
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* EDIT MODAL */}
      <MenuItemModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        initialItem={editingItem}
        inventory={inventory}
        onSave={handleSaveItem}
        tenantId={currentTenant?.id || ''}
      />

      {/* DESKTOP TABLE VIEW */}
      <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden min-h-[400px]">
        {filteredMenu.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                <UtensilsCrossed size={48} className="opacity-20 mb-2" />
                <p className="font-medium">No items found for this selection.</p>
                {activeOutletId !== 'main' && <p className="text-xs mt-1">Switch to Main to see all items.</p>}
            </div>
        ) : (
            <table className="w-full text-left">
                <thead className="bg-gray-50 border-b border-gray-200"><tr><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Item</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Category</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Price</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Config</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider text-right">Actions</th></tr></thead>
                <tbody className="divide-y divide-gray-100">
                {filteredMenu.map(item => {
                    const itemOutlet = getItemOutlet(item.outletId);
                    const outletTheme = itemOutlet ? THEME_STYLES[itemOutlet.themeColor as keyof typeof THEME_STYLES] : null;
                    const isGlobal = !item.outletId;
                    
                    return (
                    <tr key={item.id} className="hover:bg-gray-50 group transition-colors">
                        <td className="p-5">
                            <div className="flex items-center gap-4">
                              <div className="relative w-12 h-12 flex-shrink-0 bg-gray-100 rounded-lg flex items-center justify-center overflow-hidden border border-gray-200">
                                  <UtensilsCrossed className="absolute text-gray-300 w-5 h-5" strokeWidth={1.5} />
                                  {item.image && !item.image.includes('placehold.co') && (
                                      <img src={item.image} className="absolute inset-0 w-full h-full object-cover z-10" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                                  )}
                              </div>
                                <div>
                                    <div className="font-bold text-gray-900 flex items-center gap-2">
                                        {item.name}
                                        {/* Outlet Badge for Main View */}
                                        {activeOutletId === 'main' && itemOutlet && (
                                            <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase border ${outletTheme?.bg.replace('bg-', 'text-')} bg-white ${outletTheme?.border}`}>
                                                {itemOutlet.name}
                                            </span>
                                        )}
                                        {activeOutletId === 'main' && isGlobal && (
                                            <span className="text-[9px] px-1.5 py-0.5 rounded font-bold uppercase bg-blue-50 text-blue-600 border border-blue-100 flex items-center gap-1">
                                                <Globe size={8} /> Global
                                            </span>
                                        )}
                                    </div>
                                    <div className="text-xs text-gray-500 max-w-[250px] truncate">{item.description}</div>
                                </div>
                            </div>
                        </td>
                        <td className="p-5"><span className="capitalize px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">{item.category}</span></td>
                        <td className="p-5 font-bold text-gray-900">₹{item.price.toFixed(0)}</td>
                        <td className="p-5">
                            <div className="flex gap-2">
                                {item.recipe && item.recipe.length > 0 && <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100"><ChefHat size={12} /></span>}
                                {item.modifierGroups && item.modifierGroups.length > 0 && <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-bold bg-orange-50 text-orange-700 border border-orange-100"><List size={12} /></span>}
                            </div>
                        </td>
                        <td className="p-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                                <button onClick={() => { setEditingItem({...item, id: undefined, name: `${item.name} (Copy)`}); setIsModalOpen(true); }} className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-all"><Copy size={18} /></button>
                                <button onClick={() => { setEditingItem({...item}); setIsModalOpen(true); }} className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-all"><Edit3 size={18} /></button>
                                <button onClick={() => removeMenuItem(item.id)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"><Trash2 size={18} /></button>
                            </div>
                        </td>
                    </tr>
                )})}
                </tbody>
            </table>
        )}
      </div>

      {/* MOBILE CARD VIEW */}
      <div className="md:hidden grid grid-cols-1 gap-4 pb-20">
          {filteredMenu.length === 0 && (
              <div className="text-center py-12 text-gray-400">
                  <p>No items found.</p>
              </div>
          )}
          {filteredMenu.map(item => {
              const itemOutlet = getItemOutlet(item.outletId);
              return (
              <div key={item.id} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-col gap-4">
                  <div className="flex gap-4">
                      <div className="relative w-16 h-16 flex-shrink-0 bg-gray-100 rounded-xl flex items-center justify-center overflow-hidden border border-gray-200">
                          <UtensilsCrossed className="absolute text-gray-300 w-6 h-6" strokeWidth={1.5} />
                          {item.image && !item.image.includes('placehold.co') && (
                              <img src={item.image} className="absolute inset-0 w-full h-full object-cover z-10" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                          )}
                      </div>
                      <div className="flex-1">
                          <div className="flex justify-between items-start">
                              <h3 className="font-bold text-gray-900">{item.name}</h3>
                              <span className="font-black text-gray-900">₹{item.price.toFixed(0)}</span>
                          </div>
                          <div className="flex flex-wrap gap-2 mt-2">
                              <span className="inline-block px-2 py-0.5 bg-gray-100 text-gray-600 rounded-md text-[10px] uppercase font-bold tracking-wide">{item.category}</span>
                              {activeOutletId === 'main' && itemOutlet && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-indigo-50 text-indigo-700 rounded-md text-[10px] uppercase font-bold tracking-wide border border-indigo-100">
                                      <Tag size={10} /> {itemOutlet.name}
                                  </span>
                              )}
                          </div>
                      </div>
                  </div>
                  <div className="flex items-center gap-2 pt-3 border-t border-gray-50">
                      <button onClick={() => { setEditingItem({...item, id: undefined, name: `${item.name} (Copy)`}); setIsModalOpen(true); }} className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-100"><Copy size={16} /></button>
                      <button onClick={() => { setEditingItem({...item}); setIsModalOpen(true); }} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"><Edit3 size={16} /></button>
                      <button onClick={() => removeMenuItem(item.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"><Trash2 size={16} /></button>
                  </div>
              </div>
          )})}
      </div>
    </PageLayout>
  );
};
