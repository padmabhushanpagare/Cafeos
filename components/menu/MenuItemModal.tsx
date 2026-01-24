
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { MenuItem, InventoryItem, ModifierGroup, ModifierOption } from '../../types.ts';
import { generateMenuDescription } from '../../services/geminiService.ts';
import { supabase } from '../../services/supabase.ts';
import { X, ChefHat, List, Sparkles, Plus, Trash2, Link, AlertCircle, Save, Loader2, Image as ImageIcon, Search, Globe, Lock } from 'lucide-react';

interface MenuItemModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialItem?: Partial<MenuItem>;
    inventory: InventoryItem[];
    onSave: (item: Partial<MenuItem>) => Promise<void>;
    tenantId: string;
}

type Tab = 'details' | 'recipe' | 'modifiers';

export const MenuItemModal: React.FC<MenuItemModalProps> = ({ isOpen, onClose, initialItem, inventory, onSave, tenantId }) => {
    const [activeTab, setActiveTab] = useState<Tab>('details');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGenerating, setIsGenerating] = useState(false);
    const [item, setItem] = useState<Partial<MenuItem>>({ 
        name: '', description: '', price: 0, category: 'coffee', 
        image: 'https://picsum.photos/200/200', recipe: [], modifierGroups: [], inStock: true 
    });
    
    // Recipe Builder State
    const [recipeSearch, setRecipeSearch] = useState('');
    const [selectedIngredientId, setSelectedIngredientId] = useState('');
    const [ingredientQty, setIngredientQty] = useState('');

    // Modifier Builder State
    const [newGroup, setNewGroup] = useState<Partial<ModifierGroup>>({ name: '', selectionType: 'single', options: [] });
    const [newOption, setNewOption] = useState<Partial<ModifierOption>>({ name: '', price: 0, recipe: [] });
    const [showInvDropdown, setShowInvDropdown] = useState(false);
    
    const itemImageInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (isOpen) {
            if (initialItem && initialItem.id) {
                // Editing existing item: Use provided data fully
                setItem({ 
                    ...initialItem, 
                    recipe: initialItem.recipe || [], 
                    modifierGroups: initialItem.modifierGroups || [] 
                });
            } else {
                // Creating new item: Use defaults mixed with provided overrides (e.g. category)
                setItem({ 
                    name: '', 
                    description: '', 
                    price: 0, 
                    category: 'coffee', 
                    image: 'https://picsum.photos/200/200', 
                    recipe: [], 
                    modifierGroups: [], 
                    inStock: true,
                    ...initialItem // Overrides like category if passed
                });
            }
        }
        setActiveTab('details');
    }, [isOpen, initialItem]);

    const itemCostAnalysis = useMemo(() => {
        let cost = 0;
        if (item.recipe) {
            item.recipe.forEach(ing => {
                const invItem = inventory.find(i => i.id === ing.inventoryItemId);
                if (invItem) cost += (invItem.costPerUnit * ing.quantity);
            });
        }
        const sellingPrice = Number(item.price) || 0;
        const margin = sellingPrice - cost;
        const marginPercent = sellingPrice > 0 ? (margin / sellingPrice) * 100 : 0;
        return { cost, margin, marginPercent };
    }, [item.recipe, item.price, inventory]);

    const handleSave = async () => {
        if (!item.name || !item.price) return;
        setIsSubmitting(true);
        try {
            await onSave(item);
            onClose();
        } catch (e) {
            console.error(e);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGenerateDescription = async () => { 
        if (!item.name) return; 
        setIsGenerating(true); 
        try {
            const desc = await generateMenuDescription(item.name, item.category || 'coffee'); 
            setItem(prev => ({ ...prev, description: desc })); 
        } finally {
            setIsGenerating(false); 
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const fileExt = file.name.split('.').pop();
            const fileName = `${Date.now()}_${Math.random().toString(36).substr(2, 9)}.${fileExt}`;
            const { error } = await supabase.storage.from('menu-images').upload(fileName, file);
            if (error) throw error;
            const { data: { publicUrl } } = supabase.storage.from('menu-images').getPublicUrl(fileName);
            setItem(prev => ({ ...prev, image: publicUrl }));
        } catch (error: any) {
            const reader = new FileReader();
            reader.onloadend = () => { setItem(prev => ({ ...prev, image: reader.result as string })); };
            reader.readAsDataURL(file);
        }
    };

    // Recipe Handlers
    const handleAddIngredient = () => {
        if (!selectedIngredientId || !ingredientQty) return;
        const qty = parseFloat(ingredientQty);
        if (isNaN(qty) || qty <= 0) return;
        
        const existingIdx = item.recipe?.findIndex(r => r.inventoryItemId === selectedIngredientId);
        let newRecipe = [...(item.recipe || [])];
        
        if (existingIdx !== undefined && existingIdx > -1) {
            newRecipe[existingIdx].quantity = qty;
        } else {
            newRecipe.push({ inventoryItemId: selectedIngredientId, quantity: qty });
        }
        
        setItem({ ...item, recipe: newRecipe });
        setSelectedIngredientId('');
        setIngredientQty('');
        setRecipeSearch('');
    };

    const removeIngredient = (idx: number) => {
        const newRecipe = [...(item.recipe || [])];
        newRecipe.splice(idx, 1);
        setItem({ ...item, recipe: newRecipe });
    };

    // Modifier Handlers
    const addModifierGroup = () => { if (!newGroup.name) return; setItem(prev => ({ ...prev, modifierGroups: [...(prev.modifierGroups || []), { id: Math.random().toString(36).substr(2, 9), name: newGroup.name!, selectionType: newGroup.selectionType || 'single', options: newGroup.options || [] }] })); setNewGroup({ name: '', selectionType: 'single', options: [] }); };
    const addOptionToGroup = () => { if (!newOption.name) return; setNewGroup(prev => ({ ...prev, options: [...(prev.options || []), { name: newOption.name!, price: newOption.price || 0, recipe: newOption.recipe || [] }] })); setNewOption({ name: '', price: 0, recipe: [] }); };
    const linkInventoryToOption = (invItemId: string) => { setNewOption(prev => ({ ...prev, recipe: [{ inventoryItemId: invItemId, quantity: 1 }] })); setShowInvDropdown(false); };

    const filteredInventory = inventory.filter(i => i.name.toLowerCase().includes(recipeSearch.toLowerCase()));

    const isGlobal = !item.outletId; // Null means global

    const toggleGlobal = () => {
        if (isGlobal) {
            // Making it strict: If currently global (null), switch to whatever the initial context was, or default to 'main'
            setItem(prev => ({ ...prev, outletId: 'main' }));
        } else {
            // Making it global: Set to null
            setItem(prev => ({ ...prev, outletId: null }));
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90vh]">
                <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0">
                    <h3 className="text-xl font-bold text-gray-800">{item.id ? 'Edit Item' : 'New Item'}</h3>
                    <button onClick={onClose} className="p-2 hover:bg-gray-200 rounded-full transition-colors"><X size={20} className="text-gray-500" /></button>
                </div>
                
                <div className="flex border-b border-gray-100 px-6">
                    <button onClick={() => setActiveTab('details')} className={`py-4 px-4 font-bold text-sm border-b-2 transition-all ${activeTab === 'details' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-600'}`}>Details</button>
                    <button onClick={() => setActiveTab('recipe')} className={`py-4 px-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${activeTab === 'recipe' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-600'}`}><ChefHat size={16}/> Recipe</button>
                    <button onClick={() => setActiveTab('modifiers')} className={`py-4 px-4 font-bold text-sm border-b-2 transition-all flex items-center gap-2 ${activeTab === 'modifiers' ? 'border-gray-900 text-gray-900' : 'border-transparent text-gray-400 hover:text-gray-600'}`}><List size={16}/> Modifiers</button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 md:p-8">
                    {activeTab === 'details' && (
                        <div className="space-y-6">
                            {/* VISIBILITY TOGGLE */}
                            <div className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg ${isGlobal ? 'bg-blue-100 text-blue-600' : 'bg-gray-200 text-gray-500'}`}>
                                        {isGlobal ? <Globe size={20} /> : <Lock size={20} />}
                                    </div>
                                    <div>
                                        <p className="text-sm font-bold text-blue-900">{isGlobal ? 'Global Item' : 'Outlet Specific'}</p>
                                        <p className="text-xs text-blue-700">{isGlobal ? 'Visible in all outlets' : 'Visible only in current outlet'}</p>
                                    </div>
                                </div>
                                <button 
                                    onClick={toggleGlobal}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${isGlobal ? 'bg-white border-blue-200 text-blue-700 hover:bg-blue-50' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                >
                                    {isGlobal ? 'Make Specific' : 'Make Global'}
                                </button>
                            </div>

                            <div className="flex flex-col md:flex-row gap-6">
                                <div className="w-full md:w-32 h-32 bg-gray-100 rounded-xl flex-shrink-0 flex items-center justify-center border-2 border-dashed border-gray-300 relative overflow-hidden group cursor-pointer hover:border-purple-400 hover:bg-purple-50 transition-all" onClick={() => itemImageInputRef.current?.click()}>
                                    {item.image ? <img src={item.image} className="w-full h-full object-cover" /> : <ImageIcon className="text-gray-400" />}
                                    <input type="file" ref={itemImageInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                                </div>
                                <div className="flex-1 space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Item Name</label><input className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" value={item.name} onChange={e => setItem({...item, name: e.target.value})} /></div>
                                        <div><label className="block text-sm font-bold text-gray-700 mb-1.5">Selling Price (₹)</label><input type="number" className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500" value={item.price} onChange={e => setItem({...item, price: parseFloat(e.target.value)})} /></div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1.5">Category</label>
                                        <select 
                                            className="w-full p-2.5 bg-gray-50 border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500 capitalize" 
                                            value={item.category || 'coffee'} 
                                            onChange={e => setItem({...item, category: e.target.value as any})}
                                        >
                                            <option value="coffee">Coffee</option>
                                            <option value="tea">Tea</option>
                                            <option value="pastry">Pastry</option>
                                            <option value="food">Food (General)</option>
                                            <option value="chinese">Chinese</option>
                                            <option value="pizza">Pizza</option>
                                            <option value="burger">Burger</option>
                                            <option value="chaat">Chaat</option>
                                            <option value="sandwich">Sandwich</option>
                                            <option value="south-indian">South Indian</option>
                                            <option value="meal-box">Meal Box (Thali)</option>
                                            <option value="dessert">Dessert</option>
                                            <option value="beverage">Beverage</option>
                                            <option value="tobacco">Tobacco</option>
                                            <option value="other">Other</option>
                                        </select>
                                    </div>
                                </div>
                            </div>
                            <div>
                                <div className="flex justify-between items-center mb-1.5"><label className="block text-sm font-bold text-gray-700">Description</label><button type="button" onClick={handleGenerateDescription} className="text-xs flex items-center gap-1 text-purple-600 bg-purple-50 px-2 py-1 rounded-md"><Sparkles size={12} /> Auto-Write</button></div>
                                <textarea className="w-full p-3 bg-gray-50 border border-gray-200 rounded-lg outline-none h-24 resize-none focus:ring-2 focus:ring-indigo-500" value={item.description} onChange={e => setItem({...item, description: e.target.value})} />
                            </div>
                        </div>
                    )}
                    
                    {activeTab === 'recipe' && (
                    <div className="space-y-6">
                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 flex justify-between items-center">
                            <div><p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Est. Recipe Cost</p><p className="text-xl font-bold text-gray-900">₹{itemCostAnalysis.cost.toFixed(2)}</p></div>
                            <div className="text-right">
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Margin</p>
                                <div className={`flex items-center gap-2 ${itemCostAnalysis.marginPercent < 30 ? 'text-red-600' : 'text-green-600'}`}>
                                    {itemCostAnalysis.marginPercent < 30 && <AlertCircle size={14} />}
                                    <span className="text-xl font-black">{itemCostAnalysis.marginPercent.toFixed(0)}%</span>
                                </div>
                            </div>
                        </div>

                        <div className="p-4 border border-gray-200 rounded-xl bg-gray-50/50">
                            <label className="block text-xs font-bold text-gray-500 uppercase mb-2">Add Ingredient</label>
                            <div className="flex gap-2 mb-2">
                                <div className="relative flex-1">
                                    <Search className="absolute left-3 top-2.5 text-gray-400" size={16} />
                                    <input className="w-full pl-9 pr-4 py-2.5 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Search Inventory..." value={recipeSearch} onChange={e => { setRecipeSearch(e.target.value); setSelectedIngredientId(''); }} />
                                    {recipeSearch && !selectedIngredientId && (
                                        <div className="absolute top-full left-0 right-0 mt-1 bg-white rounded-xl shadow-xl border border-gray-100 max-h-40 overflow-y-auto z-20">
                                            {filteredInventory.map(inv => (
                                                <button key={inv.id} onClick={() => { setSelectedIngredientId(inv.id); setRecipeSearch(inv.name); }} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium border-b border-gray-50 flex justify-between">
                                                    <span>{inv.name}</span><span className="text-gray-400 text-xs">{inv.unit}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <input type="number" className="w-24 p-2.5 bg-white border border-gray-200 rounded-lg text-sm outline-none focus:ring-2 focus:ring-indigo-500" placeholder="Qty" value={ingredientQty} onChange={e => setIngredientQty(e.target.value)} />
                                <button onClick={handleAddIngredient} disabled={!selectedIngredientId || !ingredientQty} className="px-4 bg-gray-900 text-white rounded-lg font-bold disabled:opacity-50 hover:bg-black transition-colors"><Plus size={20} /></button>
                            </div>
                        </div>

                        <div className="space-y-3">
                            <h4 className="text-sm font-bold text-gray-700">Current Ingredients</h4>
                            {(!item.recipe || item.recipe.length === 0) && <p className="text-sm text-gray-400 italic">No ingredients linked yet.</p>}
                            {item.recipe?.map((ing, idx) => { 
                                const invItem = inventory.find(i => i.id === ing.inventoryItemId); 
                                if(!invItem) return null; 
                                return (
                                    <div key={idx} className="flex items-center justify-between p-3 bg-white rounded-xl border border-gray-200 shadow-sm">
                                        <div className="flex items-center gap-3"><div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs border border-blue-100">{idx + 1}</div><div><div className="font-bold text-sm text-gray-800">{invItem.name}</div><div className="text-[10px] text-gray-400">Cost: ₹{invItem.costPerUnit}/{invItem.unit}</div></div></div>
                                        <div className="flex items-center gap-4"><div className="text-right"><div className="font-bold text-gray-900">{ing.quantity} <span className="text-xs text-gray-500 font-normal">{invItem.unit}</span></div><div className="text-xs font-mono font-bold text-gray-500">₹{(invItem.costPerUnit * ing.quantity).toFixed(2)}</div></div><button onClick={() => removeIngredient(idx)} className="p-2 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button></div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                    )}

                    {activeTab === 'modifiers' && (
                        <div className="space-y-6">
                            <div className="space-y-4">
                                {item.modifierGroups?.map((group, idx) => (
                                    <div key={idx} className="bg-white border border-gray-200 rounded-xl overflow-hidden">
                                        <div className="bg-gray-50 p-3 flex justify-between items-center border-b border-gray-200">
                                            <div><span className="font-bold text-gray-800">{group.name}</span><span className="text-xs text-gray-500 ml-2 bg-white px-2 py-0.5 rounded border border-gray-200 uppercase">{group.selectionType}</span></div>
                                            <button onClick={() => { const groups = [...(item.modifierGroups || [])]; groups.splice(idx, 1); setItem({...item, modifierGroups: groups}); }} className="text-red-500 hover:bg-red-50 p-1.5 rounded"><Trash2 size={16} /></button>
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
                    <button onClick={handleSave} disabled={isSubmitting} className="w-full py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 shadow-lg transition-all flex items-center justify-center gap-2 disabled:opacity-50">
                        {isSubmitting ? <Loader2 className="animate-spin" size={18} /> : <><Save size={18} /> {item.id ? 'Update Item' : 'Save Item'}</>}
                    </button>
                </div>
            </div>
        </div>
    );
};
