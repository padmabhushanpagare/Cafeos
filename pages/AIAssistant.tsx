
import React, { useState, useEffect, useRef } from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { runManagerAgent } from '../services/geminiService.ts';
import { PageLayout } from '../components/PageLayout.tsx';
import ReactMarkdown from 'react-markdown';
import { Send, User, Bot, Sparkles, TrendingUp, AlertTriangle, PenTool, CheckCircle2, Box, UtensilsCrossed, ArrowRight, Mic, MicOff, Users, DollarSign, Activity, Package, FileText, ChefHat, BarChart3 } from 'lucide-react';
import { InventoryItem, MenuItem } from '../types.ts';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  action?: {
      type: 'success' | 'error';
      title: string;
      details: string;
  };
}

const HERO_ACTIONS = [
    { icon: BarChart3, title: 'Analyze Revenue', subtitle: 'How did we do yesterday?', prompt: 'Analyze revenue for yesterday and identify key trends.' },
    { icon: Package, title: 'Check Stock', subtitle: 'What is running low?', prompt: 'Check inventory levels and list items running low.' },
    { icon: FileText, title: 'Draft Special', subtitle: 'Create a promo for unsold items', prompt: 'Draft a daily special description based on available inventory.' },
    { icon: ChefHat, title: 'Kitchen Status', subtitle: 'Are there delayed orders?', prompt: 'Check for any delayed or stuck orders in the kitchen.' },
];

