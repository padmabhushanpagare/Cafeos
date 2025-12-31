
import React, { useEffect, useRef } from 'react';
import { Order, OrderItem, Shift, Tenant } from '../types';

interface ReceiptTemplateProps {
  data: Order | Shift | any | null;
  type: 'bill' | 'kot-full' | 'kot-kitchen' | 'kot-bar' | 'z-report' | 'consolidated-bill' | null;
  tenant: Tenant | null;
  onComplete: () => void;
}

export const ReceiptTemplate: React.FC<ReceiptTemplateProps> = ({ data, type, tenant, onComplete }) => {
  // Use a unique ID for the print job to prevent reprocessing the same data
  const printedDataId = useRef<string | null>(null);
  const currentDataId = data ? (data.id || JSON.stringify(data)) : null;

  useEffect(() => {
    // CRITICAL: Guard clause to prevent rendering or printing if data is missing
    if (!data || !type || !tenant) return;

    // Prevent loop: If we already printed this exact data ID, do not trigger again.
    if (printedDataId.current === currentDataId) {
        return;
    }

    printedDataId.current = currentDataId;
      
    // Allow DOM to settle before triggering print dialog
    const timer = setTimeout(() => {
        window.print();
    }, 500);

    const cleanup = () => {
        // We do NOT reset printedDataId here, because we don't want to re-print the same prop.
        // We only want to print again if the parent passes NEW data.
        onComplete();
        window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
      
    return () => {
        clearTimeout(timer);
        window.removeEventListener('afterprint', cleanup);
    };
  }, [data, type, tenant, onComplete, currentDataId]);

  // Immediate return if no data to render to prevent crashing on undefined access
  if (!data || !type || !tenant) return null;

  const isKOT = type.includes('kot');
  const isZReport = type === 'z-report';
  const isConsolidated = type === 'consolidated-bill';

  const formatCurrency = (amount: number) => `₹${(amount || 0).toFixed(0)}`;

  // Z-REPORT RENDER
  if (isZReport) {
    const report = data as Shift & { totalSales: number, orderCount: number, totalExpenses: number };
    return (
      <div id="receipt-root" className="hidden print:block fixed inset-0 bg-white z-[9999] font-mono text-black text-xs font-bold leading-tight">
        <div className="w-[72mm] mx-auto pt-2">
          <div className="text-center mb-2">
            <h1 className="text-lg font-black uppercase">{tenant.name}</h1>
            <p>Z-REPORT (END OF SHIFT)</p>
          </div>
          
          <div className="border-b-2 border-black border-dashed my-2"></div>
          
          <div className="flex flex-col gap-1">
            <div className="flex justify-between"><span>SHIFT ID:</span><span>#{report.id.slice(-6).toUpperCase()}</span></div>
            <div className="flex justify-between"><span>OPERATOR:</span><span>{report.openedBy.toUpperCase()}</span></div>
            <div className="flex justify-between"><span>OPEN:</span><span>{new Date(report.startTime).toLocaleTimeString()}</span></div>
            <div className="flex justify-between"><span>CLOSE:</span><span>{new Date(report.endTime!).toLocaleTimeString()}</span></div>
          </div>

          <div className="border-b border-black border-dashed my-2"></div>

          <div className="space-y-1">
            <div className="flex justify-between"><span>OPENING FLOAT</span><span>{formatCurrency(report.openingFloat)}</span></div>
            <div className="flex justify-between"><span>CASH SALES</span><span>{formatCurrency(report.cashSales)}</span></div>
            {report.totalExpenses > 0 && (
               <div className="flex justify-between text-red-600"><span>EXPENSES</span><span>-{formatCurrency(report.totalExpenses)}</span></div>
            )}
          </div>

          <div className="border-b border-black border-dashed my-2"></div>

          <div className="space-y-1 text-sm">
            <div className="flex justify-between"><span>EXPECTED</span><span>{formatCurrency(report.expectedCash)}</span></div>
            <div className="flex justify-between"><span>ACTUAL</span><span>{formatCurrency(report.actualCash!)}</span></div>
            <div className="flex justify-between font-black mt-1 text-base">
                <span>VARIANCE</span>
                <span>{formatCurrency(report.variance!)}</span>
            </div>
          </div>

          <div className="border-b-2 border-black border-dashed my-4"></div>
          
          <div className="text-center">
             <p>TOTAL ORDERS: {report.orderCount}</p>
             <p>GROSS REVENUE: {formatCurrency(report.totalSales!)}</p>
          </div>
          
          <div className="mt-8 text-center text-[10px]">
            *** END OF REPORT ***
          </div>
        </div>
      </div>
    );
  }

  // ORDER / BILL RENDER
  const order = isConsolidated ? (data as Order[])[0] : (data as Order);
  
  // Aggregate items logic
  let itemsToPrint: OrderItem[] = [];
  let grandTotal = 0;

  if (isConsolidated) {
      const orders = data as Order[];
      orders.forEach(o => {
          o.items.forEach(item => {
              const existing = itemsToPrint.find(m => m.name === item.name && JSON.stringify(m.modifiers) === JSON.stringify(item.modifiers));
              if (existing) existing.quantity += item.quantity;
              else itemsToPrint.push({ ...item });
          });
          grandTotal += o.total; 
      });
      grandTotal = Math.round(grandTotal * 1.05); 
  } else {
      grandTotal = order.total;
      if (type === 'kot-bar') itemsToPrint = order.items.filter(i => ['coffee', 'tea', 'beverage', 'pastry'].includes(i.category));
      else if (type === 'kot-kitchen') itemsToPrint = order.items.filter(i => !['coffee', 'tea', 'beverage', 'pastry'].includes(i.category));
      else itemsToPrint = order.items;
  }

  if (itemsToPrint.length === 0) return null;

  const title = type === 'bill' || isConsolidated ? 'TAX INVOICE' : 'KITCHEN TICKET';

  return (
    <div id="receipt-root" className="hidden print:block fixed inset-0 bg-white z-[9999] font-mono text-black text-xs font-bold leading-tight">
      <div className="w-[72mm] mx-auto pt-2">
        {/* HEADER */}
        <div className="text-center mb-2">
          {!isKOT && <h1 className="text-lg font-black uppercase">{tenant.name}</h1>}
          <div className="inline-block border-2 border-black px-2 py-1 mt-1 text-sm">{title}</div>
          {(order.orderSource && order.orderSource !== 'direct') && <div className="mt-1 uppercase">VIA {order.orderSource}</div>}
        </div>

        {/* META */}
        <div className="flex justify-between mb-1">
            <span>{new Date().toLocaleDateString()}</span>
            <span>{new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
        </div>
        <div className="flex justify-between mb-1">
            <span>ORD: #{order.id.slice(0, 4).toUpperCase()}</span>
            <span className="text-sm">{order.orderType === 'dine-in' ? (order.tableId || 'DINE-IN') : order.orderType.toUpperCase()}</span>
        </div>
        {!isKOT && order.customerName !== 'Guest' && <div className="uppercase mb-1">CUST: {order.customerName}</div>}

        <div className="border-b-2 border-black border-dashed my-2"></div>

        {/* ITEMS */}
        <div className="flex flex-col gap-2">
            {itemsToPrint.map((item, idx) => (
                <div key={idx} className="flex gap-2">
                    <div className="w-6 text-sm">{item.quantity}</div>
                    <div className="flex-1">
                        <div className="text-sm">{item.name}</div>
                        {item.modifiers && item.modifiers.length > 0 && (
                            <div className="text-[10px] pl-2 font-normal">+ {item.modifiers.map(m => m.name).join(', ')}</div>
                        )}
                        {item.notes && (
                            <div className="bg-black text-white inline-block px-1 rounded text-[10px] mt-0.5 uppercase">{item.notes}</div>
                        )}
                    </div>
                    {!isKOT && (
                        <div className="text-right w-12">
                            {formatCurrency((item.price + (item.modifiers?.reduce((s,m)=>s+m.price,0)||0)) * item.quantity)}
                        </div>
                    )}
                </div>
            ))}
        </div>

        <div className="border-b border-black border-dashed my-2"></div>

        {/* FOOTER */}
        {!isKOT ? (
            <>
                {order.discount && (
                    <div className="flex justify-between mb-1">
                        <span>DISCOUNT</span>
                        <span>- {order.discount.type === 'percent' ? order.discount.value + '%' : formatCurrency(order.discount.value)}</span>
                    </div>
                )}
                <div className="flex justify-between text-base font-black mt-2">
                    <span>TOTAL</span>
                    <span>{formatCurrency(Math.round(grandTotal))}</span>
                </div>
                <div className="border-b-2 border-black border-dashed my-4"></div>
                <div className="text-center text-[10px] font-normal px-4">
                    {localStorage.getItem('verve_receipt_footer') || 'Thank You! Visit Again.'}
                </div>
            </>
        ) : (
            <div className="text-center text-sm mt-4">
                *** PREPARE NOW ***
            </div>
        )}
        
        <div className="mt-8 text-center text-[8px] opacity-50">.</div>
      </div>
    </div>
  );
};
