
import React, { useEffect, useRef } from 'react';
import { Order, OrderItem, Shift, Tenant } from '../types';

interface ReceiptTemplateProps {
  data: Order | Shift | any | null;
  type: 'bill' | 'kot-full' | 'kot-kitchen' | 'kot-bar' | 'z-report' | 'consolidated-bill' | null;
  tenant: Tenant | null;
  settings?: {
      taxEnabled: boolean;
      receiptFooter: string;
  };
  onComplete: () => void;
}

export const ReceiptTemplate: React.FC<ReceiptTemplateProps> = ({ data, type, tenant, settings, onComplete }) => {
  const printedDataId = useRef<string | null>(null);
  const currentDataId = data ? (data.id || JSON.stringify(data)) : null;

  useEffect(() => {
    if (!data || !type || !tenant) return;

    if (printedDataId.current === currentDataId) {
        return;
    }

    printedDataId.current = currentDataId;
      
    const timer = setTimeout(() => {
        window.print();
    }, 500);

    const cleanup = () => {
        onComplete();
        window.removeEventListener('afterprint', cleanup);
    };

    window.addEventListener('afterprint', cleanup);
      
    return () => {
        clearTimeout(timer);
        window.removeEventListener('afterprint', cleanup);
    };
  }, [data, type, tenant, onComplete, currentDataId]);

  if (!data || !type || !tenant) return null;

  const isKOT = type.includes('kot');
  const isZReport = type === 'z-report';
  const isConsolidated = type === 'consolidated-bill';

  const formatCurrency = (amount: number) => `₹${(amount || 0).toFixed(0)}`;

  // --- Z-REPORT RENDER ---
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
               <div className="flex justify-between text-black"><span>EXPENSES</span><span>-{formatCurrency(report.totalExpenses)}</span></div>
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

  // --- ORDER / BILL RENDER ---
  const order = isConsolidated ? (data as Order[])[0] : (data as Order);
  
  let itemsToPrint: OrderItem[] = [];
  let subTotal = 0;

  if (isConsolidated) {
      const orders = data as Order[];
      orders.forEach(o => {
          o.items.forEach(item => {
              const existing = itemsToPrint.find(m => m.name === item.name && JSON.stringify(m.modifiers) === JSON.stringify(item.modifiers));
              if (existing) existing.quantity += item.quantity;
              else itemsToPrint.push({ ...item });
          });
          // Note: We recalculate raw total from items to ensure accuracy before tax
          subTotal += o.items.reduce((s, i) => s + (i.price + (i.modifiers?.reduce((m, mod) => m + mod.price, 0) || 0)) * i.quantity, 0);
      });
  } else {
      subTotal = order.items.reduce((s, i) => s + (i.price + (i.modifiers?.reduce((m, mod) => m + mod.price, 0) || 0)) * i.quantity, 0);
      
      if (type === 'kot-bar') itemsToPrint = order.items.filter(i => ['coffee', 'tea', 'beverage', 'pastry'].includes(i.category));
      else if (type === 'kot-kitchen') itemsToPrint = order.items.filter(i => !['coffee', 'tea', 'beverage', 'pastry'].includes(i.category));
      else itemsToPrint = order.items;
  }

  if (itemsToPrint.length === 0) return null;

  // Financials
  let taxAmount = 0;
  if (!isKOT && settings?.taxEnabled) {
      taxAmount = subTotal * 0.05;
  }
  
  let discountAmount = 0;
  if (order.discount) {
      if (order.discount.type === 'percent') discountAmount = subTotal * (order.discount.value / 100);
      else discountAmount = order.discount.value;
  }

  const grandTotal = Math.round(subTotal - discountAmount + taxAmount);
  const title = type === 'bill' || isConsolidated ? 'TAX INVOICE' : 'KITCHEN TICKET';

  // GENERIC SUB-BRAND LOGIC
  // Attempt to find a sub-outlet configuration that matches the items in this order
  // Priority: Match by specific unique category. If mixed, default to Main Tenant.
  let businessName = tenant.name.toUpperCase();
  let subHeader = null;

  if (tenant.subOutlets && tenant.subOutlets.length > 0) {
      // Find the outlet that owns the most items in this order
      const outletCounts = tenant.subOutlets.map(outlet => {
          const count = order.items.filter(i => outlet.categories.includes(i.category)).length;
          return { outlet, count };
      });
      
      // Sort by count descending
      outletCounts.sort((a, b) => b.count - a.count);
      
      const bestMatch = outletCounts[0];
      
      // If a specific sub-outlet (not the main one if marked as default) has significant items, switch branding
      // Assuming non-main outlets have specific receipt headers configured
      if (bestMatch && bestMatch.count > 0 && bestMatch.outlet.receiptHeader) {
          businessName = bestMatch.outlet.receiptHeader;
          subHeader = bestMatch.outlet.receiptSubHeader || null;
      }
  }

  return (
    <div id="receipt-root" className="hidden print:block fixed inset-0 bg-white z-[9999] font-mono text-black text-xs font-bold leading-tight">
      <div className="w-[72mm] mx-auto pt-2">
        {/* HEADER */}
        <div className="text-center mb-2">
          {!isKOT && (
              <>
                <h1 className="text-lg font-black uppercase">{businessName}</h1>
                {subHeader && <div className="text-[10px] mt-0.5">{subHeader}</div>}
              </>
          )}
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

        {/* FOOTER FINANCIALS */}
        {!isKOT ? (
            <>
                <div className="text-right text-xs space-y-1">
                    <div className="flex justify-between">
                        <span>SUBTOTAL</span>
                        <span>{formatCurrency(subTotal)}</span>
                    </div>
                    
                    {discountAmount > 0 && (
                        <div className="flex justify-between">
                            <span>DISCOUNT</span>
                            <span>-{formatCurrency(discountAmount)}</span>
                        </div>
                    )}

                    {settings?.taxEnabled && (
                        <div className="flex justify-between">
                            <span>CGST (2.5%) + SGST (2.5%)</span>
                            <span>{formatCurrency(taxAmount)}</span>
                        </div>
                    )}
                </div>

                <div className="flex justify-between text-lg font-black mt-2 pt-2 border-t border-black border-dashed">
                    <span>TOTAL</span>
                    <span>{formatCurrency(grandTotal)}</span>
                </div>
                
                <div className="border-b-2 border-black border-dashed my-4"></div>
                <div className="text-center text-[10px] font-normal px-4 uppercase">
                    {settings?.receiptFooter || 'Thank You! Visit Again.'}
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