export const AIAssistant: React.FC = () => {
  const { inventory, orders, menu, updateInventory, addInventoryLog, editMenuItem, currentTenant, currentUser, employees } = useCafe();
  const [query, setQuery] = useState('');
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<any>(null);

  const scrollToBottom = () => messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  useEffect(() => { scrollToBottom(); }, [messages, loading]);

  const revenue = orders.filter(o => o.status !== 'cancelled' && o.status !== 'refunded').reduce((sum, o) => sum + o.total, 0);
  const activeOrdersCount = orders.filter(o => o.status === 'pending' || o.status === 'preparing' || o.status === 'ready').length;
  const completedOrdersCount = orders.filter(o => o.status === 'completed' || o.status === 'delivered').length;
  const totalValidOrders = orders.filter(o => o.status !== 'cancelled' && o.status !== 'refunded').length;
  const activeStaff = employees.filter(e => e.isClockedIn);
  const lowStockItems = inventory.filter(i => i.quantity <= i.threshold);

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

      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      
      recognition.continuous = false;
      recognition.interimResults = false;
      recognition.lang = 'en-IN';

      recognition.onstart = () => setIsListening(true);
      recognition.onend = () => setIsListening(false);
      recognition.onerror = (e: any) => {
          console.error("Speech Error:", e);
          setIsListening(false);
      };

      recognition.onresult = (event: any) => {
          const transcript = event.results[0][0].transcript;
          setQuery(transcript);
      };

      try {
          recognition.start();
      } catch (e) {
          console.error("Start Failed:", e);
          setIsListening(false);
      }
  };

  const executeUpdateInventory = async (args: any): Promise<string> => {
      const { itemName, quantityChange, reason } = args;
      const item = inventory.find(i => i.name.toLowerCase().includes(itemName.toLowerCase()));
      if (!item) return `Could not find item "${itemName}" in inventory.`;
      const newQty = Math.max(0, item.quantity + Number(quantityChange));
      updateInventory(item.id, newQty);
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

  const handleSend = async (textOverride?: string) => {
    const text = textOverride || query;
    if (!text.trim()) return;
    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setQuery('');
    setLoading(true);
    const context = { inventory, menu, sales: { revenue, activeOrders: activeOrdersCount, totalOrders: totalValidOrders }, staff: activeStaff, lowStock: lowStockItems };
    try {
        const response = await runManagerAgent(text, context);
        let finalContent = response.text;
        let actionResult = null;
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
            if (finalContent === "Executing your command...") finalContent = "Done. I've updated the system for you.";
        }
        setMessages(prev => [...prev, { role: 'assistant', content: finalContent, action: actionResult || undefined }]);
    } catch (e: any) {
        setMessages(prev => [...prev, { role: 'assistant', content: e.message || "Sorry, I encountered an error processing that request." }]);
    } finally { setLoading(false); }
  };

  // (renderText function removed)

  return (
    <PageLayout title="Verve Manager" subtitle="Context-Aware Autonomous Agent" noPadding>
      <div className="flex h-full bg-white rounded-t-xl shadow-sm border-t border-gray-200 overflow-hidden max-w-7xl mx-auto">
        {/* SIDEBAR CONTEXT */}
        <div className="hidden lg:flex w-72 bg-gray-50 border-r border-gray-200 flex-col p-6 space-y-6 overflow-y-auto flex-shrink-0">
            <h3 className="text-xs font-bold text-gray-400 uppercase tracking-wider flex items-center gap-2"><Activity size={14} /> Live Context</h3>
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2"><div className="p-2 bg-green-100 text-green-700 rounded-lg"><DollarSign size={18} /></div><span className="text-sm font-bold text-gray-600">Revenue</span></div>
                <div className="text-2xl font-black text-gray-900">₹{revenue.toLocaleString()}</div>
                <div className="text-xs text-gray-500 mt-1">{activeOrdersCount} orders active</div>
            </div>
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2"><div className="p-2 bg-blue-100 text-blue-700 rounded-lg"><Users size={18} /></div><span className="text-sm font-bold text-gray-600">On Duty</span></div>
                {activeStaff.length > 0 ? <ul className="space-y-2">{activeStaff.map(s => <li key={s.id} className="flex items-center gap-2 text-sm text-gray-800"><div className="w-2 h-2 bg-green-500 rounded-full"></div> {s.name}</li>)}</ul> : <div className="text-xs text-gray-400 italic">No active staff</div>}
            </div>
            <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                <div className="flex items-center gap-3 mb-2"><div className="p-2 bg-red-100 text-red-700 rounded-lg"><AlertTriangle size={18} /></div><span className="text-sm font-bold text-gray-600">Alerts</span></div>
                {lowStockItems.length > 0 ? <ul className="space-y-2">{lowStockItems.slice(0, 5).map(i => <li key={i.id} className="flex justify-between items-center text-xs text-gray-800"><span>{i.name}</span><span className="font-bold text-red-600">{Number(i.quantity).toFixed(1)} {i.unit}</span></li>)}{lowStockItems.length > 5 && <li className="text-xs text-gray-400 italic">+ {lowStockItems.length - 5} more</li>}</ul> : <div className="text-xs text-green-600 font-bold flex items-center gap-1"><CheckCircle2 size={12}/> All Good</div>}
            </div>
        </div>

        {/* MAIN CHAT AREA */}
        <div className="flex-1 flex flex-col bg-white relative">
            <div 
                className="flex-1 overflow-y-auto" 
                style={messages.length > 0 ? {
                    backgroundImage: 'radial-gradient(#f3f4f6 1px, transparent 1px)',
                    backgroundSize: '20px 20px'
                } : {}}
            >
                {messages.length === 0 ? (
                    // EMPTY STATE HERO
                    <div className="h-full flex flex-col items-center justify-center p-8 animate-fade-in">
                        <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mb-6 shadow-inner ring-4 ring-purple-50">
                            <Sparkles size={36} className="text-purple-600" />
                        </div>
                        <h2 className="text-3xl font-black text-gray-900 mb-3 tracking-tight text-center">Verve AI Manager</h2>
                        <p className="text-gray-500 max-w-md text-center mb-10 text-lg font-medium">
                            I am connected to your Sales, Inventory, and Staff data. How can I help?
                        </p>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-2xl">
                            {HERO_ACTIONS.map((action, i) => (
                                <button 
                                    key={i} 
                                    onClick={() => handleSend(action.prompt)} 
                                    className="flex items-center gap-4 p-5 bg-white border border-gray-200 rounded-2xl hover:border-purple-300 hover:shadow-lg hover:shadow-purple-500/5 transition-all text-left group active:scale-95"
                                >
                                    <div className="p-3 bg-gray-50 text-gray-500 rounded-xl group-hover:bg-purple-600 group-hover:text-white transition-colors shadow-sm">
                                        <action.icon size={20} />
                                    </div>
                                    <div>
                                        <div className="font-bold text-gray-900 text-sm group-hover:text-purple-700 transition-colors">{action.title}</div>
                                        <div className="text-xs text-gray-400 group-hover:text-purple-600/70 transition-colors">{action.subtitle}</div>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>
                ) : (
                    // MESSAGES LIST
                    <div className="p-6 space-y-6 max-w-4xl mx-auto">
                        {messages.map((msg, idx) => (
                            <div key={idx} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''} animate-slide-up`}>
                                <div className={`w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 shadow-sm ${msg.role === 'user' ? 'bg-gray-900 text-white' : 'bg-white border border-gray-200 text-purple-600'}`}>
                                    {msg.role === 'user' ? <User size={18} /> : <Bot size={18} />}
                                </div>
                                <div className="flex flex-col gap-2 max-w-[85%] lg:max-w-[75%]">
                                    <div className={`p-5 rounded-2xl text-sm leading-relaxed shadow-sm whitespace-pre-wrap ${msg.role === 'user' ? 'bg-gray-900 text-white rounded-tr-none' : 'bg-white text-gray-800 rounded-tl-none border border-gray-100'}`}>
                                        <div className="markdown-body">
                                            <ReactMarkdown>{msg.content}</ReactMarkdown>
                                        </div>
                                    </div>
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
                )}
            </div>

            {/* INPUT AREA */}
            <div className="p-4 bg-white border-t border-gray-100 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.02)] z-10">
                <div className="max-w-4xl mx-auto flex items-center gap-3">
                    <button 
                        onClick={toggleVoice} 
                        className={`p-3.5 rounded-full transition-all flex-shrink-0 shadow-sm border ${isListening ? 'bg-red-500 text-white border-red-600 animate-pulse' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50 hover:text-gray-900'}`}
                        title="Voice Input"
                    >
                        {isListening ? <MicOff size={20} /> : <Mic size={20} />}
                    </button>
                    
                    <div className="flex-1 relative">
                        <input 
                            type="text" 
                            value={query} 
                            onChange={(e) => setQuery(e.target.value)} 
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSend();
                                }
                            }} 
                            placeholder={isListening ? "Listening..." : "Ask your AI Manager..."} 
                            className={`w-full pl-5 pr-4 py-3.5 bg-gray-50 border rounded-2xl focus:ring-2 focus:ring-purple-500 focus:bg-white outline-none transition-all font-medium text-gray-800 ${isListening ? 'border-red-300 placeholder-red-400 bg-red-50' : 'border-gray-200'}`} 
                        />
                    </div>
                    
                    <button 
                        onClick={() => handleSend()} 
                        disabled={loading || !query.trim()} 
                        className="p-3.5 bg-gray-900 text-white rounded-xl hover:bg-black disabled:opacity-50 transition-colors shadow-lg flex-shrink-0"
                    >
                        <ArrowRight size={20} />
                    </button>
                </div>
            </div>
        </div>
      </div>
    </PageLayout>
  );
};
