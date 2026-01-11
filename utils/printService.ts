
import { Order, OrderItem, Tenant, Shift } from '../types';
import { ESC, buildReceipt, encodeText, ThermalPrinter } from './thermalPrinter';

export type PrintType = 'bill' | 'kot-full' | 'kot-kitchen' | 'kot-bar' | 'z-report' | 'consolidated-bill';

const formatCurrency = (amount: number) => `₹${(amount || 0).toFixed(0)}`;

const getCustomFooter = () => localStorage.getItem('verve_receipt_footer') || 'Thank You! Visit Again.';

// --- HARDWARE PRINTING LOGIC ---
const printViaHardware = async (data: Order | Shift | any, type: PrintType, tenant: Tenant, device: USBDevice) => {
    try {
        const printer = new ThermalPrinter(device);
        await printer.connect();

        const cmds: (Uint8Array | number[])[] = [
            ESC.INIT,
            ESC.ALIGN_CENTER,
            ESC.TEXT_BIG,
            encodeText((tenant.name || 'CAFE').toUpperCase() + '\n'),
            ESC.TEXT_NORMAL,
            encodeText('--------------------------------\n')
        ];

        // Basic Text Generation (Simplified for RAW printing compared to HTML)
        if (type === 'z-report') {
            cmds.push(encodeText('Z-REPORT\n'));
            cmds.push(encodeText(`Total Sales: ${formatCurrency(data.totalSales)}\n`));
            cmds.push(encodeText(`Cash Sales: ${formatCurrency(data.cashSales)}\n`));
        } else {
            // Receipt / KOT
            const order = Array.isArray(data) ? data[0] : data as Order;
            const title = type.includes('kot') ? 'KOT' : 'INVOICE';
            cmds.push(encodeText(`${title} #${order.id.slice(0,4).toUpperCase()}\n`));
            cmds.push(ESC.ALIGN_LEFT);
            
            order.items.forEach((item: any) => {
               cmds.push(encodeText(`${item.quantity} x ${item.name}  ${formatCurrency(item.price * item.quantity)}\n`));
               if (item.modifiers) {
                   item.modifiers.forEach((m: any) => cmds.push(encodeText(`  + ${m.name}\n`)));
               }
            });
            
            if (!type.includes('kot')) {
                cmds.push(ESC.ALIGN_RIGHT);
                cmds.push(encodeText('--------------------------------\n'));
                cmds.push(ESC.TEXT_BOLD);
                cmds.push(encodeText(`TOTAL: ${formatCurrency(order.total)}\n`));
                cmds.push(ESC.TEXT_NORMAL);
                cmds.push(ESC.ALIGN_CENTER);
                cmds.push(encodeText(`\n${getCustomFooter()}\n`));
            }
        }

        cmds.push(ESC.LF);
        cmds.push(ESC.LF);
        cmds.push(ESC.LF);
        cmds.push(ESC.CUT);

        const payload = buildReceipt(cmds);
        await printer.print(payload);
        // await printer.disconnect(); // Keep open or close depending on preference
    } catch (e) {
        console.error("Hardware Print Failed:", e);
        // Re-throw to trigger fallback
        throw new Error("Hardware Print Failed");
    }
};

