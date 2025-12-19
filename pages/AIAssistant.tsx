
import React, { useState, useEffect, useRef } from 'react';
import { useCafe } from '../context/CafeContext';
import { runManagerAgent } from '../services/geminiService';
import { PageLayout } from '../components/PageLayout';
import { Send, User, Bot, Sparkles, TrendingUp, AlertTriangle, PenTool, CheckCircle2, Box, UtensilsCrossed, ArrowRight, Mic, MicOff, Users, DollarSign, Activity } from 'lucide-react';
import { InventoryItem, MenuItem } from '../types';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  action?: {
      type: 'success' | 'error';
      title: string;
      details: string;
  };
}

export const AIAssistant: React.FC = () => {
  const { inventory, orders, menu, updateInventory, addInventoryLog, editMenuItem, currentTenant, currentUser, employees } = useCafe();
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: "Hello! I'm watching the cafe operations. Ask me about revenue, staff status, or tell me to update inventory." }
  ]);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Voice State
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // --- LIVE CONTEXT CALCS ---
  const revenue = orders.filter(o => o.status !== 'cancelled' && o.status !== 'refunded').reduce((sum, o) => sum + o.total, 0);
  const activeOrdersCount = orders.filter(o => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready').length;
  const activeStaff = employees.filter(e => e.isClockedIn);
  const lowStockItems = inventory.filter(i => i.quantity <= i.threshold);

  // --- VOICE LOGIC ---
  const toggleVoice = () => {
      if (isListening) {
          recognitionRef.current?.stop();
          setIsListening(false);
          return;
      }

      if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
          alert("Voice recognition is not supported in this browser.");
          return;
      }

      // @ts-ignore
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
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
          setQuery(transcript);
          // Optional: Auto-send if high confidence? For now let user confirm.
          // handleSend(transcript); 
      };
      recognition.start();
  };

  // --- TOOL EXECUTORS ---

  const executeUpdateInventory = async (args: any): Promise<string> => {
      const { itemName, quantityChange, reason } = args;
      const item = inventory.find(i => i.name.toLowerCase().includes(itemName.toLowerCase()));
      
      if (!item) return `Could not find item "${itemName}" in inventory.`;
      
      const newQty = Math.max(0, item.quantity + Number(quantityChange));
      updateInventory(item.id, newQty);
      
      // Log it
      if (currentTenant) {
          await addInventoryLog({
              tenantId: currentTenant.id,
              itemName: item.name,
              qty: Math.abs(Number(quantityChange)),
              type: Number(quantityChange) >= 0 ? 'in' : 'out',
              user: currentUser?.name || 'AI Assistant'
          });
      }

      return `Updated ${item.name}: ${item.quantity} → ${newQty} ${item.unit}. (${reason || 'Manual Adjustment'})`;
  };

  const executeMenuUpdate = async (args: any): Promise<string> => {
      const { itemName, inStock } = args;
      const item = menu.find(m => m.name.toLowerCase().includes(itemName.toLowerCase()));
      
      if (!item) return `Could not find menu item "${itemName}".`;
      
      await editMenuItem({ ...item, inStock: Boolean(inStock) });
      return `Marked ${item.name} as ${inStock ? 'Available' : 'Out of Stock'}.`;
  };

  // --- MAIN HANDLER ---

  const handleSend = async (textOverride?: string) => {
    const text = textOverride || query;
    if (!text.trim()) return;
    
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setQuery('');
    setLoading(true);

    const context = {
        inventory,
        menu,
        sales: { revenue, activeOrders: activeOrdersCount },
        staff: activeStaff,
        lowStock: lowStockItems
    };

    try {
        // 1. Get Intent from AI
        const response = await runManagerAgent(text, context);
        let finalContent = response.text;
        let actionResult = null;

        // 2. Execute Tools if requested
        if (response.toolCalls && response.toolCalls.length > 0) {
            for (const call of response.toolCalls) {
                if (call.name === 'update_inventory_stock') {
                    const result = await executeUpdateInventory(call.args);
                    actionResult = { type: 'success' as const, title: 'Inventory Updated', details: result };
                } else if (call.name === 'set_menu_availability') {
                    const result = await executeMenuUpdate(call.args);
                    actionResult = { type: 'success' as const, title: 'Menu Updated', details: result };
                }
            }
            // If text was generic, make it more specific upon success
            if (finalContent === "Executing your command...") {
                finalContent = "Done. I've updated the system for you.";
            }
        }

        setMessages(prev => [...prev, { 
            role: 'assistant', 
            content: finalContent,
            action: actionResult || undefined
        }]);

    } catch (e) {
        setMessages(prev => [...prev, { role: 'assistant', content: "Sorry, I encountered an error processing that request." }]);
    } finally {
        setLoading(false);
    }
  };

  const suggestions = [
      { icon: Users, label: "Staff Status", prompt: "Who is clocked in right now?" },
      { icon: TrendingUp, label: "Revenue", prompt: "How much revenue have we made today?" },
      { icon: Box, label: "Stock In", prompt: "Add 10 packets of Milk to inventory." },
      { icon: UtensilsCrossed, label: "86 Item", prompt: "Mark the Veg Burger as out of stock." },
  ];

  // Markdown-ish renderer for bold text
  const renderText = (text: string) => {
      const parts = text.split(/(\*\*.*?\*\*)/);
      return parts.map((part, i) => 
          part.startsWith('**') && part.endsWith('**') 
              ? <strong key={i} className="font-bold text-indigo-900">{part.slice(2, -2)}</strong> 
              : part
      );
  };

  return (
    <PageLayout title="Verve Manager" subtitle="Context-Aware Autonomous Agent" noPadding>
      <div className="flex h-full bg-white rounded-t-xl shadow-sm border-t border-gray-200 overflow-hidden max-w-7xl mx-auto">
        
        {/* LIVE CONTEXT SIDEBAR (Desktop) */}
        <div className="hidden lg:flex w-72 bg-gray-50 border-r border-gray-200 flex-col p-6 space-y-6 overflow-y-auto">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2">
                <Activity size={14} /> Live Context
            </h3>
            
            {/* Metric Cards */}
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-green-100 text-green-700 rounded-lg"><DollarSign size={18} /></div>
                    <span className="text-sm font-bold text-gray-600">Revenue</span>
                </div>
                <div className="text-2xl font-black text-gray-900">₹{revenue.toLocaleString()}</div>
                <div className="text-xs text-gray-500 mt-1">{activeOrdersCount} orders active</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-blue-100 text-blue-700 rounded-lg"><Users size={18} /></div>
                    <span className="text-sm font-bold text-gray-600">On Duty</span>
                </div>
                {activeStaff.length > 0 ? (
                    <ul className="space-y-2">
                        {activeStaff.map(s => (
                            <li key={s.id} className="flex items-center gap-2 text-sm text-gray-800">
                                <div className="w-2 h-2 bg-green-500 rounded-full"></div> {s.name}
                            </li>
                        ))}
                    </ul>
                ) : (
                    <div className="text-xs text-gray-400 italic">No active staff</div>
                )}
            </div>

            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2">
                    <div className="p-2 bg-red-100 text-red-700 rounded-lg"><AlertTriangle size={18} /></div>
                    <span className="text-sm font-bold text-gray-600">Alerts</span>
                </div>
                {lowStockItems.length > 0 ? (
                    <ul className="space-y-2">
                        {lowStockItems.slice(0, 5).map(i => (
                            <li key={i.id} className="flex justify-between items-center text-xs text-gray-800">
                                <span>{i.name}</span>
                                <span className="font-bold text-red-600">{Number(i.quantity).toFixed(1)} {i.unit}</span>
                            </li>
                        ))}
                        {lowStockItems.length > 5 && <li className="text-xs text-gray-400 italic">+ {lowStockItems.length - 5} more</li>}
                    </ul>
                ) : (
                    <div className="text-xs text-green-600 font-bold flex items-center gap-1"><CheckCircle2 size={12}/> All Good</div>
                )}
            </div>
        </div>

        {/* MAIN CHAT AREA */}
        <div className="flex-1 flex flex-col bg-white">
            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-gray-50/30">
            {messages.map((msg, idx) => (
                <div key={idx} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''} animate-slide-up`}>
                <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm ${msg.role === 'user' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-purple-600'}`}>
                    {msg.role === 'user' ? <User size={18} /> : <Sparkles size={18} />}
                </div>
                <div className="flex flex-col gap-2 max-w-[85%] lg:max-w-[70%]">
                    <div className={`p-5 rounded-2xl text-sm leading-relaxed shadow-sm whitespace-pre-wrap ${msg.role === 'user' ? 'bg-gray-900 text-white rounded-tr-none' : 'bg-white text-gray-800 rounded-tl-none border border-gray-100'}`}>
                        {renderText(msg.content)}
                    </div>
                    
                    {/* ACTION CARD RENDERER */}
                    {msg.action && (
                        <div className={`p-4 rounded-xl border flex items-start gap-3 animate-fade-in ${msg.action.type === 'success' ? 'bg-emerald-50 border-emerald-100 text-emerald-900' : 'bg-red-50 border-red-100 text-red-800'}`}>
                            <div className={`p-2 rounded-full ${msg.action.type === 'success' ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'}`}>
                                {msg.action.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                            </div>
                            <div>
                                <div className="font-bold text-sm">{msg.action.title}</div>
                                <div className="text-xs opacity-80 mt-1 font-medium">{msg.action.details}</div>
                            </div>
                        </div>
                    )}
                </div>
                </div>
            ))}
            {loading && (
                <div className="flex gap-4 animate-fade-in">
                <div className="w-10 h-10 rounded-full bg-white border border-gray-200 text-purple-600 flex items-center justify-center"><Bot size={18} /></div>
                <div className="bg-white p-5 rounded-2xl rounded-tl-none border border-gray-100 flex items-center gap-2 shadow-sm">
                    <span className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 bg-purple-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
                </div>
            )}
            <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 bg-white border-t border-gray-200">
            {/* Quick Suggestions */}
            {messages.length < 3 && (
                <div className="flex gap-3 overflow-x-auto pb-4 scrollbar-hide">
                    {suggestions.map((s, i) => (
                        <button key={i} onClick={() => handleSend(s.prompt)} className="flex items-center gap-2 px-4 py-2 bg-gray-50 hover:bg-purple-50 hover:text-purple-700 border border-gray-200 hover:border-purple-200 rounded-full text-xs font-bold text-gray-600 transition-all whitespace-nowrap">
                            <s.icon size={14} /> {s.label}
                        </button>
                    ))}
                </div>
            )}

            <div className="flex gap-3 items-end">
                <div className="flex-1 relative">
                    <input
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                        placeholder={isListening ? "Listening..." : "Ask AI Manager..."}
                        className={`w-full pl-4 pr-12 py-4 bg-gray-50 border rounded-xl focus:ring-2 focus:ring-purple-500 focus:bg-white outline-none transition-all font-medium ${isListening ? 'border-red-400 bg-red-50 placeholder-red-400' : 'border-gray-200'}`}
                    />
                    <button 
                        onClick={toggleVoice}
                        className={`absolute right-3 top-3 p-1.5 rounded-lg transition-all ${isListening ? 'bg-red-500 text-white animate-pulse shadow-red-500/50 shadow-sm' : 'bg-white text-gray-400 hover:text-gray-600 hover:bg-gray-100'}`}
                    >
                        {isListening ? <MicOff size={18} /> : <Mic size={18} />}
                    </button>
                </div>
                <button onClick={() => handleSend()} disabled={loading || !query.trim()} className="h-[58px] px-6 bg-gray-900 text-white rounded-xl hover:bg-black disabled:opacity-50 transition-colors flex items-center gap-2 shadow-lg group">
                    <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
                </button>
            </div>
            </div>
        </div>
      </div>
    </PageLayout>
  );
};
