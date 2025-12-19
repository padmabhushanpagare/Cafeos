
import React, { useState, useEffect } from 'react';
import { useCafe } from '../context/CafeContext';
import { DollarSign, Lock, AlertTriangle, CheckCircle, X, Printer, Loader2 } from 'lucide-react';
import { printReceipt } from '../utils/printService';
import { api } from '../services/api';
import { Shift } from '../types';

interface ShiftManagerProps {
    onClose: () => void;
}

export const ShiftManager: React.FC<ShiftManagerProps> = ({ onClose }) => {
    const { activeShift, startShift, endShift, currentTenant } = useCafe();
    const [step, setStep] = useState<'open' | 'close' | 'summary'>(activeShift ? 'close' : 'open');
    const [floatAmount, setFloatAmount] = useState('');
    const [closingCash, setClosingCash] = useState('');
    const [notes, setNotes] = useState('');
    const [processing, setProcessing] = useState(false);
    const [closedShiftData, setClosedShiftData] = useState<Shift | null>(null);
    
    // Server-Side Stats State
    const [stats, setStats] = useState({ cashSales: 0, totalSales: 0, expectedCash: 0, orderCount: 0, totalExpenses: 0 });
    const [loadingStats, setLoadingStats] = useState(false);

    // Fetch accurate stats on mount if shift is active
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
        setProcessing(true);
        try {
            await startShift(Number(floatAmount) || 0);
            onClose();
        } catch (e) {
            alert("Failed to start shift");
        } finally {
            setProcessing(false);
        }
    };

    const handleCloseShift = async (e: React.FormEvent) => {
        e.preventDefault();
        setProcessing(true);
        try {
            const shift = await endShift(Number(closingCash), notes);
            setClosedShiftData(shift);
            setStep('summary');
        } catch (e) {
            alert("Failed to close shift");
            setProcessing(false);
        }
    };

    const handlePrintZReport = () => {
        if (closedShiftData && currentTenant) {
            printReceipt(closedShiftData, 'z-report', currentTenant);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 flex flex-col">
                <div className="p-6 border-b border-gray-100 flex justify-between items-center bg-gray-900 text-white">
                    <h3 className="text-lg font-bold flex items-center gap-2">
                        {step === 'open' && <><DollarSign size={20} /> Open Register</>}
                        {step === 'close' && <><Lock size={20} /> Close Register</>}
                        {step === 'summary' && <><CheckCircle size={20} /> Shift Closed</>}
                    </h3>
                    <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-full transition-colors"><X size={20} /></button>
                </div>

                <div className="p-6">
                    {step === 'open' && (
                        <form onSubmit={handleOpenShift} className="space-y-6">
                            <div className="bg-blue-50 p-4 rounded-xl text-sm text-blue-800 border border-blue-100">
                                Enter the amount of cash currently in the drawer to start the shift.
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">Opening Float (₹)</label>
                                <input 
                                    type="number" 
                                    autoFocus
                                    className="w-full text-2xl font-bold p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-900 outline-none"
                                    placeholder="0"
                                    value={floatAmount}
                                    onChange={e => setFloatAmount(e.target.value)}
                                />
                            </div>
                            <button type="submit" disabled={processing} className="w-full py-4 bg-green-600 text-white font-bold rounded-xl hover:bg-green-700 shadow-lg transition-all flex justify-center items-center gap-2">
                                {processing ? <Loader2 className="animate-spin" /> : 'Start Shift'}
                            </button>
                        </form>
                    )}

                    {step === 'close' && (
                        <form onSubmit={handleCloseShift} className="space-y-6">
                            <div className="grid grid-cols-2 gap-4 text-sm mb-4">
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <span className="block text-gray-500 text-xs uppercase font-bold">Opening</span>
                                    <span className="block text-lg font-bold text-gray-900">₹{activeShift?.openingFloat}</span>
                                </div>
                                <div className="p-3 bg-gray-50 rounded-lg border border-gray-100">
                                    <span className="block text-gray-500 text-xs uppercase font-bold">Cash Sales</span>
                                    <span className="block text-lg font-bold text-green-600">
                                        {loadingStats ? <Loader2 size={16} className="animate-spin" /> : `+₹${stats.cashSales}`}
                                    </span>
                                </div>
                            </div>
                            
                            {stats.totalExpenses > 0 && (
                                <div className="p-3 bg-red-50 rounded-lg border border-red-100 flex justify-between items-center text-sm">
                                    <span className="text-red-700 font-bold uppercase">Less Expenses</span>
                                    <span className="font-bold text-red-700">-₹{stats.totalExpenses}</span>
                                </div>
                            )}
                            
                            <div className="p-4 bg-gray-100 rounded-xl text-center mb-6">
                                <span className="block text-gray-500 text-xs uppercase font-bold mb-1">Expected In Drawer</span>
                                <span className="block text-3xl font-black text-gray-900">
                                    {loadingStats ? <Loader2 size={32} className="animate-spin mx-auto" /> : `₹${stats.expectedCash}`}
                                </span>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">Actual Counted Cash (₹)</label>
                                <input 
                                    type="number" 
                                    autoFocus
                                    required
                                    className="w-full text-2xl font-bold p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-900 outline-none"
                                    placeholder="0"
                                    value={closingCash}
                                    onChange={e => setClosingCash(e.target.value)}
                                />
                            </div>
                            
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-2">Notes</label>
                                <textarea 
                                    className="w-full p-3 border border-gray-300 rounded-xl focus:ring-2 focus:ring-gray-900 outline-none text-sm"
                                    placeholder="Any discrepancies?"
                                    rows={2}
                                    value={notes}
                                    onChange={e => setNotes(e.target.value)}
                                />
                            </div>

                            <button type="submit" disabled={processing || loadingStats} className="w-full py-4 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 shadow-lg transition-all flex justify-center items-center gap-2">
                                {processing ? <Loader2 className="animate-spin" /> : 'Close Shift & Print Z-Report'}
                            </button>
                        </form>
                    )}

                    {step === 'summary' && closedShiftData && (
                        <div className="text-center space-y-6">
                            <div className="w-16 h-16 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
                                <CheckCircle size={32} />
                            </div>
                            <h3 className="text-2xl font-bold text-gray-900">Shift Closed</h3>
                            
                            <div className="space-y-2 text-sm border-t border-b border-gray-100 py-4">
                                <div className="flex justify-between"><span>Expected</span><span className="font-bold">₹{closedShiftData.expectedCash}</span></div>
                                <div className="flex justify-between"><span>Actual</span><span className="font-bold">₹{closedShiftData.actualCash}</span></div>
                                <div className="flex justify-between text-red-600"><span>Variance</span><span className="font-bold">₹{closedShiftData.variance}</span></div>
                            </div>

                            <button onClick={handlePrintZReport} className="w-full py-3 bg-gray-900 text-white font-bold rounded-xl hover:bg-black shadow-lg flex items-center justify-center gap-2">
                                <Printer size={18} /> Reprint Z-Report
                            </button>
                            <button onClick={onClose} className="w-full py-3 text-gray-500 font-bold hover:bg-gray-100 rounded-xl">
                                Dismiss
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};