// --- HTML GENERATION (Fallback) ---
const generateReceiptHTML = (data: Order | Order[] | any, type: PrintType, tenant: Tenant | null) => {
    const isKOT = type.includes('kot');
    const isZReport = type === 'z-report';
    const isConsolidated = type === 'consolidated-bill';
    
    // CSS optimized for 80mm Thermal Printers
    // 72mm printable width is standard for 80mm paper
    const css = `
        @page { margin: 0; size: 80mm auto; }
        body { 
            font-family: 'Courier New', monospace; 
            width: 72mm; 
            margin: 0 auto; 
            padding: 5px 0; 
            color: black; 
            background: white; 
            font-weight: 600;
        }
        .text-center { text-align: center; }
        .text-right { text-align: right; }
        .text-left { text-align: left; }
        .font-bold { font-weight: bold; }
        .text-xl { font-size: 18px; }
        .text-lg { font-size: 16px; }
        .text-md { font-size: 14px; }
        .text-sm { font-size: 12px; }
        .text-xs { font-size: 10px; }
        
        .divider { border-bottom: 1px dashed black; margin: 8px 0; }
        .divider-bold { border-bottom: 2px solid black; margin: 8px 0; }
        
        .flex { display: flex; justify-content: space-between; align-items: flex-start; }
        .item-row { display: flex; margin-bottom: 6px; font-size: 12px; }
        .qty { width: 20px; font-weight: bold; font-size: 14px; }
        .name { flex: 1; padding-right: 5px; overflow-wrap: break-word; }
        .price { width: 45px; text-align: right; }
        
        .mods { font-size: 10px; margin-left: 20px; display: block; font-weight: normal; }
        .note { font-size: 12px; font-weight: bold; display: block; margin-top: 2px; text-transform: uppercase; background: black; color: white; padding: 1px 4px; border-radius: 2px; width: fit-content;}
        
        .cut-line { margin-top: 20px; border-top: 1px dotted #ccc; text-align: center; font-size: 10px; padding-top: 5px; }
    `;

    // Z-Report
    if (isZReport) {
        const report = data as Shift & { totalSales: number, orderCount: number, totalExpenses: number };
        return `
        <html><head><title>Z-Report</title><style>${css}</style></head><body>
            <div class="text-center">
                <div class="font-bold text-xl">${tenant?.name.toUpperCase()}</div>
                <div class="text-sm">Z-REPORT (END OF SHIFT)</div>
                <div class="divider-bold"></div>
                <div class="text-left text-sm">
                    <div>SHIFT: #${report.id.slice(-6).toUpperCase()}</div>
                    <div>OP: ${report.openedBy.toUpperCase()}</div>
                    <div>IN: ${new Date(report.startTime).toLocaleTimeString()}</div>
                    <div>OUT: ${new Date(report.endTime!).toLocaleTimeString()}</div>
                </div>
                <div class="divider"></div>
                <div class="flex text-sm"><span>FLOAT</span><span>${formatCurrency(report.openingFloat)}</span></div>
                <div class="flex text-sm"><span>CASH SALES</span><span>${formatCurrency(report.cashSales)}</span></div>
                ${report.totalExpenses > 0 ? `<div class="flex text-sm"><span>EXPENSES</span><span>-${formatCurrency(report.totalExpenses)}</span></div>` : ''}
                <div class="divider"></div>
                <div class="flex text-md font-bold"><span>EXPECTED</span><span>${formatCurrency(report.expectedCash)}</span></div>
                <div class="flex text-md"><span>ACTUAL</span><span>${formatCurrency(report.actualCash!)}</span></div>
                <div class="divider"></div>
                <div class="flex text-lg font-bold"><span>VARIANCE</span><span>${formatCurrency(report.variance!)}</span></div>
                <div class="divider-bold"></div>
                <div class="text-center text-xs">
                    TOTAL ORDERS: ${report.orderCount}<br/>
                    GROSS REVENUE: ${formatCurrency(report.totalSales)}
                </div>
                <div class="cut-line">--- CUT HERE ---</div>
            </div>
        </body></html>`;
    }

    // Standard Receipts
    const order = isConsolidated ? (data as Order[])[0] : (data as Order);
    
    // Item aggregation logic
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
            // Recalculate subtotal
            const orderTotal = o.items.reduce((s, i) => s + (i.price + (i.modifiers?.reduce((m, mod) => m + mod.price, 0) || 0)) * i.quantity, 0);
            subTotal += orderTotal;
        });
    } else {
        subTotal = order.items.reduce((s, i) => s + (i.price + (i.modifiers?.reduce((m, mod) => m + mod.price, 0) || 0)) * i.quantity, 0);
        
        if (type === 'kot-bar') itemsToPrint = order.items.filter(i => ['coffee', 'tea', 'beverage', 'pastry'].includes(i.category));
        else if (type === 'kot-kitchen') itemsToPrint = order.items.filter(i => !['coffee', 'tea', 'beverage', 'pastry'].includes(i.category));
        else itemsToPrint = order.items;
    }

    if (itemsToPrint.length === 0) return null;

    const title = type === 'bill' || isConsolidated ? 'TAX INVOICE' : 'KITCHEN TICKET';

    return `
    <html><head><title>${title}</title><style>${css}</style></head><body>
        <div class="text-center">
            ${!isKOT ? `<div class="font-bold text-xl">${tenant?.name.toUpperCase()}</div>` : ''}
            <div class="text-lg font-bold" style="border: 2px solid black; padding: 2px; margin: 5px 0; display: inline-block;">${title}</div>
            
            ${(order.orderSource && order.orderSource !== 'direct') ? `<div class="text-md font-bold uppercase">VIA ${order.orderSource}</div>` : ''}
            
            <div class="text-left text-sm" style="margin-top: 5px;">
                <div class="flex">
                    <span>${new Date().toLocaleDateString()}</span>
                    <span>${new Date().toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'})}</span>
                </div>
                <div class="flex">
                    <span>ORD: #${order.id.slice(0, 4).toUpperCase()}</span>
                    <span class="text-lg font-bold">${order.orderType === 'dine-in' ? (order.tableId || 'DINE-IN') : order.orderType.toUpperCase()}</span>
                </div>
                ${(!isKOT && order.customerName && order.customerName !== 'Guest') ? `<div class="uppercase mb-1">CUST: ${order.customerName.toUpperCase()}</div>` : ''}
            </div>
        </div>

        <div class="divider-bold"></div>

        <div class="items">
            ${itemsToPrint.map(item => `
                <div class="item-row">
                    <div class="qty">${item.quantity}</div>
                    <div class="name">
                        ${item.name}
                        ${item.modifiers?.length ? `<span class="mods">+ ${item.modifiers.map(m => m.name).join(', ')}</span>` : ''}
                        ${item.notes ? `<span class="note">${item.notes}</span>` : ''}
                    </div>
                    ${!isKOT ? `<div class="price">${formatCurrency((item.price + (item.modifiers?.reduce((s,m)=>s+m.price,0)||0)) * item.quantity)}</div>` : ''}
                </div>
            `).join('')}
        </div>

        <div class="divider"></div>

        ${!isKOT ? `
            <div class="text-right text-md">
                ${order.discount ? `<div class="flex"><span>DISCOUNT</span><span>- ${order.discount.type === 'percent' ? order.discount.value + '%' : formatCurrency(order.discount.value)}</span></div>` : ''}
                <div class="flex text-lg font-bold" style="margin-top: 5px;">
                    <span>TOTAL</span>
                    <span>${formatCurrency(Math.round(subTotal))}</span>
                </div>
            </div>
            
            <div class="divider"></div>
            <div class="text-center text-xs">
                ${getCustomFooter().toUpperCase()}<br/>
            </div>
        ` : `
            <div class="text-center text-sm font-bold">
                *** PREPARE NOW ***
            </div>
        `}
        <div class="cut-line">.</div>
    </body></html>`;
};

