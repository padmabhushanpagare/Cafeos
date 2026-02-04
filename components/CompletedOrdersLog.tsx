
import React from 'react';
import { useCafe } from '../context/CafeContext.tsx';
import { Receipt, CheckCircle2, Clock, CreditCard, Banknote, Smartphone } from 'lucide-react';
import { Order } from '../types.ts';

export const CompletedOrdersLog: React.FC = () => {
    const { orders, triggerPrint, currentTenant } = useCafe();

    // Filter today's completed orders
    const today = new Date().setHours(0,0,0,0);
    const completedOrders = orders.filter(o => 
        (o.status === 'completed' || o.status === 'ready') && 
        o.timestamp >= today
    ).sort((a,b) => b.timestamp - a.timestamp);

    const getPaymentIcon = (method: string) => {
        switch(method) {
            case 'cash': return <Banknote size={14} className="text-green-600" />;
            case 'card': return <CreditCard size={14} className="text-purple-600" />;
            case 'upi': return <Smartphone size={14} className="text-blue-600" />;
            default: return <CheckCircle2 size={14} className="text-gray-400" />;
        }
    };

    if (completedOrders.length === 0) return null;

    return (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden flex flex-col h-full max-h-[300px] md:max-h-full">
            <div className="p-4 border-b border-gray-100 bg-gray-50 flex justify-between items-center">
                <h3 className="font-bold text-gray-700 text-sm uppercase tracking-wider flex items-center gap-2">
                    <Clock size={16} /> Today's Log
                </h3>
                <span className="text-xs font-bold bg-gray-200 text-gray-600 px-2 py-0.5 rounded-full">{completedOrders.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto">
                {completedOrders.map((order) => (
                    <div key={order.id} className="p-3 border-b border-gray-50 hover:bg-gray-50 transition-colors flex justify-between items-center group">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="font-mono font-bold text-xs text-gray-500">#{order.id.slice(0,4).toUpperCase()}</span>
                                <span className="text-xs font-bold text-gray-900">₹{Math.round(order.total)}</span>
                            </div>
                            <div className="flex items-center gap-2 text-[10px] text-gray-400">
                                {getPaymentIcon(order.paymentMethod)}
                                <span className="uppercase">{order.paymentMethod}</span>
                                <span>•</span>
                                <span>{new Date(order.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                            </div>
                        </div>
                        <button 
                            onClick={() => triggerPrint(order, 'bill')}
                            className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                            title="Reprint Receipt"
                        >
                            <Receipt size={16} />
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
};
