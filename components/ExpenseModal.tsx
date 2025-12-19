
import React, { useState } from 'react';
import { X, DollarSign, Tag, FileText, Loader2 } from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import { api } from '../services/api';

interface ExpenseModalProps {
    onClose: () => void;
}

export const ExpenseModal: React.FC<ExpenseModalProps> = ({ onClose }) => {
    const { activeShift, currentTenant, currentUser } = useCafe();
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const [category, setCategory] = useState('supplies');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!activeShift || !currentTenant || !currentUser || !amount) return;

        setIsSubmitting(true);
        try {
            await api.addExpense(
                currentTenant.id,
                activeShift.id,
                parseFloat(amount),
                reason,
                category,
                currentUser.name
            );
            onClose();
        } catch (e) {
            alert("Failed to log expense.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in-95">
                <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-red-50">
                    <h3 className="text-lg font-bold text-red-900 flex items-center gap-2">
                        <DollarSign size={20} /> Petty Cash
                    </h3>
                    <button onClick={onClose} className="p-1 hover:bg-white/50 rounded-full transition-colors"><X size={20} className="text-red-900" /></button>
                </div>
                
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Amount (₹)</label>
                        <input 
                            type="number" 
                            autoFocus
                            required
                            min="1"
                            className="w-full p-3 text-2xl font-bold bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-red-500"
                            value={amount}
                            onChange={e => setAmount(e.target.value)}
                            placeholder="0"
                        />
                        <p className="text-xs text-gray-400 mt-1">This will be deducted from the drawer.</p>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Category</label>
                        <div className="relative">
                            <Tag className="absolute left-3 top-3 text-gray-400" size={16} />
                            <select 
                                value={category} 
                                onChange={e => setCategory(e.target.value)}
                                className="w-full pl-10 p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-red-500 text-sm font-medium appearance-none"
                            >
                                <option value="supplies">Supplies (Milk, Ice, etc.)</option>
                                <option value="salary">Daily Wages / Advance</option>
                                <option value="maintenance">Repairs & Maintenance</option>
                                <option value="other">Other</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase mb-1">Description</label>
                        <div className="relative">
                            <FileText className="absolute left-3 top-3 text-gray-400" size={16} />
                            <input 
                                type="text" 
                                required
                                placeholder="e.g. Bought 5L Milk"
                                value={reason}
                                onChange={e => setReason(e.target.value)}
                                className="w-full pl-10 p-3 bg-white border border-gray-200 rounded-xl outline-none focus:ring-2 focus:ring-red-500 text-sm font-medium"
                            />
                        </div>
                    </div>

                    <button 
                        type="submit" 
                        disabled={isSubmitting || !amount}
                        className="w-full py-3 bg-red-600 text-white font-bold rounded-xl hover:bg-red-700 shadow-lg shadow-red-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        {isSubmitting ? <Loader2 size={18} className="animate-spin" /> : 'Log Expense'}
                    </button>
                </form>
            </div>
        </div>
    );
};