// --- PUBLIC PRINT FUNCTION ---
export const printReceipt = async (data: Order | Order[] | any, type: PrintType, tenant: Tenant | null, hardwareDevice?: USBDevice | null) => {
    // 1. Try Hardware Print (WebUSB)
    if (hardwareDevice) {
        try {
            await printViaHardware(data, type, tenant!, hardwareDevice);
            return; // Success
        } catch (e) {
            console.warn("Falling back to browser print due to hardware error");
        }
    }

    // 2. Browser Print Fallback
    const html = generateReceiptHTML(data, type, tenant);
    if (!html) return;

    // iPad / Mobile Safari Fix:
    // window.open() often fails if triggered in async callback (like after API).
    // We try to open a new window first.
    const printWindow = window.open('', '_blank', 'width=400,height=600,toolbar=0,location=0,menubar=0');
    
    if (printWindow) {
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        // Delay to ensure styles render before print dialog
        setTimeout(() => {
            printWindow.print();
            // Optional: Close window after print on mobile to return to app
            // printWindow.close(); 
        }, 500);
    } else {
        // Fallback for blocked popups: Redirect current tab to a data URI (Aggressive but works)
        const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
        if (isMobile) {
             alert("Popup blocked. Please check your browser settings to allow popups for printing.");
        } else {
             alert("Popups are blocked. Please allow popups for this site to print receipts.");
        }
    }
};
