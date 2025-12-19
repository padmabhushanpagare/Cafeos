
import React, { useState, useRef } from 'react';
import { useCafe } from '../context/CafeContext';
import { generateMenuDescription, generateDailySpecial, parseMenuImage, generateMenuItemImage } from '../services/geminiService';
import { supabase } from '../services/supabase';
import { PageLayout } from '../components/PageLayout';
import { Sparkles, Plus, Trash2, Wand2, X, Image as ImageIcon, Search, ChefHat, ArrowRight, Edit3, CheckCircle2, ScanLine, Loader2, Upload, Calculator, Copy, Layers, List, Link } from 'lucide-react';
import { MenuItem, ModifierGroup, ModifierOption } from '../types';

export const MenuManager: React.FC = () => {
  const { menu, inventory, addMenuItem, editMenuItem, removeMenuItem, currentTenant } = useCafe();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1); // 1: Info, 2: Recipe, 3: Modifiers
  const [uploadingImage, setUploadingImage] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);

  // Scan State
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [scannedItems, setScannedItems] = useState<Partial<MenuItem>[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const itemImageInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [isEditMode, setIsEditMode] = useState(false);
  const [newItem, setNewItem] = useState<Partial<MenuItem>>({
    name: '',
    description: '',
    price: 0,
    category: 'coffee',
    image: 'https://picsum.photos/200/200',
    recipe: [],
    modifierGroups: []
  });

  // Recipe Builder State
  const [recipeSearch, setRecipeSearch] = useState('');
  
  // Modifier Builder State
  const [newGroup, setNewGroup] = useState<Partial<ModifierGroup>>({ name: '', selectionType: 'single', options: [] });
  const [newOption, setNewOption] = useState<Partial<ModifierOption>>({ name: '', price: 0, recipe: [] });
  const [showInvDropdown, setShowInvDropdown] = useState(false);

  // ... (Gemini handlers kept same) ...
  const handleGenerateDescription = async () => { if (!newItem.name) return alert("Please enter a name first"); setIsGenerating(true); const desc = await generateMenuDescription(newItem.name, newItem.category || 'coffee'); setNewItem(prev => ({ ...prev, description: desc })); setIsGenerating(false); };
  const handleGenerateImage = async () => { if (!newItem.name) return alert("Please enter a name first"); setGeneratingImage(true); const base64Image = await generateMenuItemImage(newItem.name, newItem.category || 'food'); if (base64Image) { setNewItem(prev => ({ ...prev, image: base64Image })); } else { alert("Failed to generate image."); } setGeneratingImage(false); };
  const handleGenerateSpecial = async () => { setIsGenerating(true); const special = await generateDailySpecial(); setNewItem({ name: special.name, description: special.description, price: special.price, category: 'coffee', image: `https://picsum.photos/200/200?random=${Math.random()}`, recipe: [], modifierGroups: [] }); setIsGenerating(false); setStep(1); setIsModalOpen(true); setIsEditMode(false); };
  
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (!file) return; setUploadingImage(true); try { const fileExt = file.name.split('.').pop(); const fileName = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`; const { error } = await supabase.storage.from('menu-images').upload(fileName, file); if (error) throw error; const { data: { publicUrl } } = supabase.storage.from('menu-images').getPublicUrl(fileName); setNewItem(prev => ({ ...prev, image: publicUrl })); } catch (error: any) { const reader = new FileReader(); reader.onloadend = () => { setNewItem(prev => ({ ...prev, image: reader.result as string })); }; reader.readAsDataURL(file); } finally { setUploadingImage(false); } };
  const handleScanMenu = async (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (!file) return; setIsScanning(true); const reader = new FileReader(); reader.onloadend = async () => { const base64 = reader.result as string; const items = await parseMenuImage(base64); setScannedItems(items.map(i => ({...i, inStock: true, image: 'https://placehold.co/200x200?text=Menu+Scan'}))); setIsScanning(false); }; reader.readAsDataURL(file); };
  const handleImportScanned = async () => { if(!currentTenant) return; for (const item of scannedItems) { addMenuItem({ id: Date.now().toString() + Math.random(), name: item.name || 'Unknown', description: item.description || '', price: item.price || 0, category: (item.category as any) || 'food', inStock: true, image: item.image, recipe: [], modifierGroups: [] }); } setIsScanModalOpen(false); setScannedItems([]); };

  // Recipe Logic (Main Item)
  const addIngredientToRecipe = (invItemId: string) => { const existing = newItem.recipe?.find(r => r.inventoryItemId === invItemId); if (existing) return; setNewItem(prev => ({ ...prev, recipe: [...(prev.recipe || []), { inventoryItemId: invItemId, quantity: 1 }] })); };
  const updateIngredientQty = (idx: number, qty: number) => { const newRecipe = [...(newItem.recipe || [])]; newRecipe[idx].quantity = qty; setNewItem(prev => ({ ...prev, recipe: newRecipe })); };
  const removeIngredient = (idx: number) => { const newRecipe = [...(newItem.recipe || [])]; newRecipe.splice(idx, 1); setNewItem(prev => ({ ...prev, recipe: newRecipe })); };

  // Modifier Logic
  const addModifierGroup = () => {
      if (!newGroup.name) return;
      setNewItem(prev => ({
          ...prev,
          modifierGroups: [...(prev.modifierGroups || []), { 
              id: Math.random().toString(36).substr(2, 9),
              name: newGroup.name!, 
              selectionType: newGroup.selectionType || 'single', 
              options: newGroup.options || [] 
          }]
      }));
      setNewGroup({ name: '', selectionType: 'single', options: [] });
  };

  const addOptionToGroup = () => {
      if (!newOption.name) return;
      setNewGroup(prev => ({
          ...prev,
          options: [...(prev.options || []), { 
              name: newOption.name!, 
              price: newOption.price || 0,
              recipe: newOption.recipe || []
          }]
      }));
      setNewOption({ name: '', price: 0, recipe: [] });
  };

  // Logic to add inventory link to the *current* modifier option being built
  const linkInventoryToOption = (invItemId: string) => {
      setNewOption(prev => ({
          ...prev,
          recipe: [{ inventoryItemId: invItemId, quantity: 1 }] // Default 1 unit, simplistic for now
      }));
      setShowInvDropdown(false);
  };

  const removeModifierGroup = (idx: number) => { const groups = [...(newItem.modifierGroups || [])]; groups.splice(idx, 1); setNewItem(prev => ({ ...prev, modifierGroups: groups })); };

  const calculateCost = () => {
      if (!newItem.recipe) return 0;
      return newItem.recipe.reduce((total, ing) => {
          const invItem = inventory.find(i => i.id === ing.inventoryItemId);
          return total + (invItem ? invItem.costPerUnit * ing.quantity : 0);
      }, 0);
  };

  const handleEdit = (item: MenuItem) => { setNewItem({ ...item }); setIsEditMode(true); setStep(1); setIsModalOpen(true); };
  const handleDuplicate = (item: MenuItem) => { setNewItem({ ...item, id: undefined, name: `${item.name} (Copy)`, image: item.image }); setIsEditMode(false); setStep(1); setIsModalOpen(true); };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.name || !newItem.price) return;
    const itemData = { name: newItem.name, description: newItem.description || '', price: Number(newItem.price), category: newItem.category as any, inStock: newItem.inStock !== undefined ? newItem.inStock : true, image: newItem.image, recipe: newItem.recipe, modifierGroups: newItem.modifierGroups };
    if (isEditMode && newItem.id && currentTenant) { editMenuItem({ ...itemData, id: newItem.id, tenantId: currentTenant.id }); } else { addMenuItem({ ...itemData, id: Date.now().toString(), }); }
    setIsModalOpen(false); setStep(1); setNewItem({ name: '', description: '', price: 0, category: 'coffee', image: 'https://picsum.photos/200/200', recipe: [], modifierGroups: [] }); setIsEditMode(false);
  };

  const actions = (
      <div className="flex gap-2">
        <button onClick={() => setIsScanModalOpen(true)} className="flex items-center gap-2 px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl hover:bg-gray-50 transition-all shadow-sm font-medium"><ScanLine size={18} /> Scan Menu</button>
        <button onClick={handleGenerateSpecial} disabled={isGenerating} className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-purple-600 to-indigo-600 text-white rounded-xl hover:shadow-lg hover:shadow-purple-500/20 transition-all font-medium"><Wand2 size={18} className={isGenerating ? 'animate-spin' : ''} /> {isGenerating ? 'Dreaming...' : 'AI Special'}</button>
        <button onClick={() => { setIsModalOpen(true); setStep(1); setIsEditMode(false); setNewItem({ name: '', description: '', price: 0, category: 'coffee', image: 'https://picsum.photos/200/200', recipe: [], modifierGroups: [] }); }} className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl hover:bg-black transition-all shadow-lg font-medium"><Plus size={18} /> Add Item</button>
      </div>
  );

  const estimatedCost = calculateCost();

  return (
    <PageLayout title="Menu Manager" subtitle="Manage catalog, recipes, and pricing" actions={actions}>
      {/* SCAN MODAL */}
      {isScanModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col animate-in zoom-in-95 overflow-hidden">
                  <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                      <div><h3 className="text-xl font-bold text-gray-900 flex items-center gap-2"><Sparkles className="text-purple-600" /> AI Menu Scanner</h3><p className="text-sm text-gray-500">Upload a photo of a physical menu to digitize it instantly.</p></div>
                      <button onClick={() => { setIsScanModalOpen(false); setScannedItems([]); setIsScanning(false); }} className="p-2 hover:bg-gray-200 rounded-full"><X size={20} /></button>
                  </div>
                  <div className="flex-1 overflow-y-auto p-6">
                      <div className="h-64 border-2 border-dashed border-gray-300 rounded-2xl flex flex-col items-center justify-center bg-gray-50/50 hover:bg-gray-50 transition-colors cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                          <div className="w-16 h-16 bg-purple-100 text-purple-600 rounded-full flex items-center justify-center mb-4"><Upload size={32} /></div>
                          <h3 className="font-bold text-gray-700">Click to Upload Menu Image</h3>
                          <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleScanMenu} />
                      </div>
                      {/* Scanned Items List would go here... */}
                      {scannedItems.length > 0 && <div className="mt-4"><button onClick={handleImportScanned} className="w-full py-3 bg-green-600 text-white font-bold rounded-xl">Import {scannedItems.length} Items</button></div>}
                  </div>
              </div>
          </div>
      )}
      
      {/* ADD/EDIT MODAL */}
      {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-200">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90vh]">
                <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
                    <div><h3 className="text-xl font-bold text-gray-800">{isEditMode ? 'Edit Item' : 'New Item'}</h3><p className="text-xs text-gray-500 font-medium">Step {step} of 3</p></div>
                    <div className="flex gap-2">
                        <button onClick={() => setStep(1)} className={`w-8 h-2 rounded-full transition-colors ${step >= 1 ? 'bg-purple-600' : 'bg-gray-200'}`} />
                        <button onClick={() => setStep(2)} className={`w-8 h-2 rounded-full transition-colors ${step >= 2 ? 'bg-purple-600' : 'bg-gray-200'}`} />
                        <button onClick={() => setStep(3)} className={`w-8 h-2 rounded-full transition-colors ${step >= 3 ? 'bg-purple-600' : 'bg-gray-200'}`} />
                    </div>
                    <button onClick={() => setIsModalOpen(false)} className="p-2 hover:bg-gray-200 rounded-full transition-colors"><X size={20} className="text-gray-500" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-8">
                    {step === 1 && (
                         <div className="space-y-6">
                            <div className="flex gap-6">
                                <div className="w-32 h-32 bg-gray-100 rounded-xl flex-shrink-0 flex items-center justify-center border-2 border-dashed border-gray-300 relative overflow-hidden group cursor-pointer hover:border-purple-400 hover:bg-purple-50 transition-all" onClick={() => itemImageInputRef.current?.click()}>
                                    {newItem.image ? <img src={newItem.image} className="w-full h-full object-cover" /> : <ImageIcon className="text-gray-400" />}
                                    <input type="file" ref={itemImageInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                                </div>
                                <div className="flex-1 space-y-4">
                                     <div className="grid grid-cols-2 gap-4">
                                        <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Item Name</label><input className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none" value={newItem.name} onChange={e => setNewItem({...newItem, name: e.target.value})} autoFocus /></div>
                                        <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Selling Price (₹)</label><input type="number" className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none" value={newItem.price} onChange={e => setNewItem({...newItem, price: parseFloat(e.target.value)})} /></div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1.5">Category</label>
                                        <select className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none" value={newItem.category} onChange={e => setNewItem({...newItem, category: e.target.value as any})}><option value="coffee">Coffee</option><option value="tea">Tea</option><option value="pastry">Pastry</option><option value="food">Food</option><option value="pizza">Pizza</option><option value="burger">Burger</option><option value="beverage">Beverage</option></select>
                                    </div>
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between items-center mb-1.5"><label className="block text-sm font-bold text-gray-700">Description</label><button type="button" onClick={handleGenerateDescription} className="text-xs flex items-center gap-1 text-purple-600 bg-purple-50 px-2 py-1 rounded-md"><Sparkles size={12} /> Auto-Write</button></div>
                                <textarea className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg outline-none h-24 resize-none" value={newItem.description} onChange={e => setNewItem({...newItem, description: e.target.value})} />
                            </div>
                         </div>
                    )}

                    {step === 2 && (
                        <div className="space-y-6">
                            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex gap-4 text-sm">
                                <div><span className="text-blue-500 text-xs uppercase font-bold">Est. Cost</span><div className="font-bold text-blue-900">₹{estimatedCost.toFixed(2)}</div></div>
                                <div><span className="text-blue-500 text-xs uppercase font-bold">Profit</span><div className="font-bold text-blue-900">₹{(newItem.price! - estimatedCost).toFixed(2)}</div></div>
                            </div>
                            <div className="space-y-4">
                                {newItem.recipe?.map((ing, idx) => {
                                    const invItem = inventory.find(i => i.id === ing.inventoryItemId);
                                    if(!invItem) return null;
                                    return (
                                        <div key={idx} className="flex items-center gap-2 p-3 bg-gray-50 rounded-xl border border-gray-200">
                                            <div className="flex-1 font-bold text-sm text-gray-800">{invItem.name}</div>
                                            <div className="flex items-center gap-2 bg-white rounded-lg border border-gray-200 p-1">
                                                <input type="number" className="w-16 p-1 text-center font-bold text-sm outline-none" value={ing.quantity} onChange={e => updateIngredientQty(idx, parseFloat(e.target.value))} />
                                                <span className="text-xs font-bold text-gray-400 px-1">{invItem.unit}</span>
                                            </div>
                                            <button onClick={() => removeIngredient(idx)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                                        </div>
                                    )
                                })}
                            </div>
                            <div className="pt-4 border-t border-gray-100 relative">
                                <Search className="absolute left-3 top-7 text-gray-400" size={18} />
                                <input type="text" className="w-full pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl outline-none text-sm" placeholder="Search inventory..." value={recipeSearch} onChange={e => setRecipeSearch(e.target.value)} />
                                {recipeSearch && (
                                    <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-xl shadow-xl border border-gray-100 max-h-48 overflow-y-auto z-20">
                                        {inventory.filter(i => i.name.toLowerCase().includes(recipeSearch.toLowerCase())).map(item => (
                                            <button key={item.id} onClick={() => { addIngredientToRecipe(item.id); setRecipeSearch(''); }} className="w-full text-left px-4 py-3 hover:bg-gray-50 text-sm font-medium border-b border-gray-50 flex justify-between">
                                                <span>{item.name}</span><span className="text-gray-400 text-xs">{item.quantity} {item.unit}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {step === 3 && (
                        <div className="space-y-6">
                            <div className="bg-orange-50 p-4 rounded-xl border border-orange-100 mb-4">
                                <h4 className="text-sm font-bold text-orange-900 mb-1 flex items-center gap-2"><Layers size={16} /> Advanced Modifiers</h4>
                                <p className="text-xs text-orange-700">Link modifiers to Inventory Items to ensure accurate stock tracking.</p>
                            </div>

                            {/* Existing Groups */}
                            <div className="space-y-4">
                                {newItem.modifierGroups?.map((group, idx) => (
                                    <div key={idx} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                                        <div className="bg-gray-50 p-3 flex justify-between items-center border-b border-gray-200">
                                            <div>
                                                <span className="font-bold text-gray-800">{group.name}</span>
                                                <span className="text-xs text-gray-500 ml-2 bg-white px-2 py-0.5 rounded border border-gray-200 uppercase">{group.selectionType}</span>
                                            </div>
                                            <button onClick={() => removeModifierGroup(idx)} className="text-red-500 hover:bg-red-50 p-1.5 rounded"><Trash2 size={16} /></button>
                                        </div>
                                        <div className="p-3 grid grid-cols-2 gap-2">
                                            {group.options.map((opt, oid) => {
                                                const linkedItem = opt.recipe && opt.recipe.length > 0 ? inventory.find(i => i.id === opt.recipe![0].inventoryItemId) : null;
                                                return (
                                                    <div key={oid} className="text-xs bg-gray-50 px-2 py-1.5 rounded flex flex-col justify-between border border-gray-100">
                                                        <div className="flex justify-between w-full font-medium">
                                                            <span>{opt.name}</span>
                                                            <span>+{opt.price}</span>
                                                        </div>
                                                        {linkedItem && (
                                                            <div className="text-[10px] text-blue-600 mt-1 flex items-center gap-1">
                                                                <Link size={8} /> Consumes {linkedItem.name}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* New Group Builder */}
                            <div className="border-t border-gray-100 pt-4">
                                <label className="block text-sm font-bold text-gray-700 mb-2">New Group</label>
                                <div className="flex gap-2 mb-2">
                                    <input placeholder="Group Name (e.g. Toppings)" className="flex-1 p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none" value={newGroup.name} onChange={e => setNewGroup({...newGroup, name: e.target.value})} />
                                    <select className="p-2 bg-gray-50 border border-gray-200 rounded-lg text-sm outline-none" value={newGroup.selectionType} onChange={e => setNewGroup({...newGroup, selectionType: e.target.value as any})}>
                                        <option value="single">Single Select</option>
                                        <option value="multiple">Multi Select</option>
                                    </select>
                                </div>
                                
                                <div className="bg-gray-50 p-3 rounded-lg border border-gray-200 mb-2 relative">
                                    <div className="text-xs font-bold text-gray-500 mb-2">ADD OPTIONS</div>
                                    <div className="flex gap-2 mb-2">
                                        <input placeholder="Option Name" className="flex-1 p-1.5 bg-white border border-gray-200 rounded text-sm outline-none" value={newOption.name} onChange={e => setNewOption({...newOption, name: e.target.value})} />
                                        <input type="number" placeholder="Price" className="w-20 p-1.5 bg-white border border-gray-200 rounded text-sm outline-none" value={newOption.price} onChange={e => setNewOption({...newOption, price: parseFloat(e.target.value)})} />
                                        
                                        {/* Link Inventory Trigger */}
                                        <div className="relative">
                                            <button onClick={() => setShowInvDropdown(!showInvDropdown)} className={`p-1.5 rounded border transition-colors ${newOption.recipe?.length ? 'bg-blue-100 border-blue-200 text-blue-600' : 'bg-white border-gray-200 text-gray-400'}`}>
                                                <Link size={14} />
                                            </button>
                                            {showInvDropdown && (
                                                <div className="absolute bottom-full right-0 mb-2 w-48 bg-white border border-gray-200 shadow-xl rounded-lg max-h-48 overflow-y-auto z-10">
                                                    {inventory.map(inv => (
                                                        <div key={inv.id} onClick={() => linkInventoryToOption(inv.id)} className="px-3 py-2 text-xs hover:bg-gray-50 cursor-pointer border-b border-gray-50">
                                                            {inv.name}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>

                                        <button onClick={addOptionToGroup} className="px-3 bg-gray-200 hover:bg-gray-300 rounded text-xs font-bold"><Plus size={14} /></button>
                                    </div>
                                    
                                    {newOption.recipe && newOption.recipe.length > 0 && (
                                        <div className="text-xs text-blue-600 mb-2 bg-blue-50 px-2 py-1 rounded inline-block">
                                            Linked to: {inventory.find(i=>i.id === newOption.recipe![0].inventoryItemId)?.name} (1 unit)
                                        </div>
                                    )}

                                    <div className="flex flex-wrap gap-2">
                                        {newGroup.options?.map((opt, i) => (
                                            <span key={i} className="text-xs bg-white px-2 py-1 rounded border border-gray-200 shadow-sm">{opt.name} (+{opt.price})</span>
                                        ))}
                                    </div>
                                </div>

                                <button onClick={addModifierGroup} disabled={!newGroup.name || (newGroup.options?.length||0)===0} className="w-full py-2 bg-gray-900 text-white rounded-lg text-sm font-bold disabled:opacity-50">Add Group to Item</button>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="p-6 border-t border-gray-100 bg-gray-50 shrink-0 flex gap-3">
                    {step > 1 && <button type="button" onClick={() => setStep(prev => prev - 1 as any)} className="px-5 py-3 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-colors">Back</button>}
                    {step === 1 && <button type="button" onClick={() => setIsModalOpen(false)} className="px-5 py-3 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-colors">Cancel</button>}
                    
                    {step < 3 ? (
                         <button type="button" onClick={() => setStep(prev => prev + 1 as any)} className="flex-1 py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black shadow-lg transition-all flex items-center justify-center gap-2">
                             Next <ArrowRight size={18} />
                         </button>
                    ) : (
                        <button onClick={handleSubmit} className="flex-1 py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 shadow-lg transition-all flex items-center justify-center gap-2">
                            {isEditMode ? 'Update Item' : 'Save Item'}
                        </button>
                    )}
                </div>
            </div>
          </div>
      )}

      {/* Existing Menu Grid (Unchanged mostly, just ensure full width) */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden">
        <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Item</th>
                <th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Category</th>
                <th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Price</th>
                <th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider">Config</th>
                <th className="p-5 font-semibold text-gray-600 text-sm uppercase tracking-wider text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {menu.map(item => (
                <tr key={item.id} className="hover:bg-gray-50 group transition-colors">
                  <td className="p-5">
                    <div className="flex items-center gap-4">
                      <img src={item.image} className="w-12 h-12 rounded-lg object-cover bg-gray-200 shadow-sm" onError={(e) => { (e.target as HTMLImageElement).src = 'https://placehold.co/200x200?text=No+Image'; }} />
                      <div><div className="font-bold text-gray-900">{item.name}</div><div className="text-xs text-gray-500 max-w-[250px] truncate">{item.description}</div></div>
                    </div>
                  </td>
                  <td className="p-5"><span className="capitalize px-3 py-1 bg-gray-100 text-gray-600 rounded-full text-sm font-medium">{item.category}</span></td>
                  <td className="p-5 font-bold text-gray-900">₹{item.price.toFixed(0)}</td>
                  <td className="p-5">
                      <div className="flex gap-2">
                          {item.recipe && item.recipe.length > 0 && <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-bold bg-blue-50 text-blue-700 border border-blue-100" title="Has Recipe"><ChefHat size={12} /></span>}
                          {item.modifierGroups && item.modifierGroups.length > 0 && <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded text-xs font-bold bg-orange-50 text-orange-700 border border-orange-100" title="Has Modifiers"><List size={12} /></span>}
                      </div>
                  </td>
                  <td className="p-5 text-right">
                    <div className="flex items-center justify-end gap-2">
                        <button onClick={() => handleDuplicate(item)} className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg transition-all" title="Duplicate"><Copy size={18} /></button>
                        <button onClick={() => handleEdit(item)} className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-lg transition-all" title="Edit"><Edit3 size={18} /></button>
                        <button onClick={() => removeMenuItem(item.id)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all" title="Delete"><Trash2 size={18} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
        </table>
      </div>
    </PageLayout>
  );
};
