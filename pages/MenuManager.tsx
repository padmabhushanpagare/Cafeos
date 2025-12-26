
import React, { useState, useRef, useMemo } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { generateMenuDescription, generateDailySpecial, parseMenuImage, generateMenuItemImage } from '../services/geminiService.ts';
import { supabase } from '../services/supabase.ts';
import { PageLayout } from '../components/PageLayout.tsx';
import { Sparkles, Plus, Trash2, Wand2, X, Image as ImageIcon, Search, ChefHat, ArrowRight, Edit3, CheckCircle2, ScanLine, Loader2, Upload, Calculator, Copy, Layers, List, Link, MoreVertical, TrendingUp, AlertCircle, Save } from 'lucide-react';
import { MenuItem, ModifierGroup, ModifierOption } from '../types.ts';

type Tab = 'details' | 'recipe' | 'modifiers';

export const MenuManager: React.FC = () => {
  const { menu, inventory, addMenuItem, editMenuItem, removeMenuItem, currentTenant, showToast, refreshData } = useCafe();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('details');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedItems, setScannedItems] = useState<Partial<MenuItem>[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemImageInputRef = useRef<HTMLInputElement>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false); // Add Loading State
  
  // Item Form State
  const [newItem, setNewItem] = useState<Partial<MenuItem>>({ name: '', description: '', price: 0, category: 'coffee', image: 'https://picsum.photos/200/200', recipe: [], modifierGroups: [] });
  
  // Recipe Builder State
  const [recipeSearch, setRecipeSearch] = useState('');
  const [selectedIngredientId, setSelectedIngredientId] = useState('');
  const [ingredientQty, setIngredientQty] = useState('');

  // Modifier Builder State
  const [newGroup, setNewGroup] = useState<Partial<ModifierGroup>>({ name: '', selectionType: 'single', options: [] });
  const [newOption, setNewOption] = useState<Partial<ModifierOption>>({ name: '', price: 0, recipe: [] });
  const [showInvDropdown, setShowInvDropdown] = useState(false);

  // --- COST CALCULATIONS ---
  const itemCostAnalysis = useMemo(() => {
      let cost = 0;
      if (newItem.recipe) {
          newItem.recipe.forEach(ing => {
              const invItem = inventory.find(i => i.id === ing.inventoryItemId);
              if (invItem) cost += (invItem.costPerUnit * ing.quantity);
          });
      }
      const sellingPrice = Number(newItem.price) || 0;
      const margin = sellingPrice - cost;
      const marginPercent = sellingPrice > 0 ? (margin / sellingPrice) * 100 : 0;
      return { cost, margin, marginPercent };
  }, [newItem.recipe, newItem.price, inventory]);

  const handleGenerateDescription = async () => { if (!newItem.name) return alert("Please enter a name first"); setIsGenerating(true); const desc = await generateMenuDescription(newItem.name, newItem.category || 'coffee'); setNewItem(prev => ({ ...prev, description: desc })); setIsGenerating(false); };
  const handleGenerateSpecial = async () => { setIsGenerating(true); const special = await generateDailySpecial(); setNewItem({ name: special.name, description: special.description, price: special.price, category: 'coffee', image: `https://picsum.photos/200/200?random=${Math.random()}`, recipe: [], modifierGroups: [] }); setIsGenerating(false); setActiveTab('details'); setIsModalOpen(true); setIsEditMode(false); };
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (!file) return; setUploadingImage(true); try { const fileExt = file.name.split('.').pop(); const fileName = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`; const { error } = await supabase.storage.from('menu-images').upload(fileName, file); if (error) throw error; const { data: { publicUrl } } = supabase.storage.from('menu-images').getPublicUrl(fileName); setNewItem(prev => ({ ...prev, image: publicUrl })); } catch (error: any) { const reader = new FileReader(); reader.onloadend = () => { setNewItem(prev => ({ ...prev, image: reader.result as string })); }; reader.readAsDataURL(file); } finally { setUploadingImage(false); } };
  
  const handleScanMenu = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;

      // 1. Immediate Feedback
      setIsScanning(true);
      showToast("Uploading & Analyzing Menu...", "info");

      const reader = new FileReader();
      
      reader.onloadend = async () => {
          try {
              const base64 = reader.result as string;
              console.log("Sending image to AI Agent...");

              // 2. Call AI Service (Now throws on error)
              const items = await parseMenuImage(base64);
              
              console.log("AI Raw Response:", items);

              if (!items || items.length === 0) {
                  throw new Error("AI could not identify any menu items. Please ensure the image text is clear.");
              }

              setScannedItems(items.map(i => ({
                  ...i,
                  inStock: true,
                  image: 'https://placehold.co/200x200?text=Menu+Scan'
              })));
              
              showToast(`Successfully recognized ${items.length} items!`, 'success');

          } catch (error: any) {
              console.error("Menu Scan Failed:", error);
              
              let msg = error.message || "Unknown scanning error";
              
              // 3. Specific Error Messages
              if (msg.includes("API Key") || msg.includes("500")) {
                  msg = "Server Config Error: Check VITE_GEMINI_API_KEY in .env";
              } else if (msg.includes("401")) {
                  msg = "Unauthorized: Please log in again.";
              }
              
              showToast(msg, 'error');
          } finally {
              setIsScanning(false);
              // Reset input so same file can be selected again if needed
              if (fileInputRef.current) fileInputRef.current.value = '';
          }
      };

      reader.onerror = () => {
          showToast("Failed to read image file.", "error");
          setIsScanning(false);
      };

      reader.readAsDataURL(file);
  };
  
  const handleImportScanned = async () => { 
      if(!currentTenant) return; 
      
      setIsSubmitting(true);
      showToast(`Preparing to import ${scannedItems.length} items...`, 'info');

      try {
          // 1. Prepare Payload with ID Generation
          const dbItems = scannedItems.map(item => ({
              id: crypto.randomUUID(),
              tenant_id: currentTenant.id,
              name: item.name || 'Unknown Item',
              description: item.description || '',
              price: Number(item.price) || 0,
              category: item.category || 'food', 
              in_stock: true,
              image: item.image || null,
              modifier_groups: item.modifierGroups || []
          }));

          // 2. Debug Logging
          console.log('Payload to Insert:', dbItems);

          // 3. Await Insert (Critical Fix)
          const { error } = await supabase.from('menu_items').insert(dbItems);

          // 4. Handle DB Error
          if (error) {
              console.error("Supabase Insert Error:", error);
              throw new Error(error.message);
          }

          // 5. Success Flow
          showToast(`Successfully imported ${dbItems.length} items!`, 'success');
          
          // 6. Refresh Data without Reload
          if (refreshData) {
              await refreshData();
          } else {
              // Fallback if refreshData isn't available (hotfix safety)
              console.warn("refreshData not found in context, manual reload might be needed.");
          }
          
          // 7. Close Modal only on success
          setIsScanModalOpen(false); 
          setScannedItems([]); 

      } catch (e: any) {
          console.error("Bulk Import Exception:", e);
          // 8. Show Error Toast, Keep Modal Open
          showToast(`Import Failed: ${e.message}`, 'error');
      } finally {
          setIsSubmitting(false);
      }
  };
  
  // RECIPE LOGIC
  const handleAddIngredient = () => {
      if (!selectedIngredientId || !ingredientQty) return;
      const qty = parseFloat(ingredientQty);
      if (isNaN(qty) || qty <= 0) return;
      
      const existingIdx = newItem.recipe?.findIndex(r => r.inventoryItemId === selectedIngredientId);
      let newRecipe = [...(newItem.recipe || [])];
      
      if (existingIdx !== undefined && existingIdx > -1) {
          newRecipe[existingIdx].quantity = qty;
      } else {
          newRecipe.push({ inventoryItemId: selectedIngredientId, quantity: qty });
      }
      
      setNewItem({ ...newItem, recipe: newRecipe });
      setSelectedIngredientId('');
      setIngredientQty('');
      setRecipeSearch('');
  };

  const removeIngredient = (idx: number) => {
      const newRecipe = [...(newItem.recipe || [])];
      newRecipe.splice(idx, 1);
      setNewItem({ ...newItem, recipe: newRecipe });
  };

  const addModifierGroup = () => { if (!newGroup.name) return; setNewItem(prev => ({ ...prev, modifierGroups: [...(prev.modifierGroups || []), { id: Math.random().toString(36).substr(2, 9), name: newGroup.name!, selectionType: newGroup.selectionType || 'single', options: newGroup.options || [] }] })); setNewGroup({ name: '', selectionType: 'single', options: [] }); };
  const addOptionToGroup = () => { if (!newOption.name) return; setNewGroup(prev => ({ ...prev, options: [...(prev.options || []), { name: newOption.name!, price: newOption.price || 0, recipe: newOption.recipe || [] }] })); setNewOption({ name: '', price: 0, recipe: [] }); };
  const linkInventoryToOption = (invItemId: string) => { setNewOption(prev => ({ ...prev, recipe: [{ inventoryItemId: invItemId, quantity: 1 }] })); setShowInvDropdown(false); };
  
  const handleSubmit = async (e: React.FormEvent) => { 
      e.preventDefault(); 
      if (!newItem.name || !newItem.price) return;
      
      setIsSubmitting(true);
      
      const itemData = { 
          name: newItem.name, 
          description: newItem.description || '', 
          price: Number(newItem.price), 
          category: newItem.category as any, 
          inStock: newItem.inStock !== undefined ? newItem.inStock : true, 
          image: newItem.image, 
          recipe: newItem.recipe, 
          modifierGroups: newItem.modifierGroups 
      }; 
      
      try {
          if (isEditMode && newItem.id && currentTenant) { 
              await editMenuItem({ ...itemData, id: newItem.id, tenantId: currentTenant.id }); 
          } else { 
              await addMenuItem({ ...itemData, id: crypto.randomUUID() }); 
          } 
          
          setIsModalOpen(false); 
          setActiveTab('details'); 
          setIsEditMode(false); 
      } catch (e) {
          // Toast shows error from context, we just keep modal open
      } finally {
          setIsSubmitting(false);
      }
  };

  const filteredInventory = inventory.filter(i => i.name.toLowerCase().includes(recipeSearch.toLowerCase()));

  const actions = (
      <div className="flex gap-2 w-full md:w-auto">
        <button onClick={() => setIsScanModalOpen(true)} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm font-medium text-xs md:text-sm whitespace-nowrap"><ScanLine size={16} /> <span className="hidden sm:inline">Scan Menu</span></button>
        <button onClick={handleGenerateSpecial} disabled={isGenerating} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl hover:shadow-lg hover:shadow-purple-500/20 transition-all font-medium text-xs md:text-sm whitespace-nowrap"><Wand2 size={16} className={isGenerating ? 'animate-spin' : ''} /> {isGenerating ? 'Dreaming...' : 'AI Special'}</button>
        <button onClick={() => { setIsModalOpen(true); setActiveTab('details'); setIsEditMode(false); setNewItem({ name: '', description: '', price: 0, category: 'coffee', image: 'https://picsum.photos/200/200', recipe: [], modifierGroups: [] }); }} className="flex-1 md:flex-none flex items-center justify-center gap-2 px-4 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-black transition-all shadow-lg font-medium text-xs md:text-sm whitespace-nowrap"><Plus size={16} /> Add Item</button>
      </div>
  );

  return (
    <PageLayout title="Menu Engineering" subtitle="Optimize catalog, pricing and margins" actions={actions}>
      {/* SCAN MODAL */}
      {isScanModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col animate-in zoom-in-95 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <div>
                          <h3 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Sparkles className="text-purple-600" /> AI Menu Scanner</h3>
                      </div>
                      <button onClick={() => { setIsScanModalOpen(false); setScannedItems([]); setIsScanning(false); }} className="p-2 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                  </div>
                  
                  <div className="flex-1 overflow-y-auto p-6">
                      {isScanning ? (
                          <div className="h-64 flex flex-col items-center justify-center bg-gray-50 rounded-2xl border-2 border-gray-100 animate-pulse">
                              <div className="w-16 h-16 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mb-4 shadow-lg shadow-purple-200">
                                  <Loader2 size={32} className="animate-spin" />
                              </div>
                              <h3 className="font-bold text-gray-900 text-lg">Analyzing Menu...</h3>
                              <p className="text-gray-500 text-sm mt-2">Extracting items, prices, and modifiers.</p>
                          </div>
                      ) : scannedItems.length > 0 ? (
                          <div className="space-y-4">
                              <div className="flex justify-between items-center bg-green-50 p-4 rounded-xl border border-green-100">
                                  <div className="flex items-center gap-2 text-green-800 font-bold">
                                      <CheckCircle2 size={20} />
                                      <span>Found {scannedItems.length} Items</span>
                                  </div>
                                  <button onClick={handleImportScanned} disabled={isSubmitting} className="px-6 py-2 bg-green-600 text-white font-bold rounded-lg hover:bg-green-700 shadow-md transition-colors flex items-center gap-2 disabled:opacity-70">
                                      {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null} Import All
                                  </button>
                              </div>
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                  {scannedItems.map((item, i) => (
                                      <div key={i} className="bg-white p-4 border border-gray-200 rounded-xl shadow-sm flex justify-between items-start">
                                          <div>
                                              <h4 className="font-bold text-gray-900">{item.name}</h4>
                                              <p className="text-xs text-gray-500 line-clamp-1">{item.description}</p>
                                              <div className="flex gap-2 mt-2">
                                                  <span className="text-xs bg-gray-100 px-2 py-0.5 rounded font-bold uppercase text-gray-600">{item.category}</span>
                                                  {item.modifierGroups && item.modifierGroups.length > 0 && <span className="text-xs bg-orange-100 text-orange-700 px-2 py-0.5 rounded font-bold">{item.modifierGroups.length} Mods</span>}
                                              </div>
                                          </div>
                                          <span className="font-black text-lg text-gray-900">₹{item.price}</span>
                                      </div>
                                  ))}
                              </div>
                          </div>
                      ) : (
                          <div className="h-64 border-2 border-dashed border-gray-300 rounded-2xl flex flex-col items-center justify-center bg-gray-50/50 hover:bg-gray-50 transition-colors cursor-pointer group" onClick={() => fileInputRef.current?.click()}>
                              <div className="w-16 h-16 bg-white text-gray-400 rounded-full flex items-center justify-center mb-4 shadow-sm border border-gray-200 group-hover:border-purple-200 group-hover:text-purple-500 transition-colors">
                                  <Upload size={32} />
                              </div>
                              <h3 className="font-bold text-gray-700 group-hover:text-purple-700">Click to Upload Menu Image</h3>
                              <p className="text-xs text-gray-400 mt-2">Supports JPG, PNG (Max 5MB)</p>
                              <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleScanMenu} />
                          </div>
                      )}
                  </div>
              </div>
          </div>
      )}

      {/* EDIT MODAL - Unchanged */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90vh]">
                <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
                    <div>
                        <h3 className="text-xl font-bold text-gray-800">{isEditMode ? 'Edit Item' : 'New Item'}</h3>
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-200 rounded-full transition-colors"><X size={20} className="text-gray-500" /></button>
                </div>
                
                {/* TABS */}
                <div className="flex border-b border-gray-100 px-6">
                    <button onClick={() => setActiveTab('details')} className={`py-4 px-4 font-bold text-sm border-b-2 transition-all ${activeTab === 'details' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>Details</button>
                    <button onClick={() => setActiveTab('recipe')} className={`py-4 px-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${activeTab === 'recipe' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-600'}`}><ChefHat size={16}/> Recipe</button>
                    <button onClick={() => setActiveTab('modifiers')} className={`py-4 px-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${activeTab === 'modifiers' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-600'}`}><List size={16}/> Modifiers</button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 md:p-8">
                    {/* TAB 1: DETAILS */}
                    {activeTab === 'details' && (
                        <div className="space-y-6">
                            <div className="flex flex-col md:flex-row gap-6">
                                <div className="w-full md:w-32 h-32 bg-gray-100 rounded-xl flex-shrink-0 flex items-center justify-center border-2 border-dashed border-gray-300 relative overflow-hidden group cursor-pointer hover:border-purple-400 hover:bg-purple-50 transition-all" onClick={() => itemImageInputRef.current?.click()}>
                                    {newItem.image ? <img src={newItem.image} className="w-full h-full object-cover" /> : <ImageIcon className="text-gray-400" />}
                                    <input type="file" ref={itemImageInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                                </div>
                                <div className="flex-1 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Item Name</label><input className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} /></div>
                                        <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Selling Price (₹)</label><input type="number" className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" value={newItem.price} onChange={e => setNewItem({...newItem, price: parseFloat(e.target.value)})} /></div>
                                    </div>
                                    <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Category</label><select className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" value={newItem.category} onChange={e => setNewItem({...newItem, category: e.target.value as any})}><option value="coffee">Coffee</option><option value="tea">Tea</option><option value="pastry">Pastry</option><option value="food">Food</option><option value="pizza">Pizza</option><option value="burger">Burger</option><option value="beverage">Beverage</option></select></div>
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between items-center mb-1.5"><label className="block text-sm font-bold text-gray-700">Description</label><button type="button" onClick={handleGenerateDescription} className="text-xs flex items-center gap-1 text-purple-600 bg-purple-50 px-2 py-1 rounded-md"><Sparkles size={12} /> Auto-Write</button></div>
                                <textarea className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg outline-none h-24 resize-none focus:ring-2 focus:ring-indigo-500" value={newItem.description} onChange={e => setNewItem({...newItem, description: e.target.value})} />
                            </div>
                        </div>
                    )}
                    
                    {/* TAB 2: RECIPE BUILDER */}
                    {activeTab === 'recipe' && (
                    <div className="space-y-6">
                        {/* COST ANALYSIS CARD */}
                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex justify-between items-center">
                            <div>
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Est. Recipe Cost</p>
                                <p className="text-xl font-bold text-gray-900">₹{itemCostAnalysis.cost.toFixed(2)}</p>
                            </div>
                            <div className="text-right">
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Margin</p>
                                <div className={`flex items-center gap-2 ${itemCostAnalysis.marginPercent < 30 ? 'text-red-600' : 'text-green-600'}`}>
                                    {itemCostAnalysis.marginPercent < 30 && <AlertCircle size={14} />}
                                    <span className="text-xl font-black">{itemCostAnalysis.marginPercent.toFixed(0)}%</span>
                                </div>
                            </div>
                        </div>

                        {/* ADD INGREDIENT FORM */}
                        <div className="p-4 border border-gray-200 rounded-xl bg-gray-50/50">
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Add Ingredient</label>
                            <div className="flex gap-2 mb-2">
                                <div className="relative flex-1">
                                    <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                                    <input 
                                        className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500" 
                                        placeholder="Search Inventory..." 
                                        value={recipeSearch}
                                        onChange={e => { setRecipeSearch(e.target.value); setSelectedIngredientId(''); }}
                                    />
                                    {recipeSearch && !selectedIngredientId && (
                                        <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-xl border border-gray-100 max-h-40 overflow-y-auto z-20">
                                            {filteredInventory.map(item => (
                                                <button key={item.id} onClick={() => { setSelectedIngredientId(item.id); setRecipeSearch(item.name); }} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium border-b border-gray-50 flex justify-between">
                                                    <span>{item.name}</span>
                                                    <span className="text-gray-400 text-xs">{item.unit}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <input 
                                    type="number" 
                                    className="w-24 p-2.5 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500" 
                                    placeholder="Qty"
                                    value={ingredientQty}
                                    onChange={e => setIngredientQty(e.target.value)}
                                />
                                <button 
                                    onClick={handleAddIngredient}
                                    disabled={!selectedIngredientId || !ingredientQty}
                                    className="px-4 bg-gray-900 text-white rounded-lg font-bold disabled:opacity-50 hover:bg-black transition-colors"
                                >
                                    <Plus size={20} />
                                </button>
                            </div>
                        </div>

                        {/* RECIPE LIST */}
                        <div className="space-y-3">
                            <h4 className="text-sm font-bold text-gray-700">Current Ingredients</h4>
                            {(!newItem.recipe || newItem.recipe.length === 0) && (
                                <p className="text-sm text-gray-400 italic">No ingredients linked yet.</p>
                            )}
                            {newItem.recipe?.map((ing, idx) => { 
                                const invItem = inventory.find(i => i.id === ing.inventoryItemId); 
                                if(!invItem) return null; 
                                return (
                                    <div key={idx} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-200 shadow-sm">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs border border-blue-100">
                                                {idx + 1}
                                            </div>
                                            <div>
                                                <div className="font-bold text-sm text-gray-800">{invItem.name}</div>
                                                <div className="text-[10px] text-gray-400">Cost: ₹{invItem.costPerUnit}/{invItem.unit}</div>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-4">
                                            <div className="text-right">
                                                <div className="font-bold text-gray-900">{ing.quantity} <span className="text-xs text-gray-500 font-normal">{invItem.unit}</span></div>
                                                <div className="text-xs font-mono font-bold text-gray-500">₹{(invItem.costPerUnit * ing.quantity).toFixed(2)}</div>
                                            </div>
                                            <button onClick={() => removeIngredient(idx)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    )}

                    {/* TAB 3: MODIFIERS */}
                    {activeTab === 'modifiers' && (
                        <div className="space-y-6">
                            <div className="space-y-4">
                                {newItem.modifierGroups?.map((group, idx) => (
                                    <div key={idx} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                                        <div className="bg-gray-50 p-3 flex justify-between items-center border-b border-gray-200">
                                            <div><span className="font-bold text-gray-800">{group.name}</span><span className="text-xs text-gray-500 ml-2 bg-white px-2 py-0.5 rounded border border-gray-200 uppercase">{group.selectionType}</span></div>
                                            <button onClick={() => { const groups = [...(newItem.modifierGroups || [])]; groups.splice(idx, 1); setNewItem({...newItem, modifierGroups: groups}); }} className="text-red-500 hover:bg-red-50 p-1.5 rounded"><Trash2 size={16} /></button>
                                        </div>
                                        <div className="p-3 grid grid-cols-2 gap-2">{group.options.map((opt, oid) => <div key={oid} className="text-xs bg-gray-50 px-2 py-1.5 rounded flex flex-col justify-between border border-gray-100"><div className="flex justify-between w-full font-medium"><span>{opt.name}</span><span>+{opt.price}</span></div></div>)}</div>
                                    </div>
                                ))}
                            </div>
                            <div className="border-t border-gray-100 pt-4">
                                <label className="block text-sm font-bold text-gray-700 mb-2">New Group</label>
                                <div className="flex gap-2 mb-2"><input placeholder="Group Name" className="flex-1 p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none" value={newGroup.name} onChange={e => setNewGroup({...newGroup, name: e.target.value})} /><select className="p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none" value={newGroup.selectionType} onChange={e => setNewGroup({...newGroup, selectionType: e.target.value as any})}><option value="single">Single</option><option value="multiple">Multi</option></select></div>
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 mb-2 relative">
                                    <div className="flex gap-2 mb-2"><input placeholder="Option Name" className="flex-1 p-1.5 bg-white border border-gray-200 rounded text-sm outline-none" value={newOption.name} onChange={e => setNewOption({...newOption, name: e.target.value})} /><input type="number" placeholder="Price" className="w-20 p-1.5 bg-white border border-gray-200 rounded text-sm outline-none" value={newOption.price} onChange={e => setNewOption({...newOption, price: parseFloat(e.target.value)})} /><div className="relative"><button onClick={() => setShowInvDropdown(!showInvDropdown)} className={`p-1.5 rounded border transition-colors ${newOption.recipe?.length ? 'bg-blue-100 border-blue-200 text-blue-600' : 'bg-white border-gray-200 text-gray-400'}`}><Link size={14} /></button>{showInvDropdown && <div className="absolute bottom-full right-0 mb-2 w-48 bg-white border border-gray-200 shadow-xl rounded-lg max-h-48 overflow-y-auto z-10">{inventory.map(inv => <div key={inv.id} onClick={() => linkInventoryToOption(inv.id)} className="px-3 py-2 text-xs hover:bg-gray-50 cursor-pointer border-b border-gray-50">{inv.name}</div>)}</div>}</div><button onClick={addOptionToGroup} className="px-3 bg-gray-200 hover:bg-gray-300 rounded text-xs font-bold"><Plus size={14} /></button></div>
                                    <div className="flex flex-wrap gap-2">{newGroup.options?.map((opt, i) => <span key={i} className="text-xs bg-white px-2 py-1 rounded border border-gray-200 shadow-sm">{opt.name} (+{opt.price})</span>)}</div>
                                </div>
                                <button onClick={addModifierGroup} disabled={!newGroup.name || (newGroup.options?.length||0)===0} className="w-full py-2 bg-gray-900 text-white rounded-lg text-sm font-bold disabled:opacity-50">Add Group</button>
                            </div>
                        </div>
                    )}
                </div>
                
                <div className="p-6 border-t border-gray-100 bg-gray-50 shrink-0 flex gap-3">
                    <button onClick={handleSubmit} disabled={isSubmitting} className="w-full py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                        {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : <><Save size={18} /> {isEditMode ? 'Update Item' : 'Save Item'}</>}
                    </button>
                </div>
            </div>
          </div>
      )}

      {/* DESKTOP TABLE VIEW - Unchanged except for actions */}
      <div className="hidden md:block bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200"><tr><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Item</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Category</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Price</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Config</th><th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-gray-100">
              {menu.map(item => <tr key={item.id} className="hover:bg-gray-50 group transition-colors"><td className="p-5"><div className="flex items-center gap-4"><img src={item.image} className="w-12 h-12 rounded-lg object-cover bg-gray-200 shadow-sm" onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/200x200?text=No+Image'; }} /><div><div className="font-bold text-gray-900">{item.name}</div><div className="text-xs text-gray-500 max-w-[250px] truncate">{item.description}</div></div></div></td><td className="p-5"><span className="capitalize px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">{item.category}</span></td><td className="p-5 font-bold text-gray-900">₹{item.price.toFixed(0)}</td><td className="p-5"><div className="flex gap-2">{item.recipe && item.recipe.length > 0 && <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100"><ChefHat size={12} /></span>}{item.modifierGroups && item.modifierGroups.length > 0 && <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-bold bg-orange-50 text-orange-700 border border-orange-100"><List size={12} /></span>}</div></td><td className="p-5 text-right"><div className="flex items-center justify-end gap-2"><button onClick={() => { setNewItem({...item, id: undefined, name: `${item.name} (Copy)`}); setIsEditMode(false); setActiveTab('details'); setIsModalOpen(true); }} className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-all"><Copy size={18} /></button><button onClick={() => { setNewItem({...item}); setIsEditMode(true); setActiveTab('details'); setIsModalOpen(true); }} className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-all"><Edit3 size={18} /></button><button onClick={() => removeMenuItem(item.id)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"><Trash2 size={18} /></button></div></td></tr>)}
            </tbody>
        </table>
      </div>

      {/* MOBILE CARD VIEW - Unchanged */}
      <div className="md:hidden grid grid-cols-1 gap-4 pb-20">
          {menu.map(item => (
              <div key={item.id} className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-col gap-4">
                  <div className="flex gap-4">
                      <img src={item.image} className="w-16 h-16 rounded-xl object-cover bg-gray-100" onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/200x200?text=No+Image'; }} />
                      <div className="flex-1">
                          <div className="flex justify-between items-start">
                              <h3 className="font-bold text-gray-900">{item.name}</h3>
                              <span className="font-black text-gray-900">₹{item.price.toFixed(0)}</span>
                          </div>
                          <span className="inline-block mt-1 px-2 py-0.5 bg-gray-100 text-gray-600 rounded-md text-[10px] uppercase font-bold tracking-wide">{item.category}</span>
                          <p className="text-xs text-gray-500 mt-2 line-clamp-2">{item.description}</p>
                      </div>
                  </div>
                  
                  <div className="flex items-center gap-2 pt-3 border-t border-gray-50">
                      {item.recipe && item.recipe.length > 0 && <span className="text-[10px] font-bold text-blue-600 bg-blue-50 px-2 py-1 rounded flex items-center gap-1"><ChefHat size={12} /> Recipe</span>}
                      {item.modifierGroups && item.modifierGroups.length > 0 && <span className="text-[10px] font-bold text-orange-600 bg-orange-50 px-2 py-1 rounded flex items-center gap-1"><List size={12} /> Mods</span>}
                      
                      <div className="flex-1"></div>
                      
                      <button onClick={() => { setNewItem({...item, id: undefined, name: `${item.name} (Copy)`}); setIsEditMode(false); setActiveTab('details'); setIsModalOpen(true); }} className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-gray-100"><Copy size={16} /></button>
                      <button onClick={() => { setNewItem({...item}); setIsEditMode(true); setActiveTab('details'); setIsModalOpen(true); }} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100"><Edit3 size={16} /></button>
                      <button onClick={() => removeMenuItem(item.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100"><Trash2 size={16} /></button>
                  </div>
              </div>
          ))}
      </div>
    </PageLayout>
  );
};
