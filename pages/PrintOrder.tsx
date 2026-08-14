
import React, { useEffect, useState } from 'react';
import { useCafe } from '../context/CafeContext';
import { api } from '../services/api';
import { Order } from '../types';
import { Loader2 } from 'lucide-react';

interface PrintOrderProps {
    orderId: string;
}

export const PrintOrder: React.FC<PrintOrderProps> = ({ orderId }) => {
    const { currentTenant, receiptFooter } = useCafe();
    const [order, setOrder] = useState<Order | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (currentTenant && orderId) {
            api.getOrderById(currentTenant.id, orderId)
               .then(setOrder)
               .finally(() => setLoading(false));
        }
    }, [currentTenant, orderId]);

    useEffect(() => {
        if (!loading && order) {
            // Small delay to ensure rendering is complete
            setTimeout(() => {
                window.print();
            }, 500);
        }
    }, [loading, order]);

    if (loading) {
        return (
            <div className="flex h-\[100dvh\] w-screen items-center justify-center bg-white">
                <div className="flex flex-col items-center">
                    <Loader2 className="animate-spin text-black mb-2" size={32} />
                    <p className="font-mono text-xs">LOADING RECEIPT...</p>
                </div>
            </div>
        );
    }

    if (!order || !currentTenant) {
        return (
            <div className="p-8 text-center font-mono text-red-600">
                ERROR: ORDER NOT FOUND
            </div>
        );
    }

    const date = new Date(order.timestamp).toLocaleString('en-IN');
    
    // Add 5% tax if implicit, or calculate as configured
    const total = order.total; // Assuming total already includes logic or handled by backend
    // For visual purposes, we follow the ReceiptTemplate logic
    
    return (
        <div className="bg-white min-h-\[100dvh\] w-full">
            <div className="mx-auto bg-white p-2 text-black font-mono text-[12px] leading-tight" style={{ width: '72mm' }}>
                
                {/* HEADER */}
                <div className="text-center mb-2">
                    <h1 className="text-base font-bold uppercase">{currentTenant.name}</h1>
                    <div className="text-[10px]">TAX INVOICE</div>
                    <div className="border-b-2 border-black border-dashed my-2"></div>
                </div>

                {/* META */}
                <div className="flex justify-between mb-1 text-[10px]">
                    <span>{new Date(order.timestamp).toLocaleDateString()}</span>
                    <span>{new Date(order.timestamp).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                </div>
                <div className="flex justify-between mb-1 text-[10px]">
                    <span>ORD: #{order.id.slice(0, 4).toUpperCase()}</span>
                    <span className="font-bold">{order.orderType === 'dine-in' ? (order.tableId || 'DINE-IN') : order.orderType.toUpperCase()}</span>
                </div>
                {order.customerName && order.customerName !== 'Guest' && (
                    <div className="uppercase mb-2 text-[10px]">CUST: {order.customerName}</div>
                )}

                <div className="border-b border-black border-dashed my-2"></div>

                {/* ITEMS */}
                <div className="flex flex-col gap-1">
                    {order.items.map((item, idx) => (
                        <div key={idx} className="mb-1">
                            <div className="flex justify-between items-start">
                                <div className="flex gap-2">
                                    <span className="font-bold w-4">{item.quantity}</span>
                                    <span className="flex-1 uppercase">{item.name}</span>
                                </div>
                                <span className="font-bold">
                                    ₹{(item.price + (item.modifiers?.reduce((s, m) => s + m.price, 0) || 0)) * item.quantity}
                                </span>
                            </div>
                            {/* Modifiers */}
                            {item.modifiers && item.modifiers.length > 0 && (
                                <div className="pl-6 text-[10px] text-black/70">
                                    + {item.modifiers.map(m => m.name).join(', ')}
                                </div>
                            )}
                            {/* Notes */}
                            {item.notes && (
                                <div className="pl-6 text-[10px] italic">
                                    "{item.notes}"
                                </div>
                            )}
                        </div>
                    ))}
                </div>

                <div className="border-b border-black border-dashed my-2"></div>

                {/* TOTALS */}
                <div className="flex flex-col gap-1 text-right">
                    {order.discount && (
                        <div className="flex justify-between">
                            <span>DISCOUNT</span>
                            <span>- {order.discount.type === 'percent' ? order.discount.value + '%' : `₹${order.discount.value}`}</span>
                        </div>
                    )}
                    <div className="flex justify-between text-base font-bold mt-1">
                        <span>TOTAL</span>
                        <span>₹{Math.round(order.total)}</span>
                    </div>
                    <div className="text-[10px] mt-1 uppercase">
                        PAID VIA {order.paymentMethod}
                    </div>
                </div>

                <div className="border-b-2 border-black border-dashed my-4"></div>

                {/* FOOTER */}
                <div className="text-center text-[10px] font-normal px-2">
                    {receiptFooter || 'THANK YOU! VISIT AGAIN.'}
                </div>
                
                <div className="mt-8 text-center text-[8px]">.</div>
            </div>
        </div>
    );
};
