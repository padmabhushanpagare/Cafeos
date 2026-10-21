import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { DollarSign, Lock, AlertTriangle, CheckCircle, X, Printer, Loader2, Calculator, Info } from 'lucide-react';
import { api } from '../services/api';
import { Shift } from '../types';

interface ShiftManagerProps {
    onClose: () => void;
}

export const ShiftManager: React.FC<ShiftManagerProps> = ({ onClose }) => {
    const { activeShift, startShift, endShift, currentTenant, triggerPrint } = useCafe();
    const [step, setStep] = useState<'open' | 'close' | 'summary'>(activeShift ? 'close' : 'open');
    const [floatAmount, setFloatAmount] = useState('');
    const [closingCash, setClosingCash] = useState('');
    const [notes, setNotes] = useState('');
    const [processing, setProcessing] = useState(false);
    const [closedShiftData, setClosedShiftData] = useState<Shift | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [confirmZeroFloat, setConfirmZeroFloat] = useState(false);
    
    // Server-Side Stats State
    const [stats, setStats] = useState({ cashSales: 0, totalSales: 0, expectedCash: 0, orderCount: 0, totalExpenses: 0 });
    const [loadingStats, setLoadingStats] = useState(false);

    useEffect(() => {
        if (activeShift && currentTenant && step === 'close') {
            setLoadingStats(true);
            api.getShiftStats(currentTenant.id, activeShift.startTime, activeShift.openingFloat, Date.now(), activeShift.id)
               .then(data => setStats(data))
               .finally(() => setLoadingStats(false));
        }
    }, [activeShift, currentTenant, step]);

    const handleOpenShift = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        const amt = Number(floatAmount);
        if (isNaN(amt)) return;
        
        if (amt === 0 && !confirmZeroFloat) {
            setConfirmZeroFloat(true);
            return;
        }

        setProcessing(true);
        try {
            await startShift(amt);
            onClose();
        } catch (err: any) {
            console.error("Shift Start Error:", err);
            setErrorMsg(err.message || "An unexpected error occurred while opening the drawer.");
        } finally {
            setProcessing(false);
        }
    };

    const handleCloseShift = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setProcessing(true);
        try {
            const shift = await endShift(Number(closingCash), notes);
            setClosedShiftData(shift);
            setStep('summary');
        } catch (err: any) {
            setErrorMsg(err.message || "Failed to close shift. Please check your network.");
            setProcessing(false);
        }
    };

    const handlePrintZReport = () => {
        if (closedShiftData && currentTenant) {
            triggerPrint(closedShiftData, 'z-report');
        }
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-in fade-in">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 flex flex-col border border-gray-100">
                <div className="p-6 flex justify-between items-center bg-gray-900 text-white">
                    <div className="flex items-center gap-3">
                        <div className={`p-2 rounded-xl ${activeShift ? 'bg-orange-500' : 'bg-emerald-500'}`}>
                            {activeShift ? <Lock size={20} /> : <Calculator size={20} />}
                        </div>
                        <h3 className="text-xl font-bold uppercase tracking-tight">
                            {step === 'open' && "Open Register"}
                            {step === 'close' && "Close Register"}
                            {step === 'summary' && "Shift Closed"}
                        </h3>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors"><X size={20} /></button>
                </div>

                <div className="p-8">
                    {errorMsg && (
                        <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-2xl flex items-start gap-3 animate-slide-up">
                            <AlertTriangle size={20} className="text-red-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-sm font-bold text-red-900">Operation Failed</p>
                                <p className="text-xs text-red-700 font-medium leading-relaxed">{errorMsg}</p>
                            </div>
                        </div>
                    )}

                    {step === 'open' && (
                        <form onSubmit={handleOpenShift} className="space-y-8">
                            <div className="text-center">
                                <p className="text-gray-500 font-medium mb-6">Count the cash in your drawer and enter the total below to start your shift.</p>
                                <div className="relative">
                                    <span className="absolute left-6 top-1/2 -translate-y-1/2 text-3xl font-bold text-gray-300">₹</span>
                                    <input 
                                        type="number" 
                                        autoFocus
                                        className="w-full text-5xl font-black p-6 pl-12 bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-emerald-500 focus:bg-white outline-none transition-all text-center"
                                        placeholder="0"
                                        value={floatAmount}
                                        onChange={e => { setFloatAmount(e.target.value); setConfirmZeroFloat(false); }}
                                    />
                                </div>
                            </div>

                            {confirmZeroFloat && (
                                <div className="bg-amber-50 p-4 rounded-xl flex items-start gap-3 border border-amber-200 animate-fade-in">
                                    <AlertTriangle size={20} className="text-amber-600 shrink-0 mt-0.5" />
                                    <p className="text-xs text-amber-800 leading-relaxed font-bold">
                                        Starting with ₹0 cash in drawer. Click the button below again to confirm.
                                    </p>
                                </div>
                            )}

                            <div className="bg-emerald-50 p-4 rounded-xl flex items-start gap-3 border border-emerald-100">
                                <Info size={20} className="text-emerald-600 shrink-0 mt-0.5" />
                                <p className="text-xs text-emerald-800 leading-relaxed font-medium">
                                    Starting a shift creates a secure audit trail. All sales from this point will be attributed to your session for end-of-day verification.
                                </p>
                            </div>

                            <button 
                                type="submit" 
                                disabled={processing} 
                                className={`w-full py-5 text-white font-black text-xl rounded-2xl shadow-xl transition-all flex justify-center items-center gap-3 disabled:opacity-50 ${confirmZeroFloat ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-200' : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'}`}
                            >
                                {processing ? <Loader2 className="animate-spin" /> : (confirmZeroFloat ? 'CONFIRM ₹0 & OPEN DRAWER' : 'OPEN DRAWER')}
                            </button>
                        </form>
                    )}

                    {step === 'close' && (
                        <form onSubmit={handleCloseShift} className="space-y-6">
                            <div className="grid grid-cols-2 gap-4 mb-4">
                                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                    <span className="block text-gray-400 text-[10px] uppercase font-black tracking-widest mb-1">Opening Float</span>
                                    <span className="block text-xl font-bold text-gray-900">₹{activeShift?.openingFloat}</span>
                                </div>
                                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                                    <span className="block text-gray-400 text-[10px] uppercase font-black tracking-widest mb-1">Total Sales</span>
                                    <span className="block text-xl font-bold text-emerald-600">
                                        {loadingStats ? <Loader2 size={16} className="animate-spin" /> : `₹${stats.totalSales}`}
                                    </span>
                                </div>
                            </div>
                            
                            <div className="p-6 bg-gray-900 rounded-3xl text-center mb-6 shadow-xl">
                                <span className="block text-gray-400 text-xs uppercase font-bold mb-2">Expected Cash in Drawer</span>
                                <span className="block text-4xl font-black text-white">
                                    {loadingStats ? <Loader2 size={32} className="animate-spin mx-auto" /> : `₹${stats.expectedCash}`}
                                </span>
                            </div>

                            <div>
                                <label className="block text-xs font-black text-gray-400 uppercase tracking-widest mb-2 ml-1">Actual Physical Cash (₹)</label>
                                <input 
                                    type="number" 
                                    autoFocus
                                    required
                                    className="w-full text-3xl font-black p-4 bg-gray-50 border-2 border-gray-100 rounded-2xl focus:border-orange-500 focus:bg-white outline-none transition-all text-center"
                                    placeholder="Enter Amount"
                                    value={closingCash}
                                    onChange={e => setClosingCash(e.target.value)}
                                />
                            </div>
                            
                            <button type="submit" disabled={processing || loadingStats} className="w-full py-5 bg-orange-600 text-white font-black text-xl rounded-2xl hover:bg-orange-700 shadow-xl shadow-orange-200 transition-all flex justify-center items-center gap-3">
                                {processing ? <Loader2 className="animate-spin" /> : 'CLOSE & PRINT Z-REPORT'}
                            </button>
                        </form>
                    )}

                    {step === 'summary' && closedShiftData && (
                        <div className="text-center space-y-8">
                            <div className="w-24 h-24 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto shadow-inner">
                                <CheckCircle size={48} strokeWidth={3} />
                            </div>
                            <div>
                                <h3 className="text-3xl font-black text-gray-900">Shift Settled</h3>
                                <p className="text-gray-500 font-medium">Session recorded successfully.</p>
                            </div>
                            
                            <div className="bg-gray-50 rounded-2xl p-6 space-y-3">
                                <div className="flex justify-between text-gray-600"><span>Expected</span><span className="font-bold">₹{closedShiftData.expectedCash}</span></div>
                                <div className="flex justify-between text-gray-600"><span>Actual</span><span className="font-bold">₹{closedShiftData.actualCash}</span></div>
                                <div className={`flex justify-between pt-3 border-t border-gray-200 font-black text-lg ${closedShiftData.variance! < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                                    <span>Variance</span>
                                    <span>₹{closedShiftData.variance}</span>
                                </div>
                            </div>

                            <div className="flex flex-col gap-3">
                                <button onClick={handlePrintZReport} className="w-full py-4 bg-gray-900 text-white font-bold rounded-2xl hover:bg-black shadow-lg flex items-center justify-center gap-2">
                                    <Printer size={20} /> Reprint Z-Report
                                </button>
                                <button onClick={onClose} className="w-full py-4 text-gray-400 font-bold hover:text-gray-600">
                                    Dismiss
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};