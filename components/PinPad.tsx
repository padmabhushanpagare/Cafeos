
import React, { useState, useEffect } from 'react';
import { X, ArrowLeft, Lock, ShieldCheck } from 'lucide-react';

interface PinPadProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: (pin: string) => void | Promise<void>;
    title?: string;
    description?: string;
    validate?: (pin: string) => boolean; // Optional local validation
}

// Default fallback
const MASTER_PIN = '1234'; 

export const PinPad: React.FC<PinPadProps> = ({ isOpen, onClose, onSuccess, title = "Manager Authorization", description = "Enter 4-digit PIN", validate }) => {
    const [pin, setPin] = useState('');
    const [error, setError] = useState(false);
    const [shake, setShake] = useState(false);
    const [verifying, setVerifying] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setPin('');
            setError(false);
            setVerifying(false);
        }
    }, [isOpen]);

    const handleNum = (num: string) => {
        if (pin.length < 4) {
            const newPin = pin + num;
            setPin(newPin);
            setError(false);
            
            // Auto submit on 4th digit for better UX
            if (newPin.length === 4) {
                // Short delay to let the UI update the 4th dot
                setTimeout(() => submitPin(newPin), 100);
            }
        }
    };

    const handleClear = () => {
        setPin(prev => prev.slice(0, -1));
    };

    const submitPin = async (value: string) => {
        setVerifying(true);
        try {
            // Use custom validator if provided, else use Master PIN
            const isValid = validate ? validate(value) : value === MASTER_PIN;
            
            if (isValid) {
                await onSuccess(value);
                onClose();
            } else {
                triggerError();
            }
        } catch (e) {
            triggerError();
        } finally {
            setVerifying(false);
        }
    };

    const triggerError = () => {
        setError(true);
        setShake(true);
        setTimeout(() => {
            setShake(false);
            setPin('');
        }, 500);
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in">
            <div className={`bg-gray-900 w-full max-w-xs rounded-3xl shadow-2xl border border-gray-800 overflow-hidden flex flex-col animate-in zoom-in-95 ${shake ? 'translate-x-[-5px] transition-transform' : ''}`}>
                
                {/* Header */}
                <div className="p-6 pb-2 text-center">
                    <div className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto mb-4 border transition-colors ${error ? 'bg-red-900/30 border-red-500/50 text-red-500' : 'bg-gray-800 border-gray-700 text-emerald-500'}`}>
                        <Lock size={20} />
                    </div>
                    <h3 className="text-white font-bold text-lg">{title}</h3>
                    <p className="text-gray-400 text-xs mt-1">{description}</p>
                </div>

                {/* PIN Display */}
                <div className="flex justify-center gap-3 py-6">
                    {[0, 1, 2, 3].map(i => (
                        <div key={i} className={`w-4 h-4 rounded-full transition-all duration-200 ${i < pin.length ? (error ? 'bg-red-500' : 'bg-emerald-500') : 'bg-gray-700'}`} />
                    ))}
                </div>

                {/* Numpad */}
                <div className="grid grid-cols-3 gap-3 p-6 pt-0">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9].map(num => (
                        <button 
                            key={num} 
                            onClick={() => handleNum(num.toString())}
                            disabled={verifying}
                            className="h-16 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xl transition-colors active:scale-95 disabled:opacity-50"
                        >
                            {num}
                        </button>
                    ))}
                    <button onClick={onClose} className="h-16 rounded-xl bg-gray-800/50 hover:bg-gray-800 text-gray-400 transition-colors flex items-center justify-center">
                        <X size={24} />
                    </button>
                    <button onClick={() => handleNum('0')} disabled={verifying} className="h-16 rounded-xl bg-gray-800 hover:bg-gray-700 text-white font-bold text-xl transition-colors active:scale-95 disabled:opacity-50">0</button>
                    <button onClick={handleClear} className="h-16 rounded-xl bg-gray-800/50 hover:bg-gray-800 text-gray-400 transition-colors flex items-center justify-center">
                        <ArrowLeft size={24} />
                    </button>
                </div>
            </div>
        </div>
    );
};
