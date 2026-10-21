
import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useCafe } from '../../context/CafeContext';

interface VoiceInputProps {
    value: string;
    onChange: (text: string) => void;
    placeholder?: string;
    className?: string;
    as?: 'input' | 'textarea';
    autoFocus?: boolean;
}

export const VoiceInput: React.FC<VoiceInputProps> = ({ 
    value, 
    onChange, 
    placeholder = "Start typing or speak...", 
    className = "",
    as = 'input',
    autoFocus = false
}) => {
    const { showToast } = useCafe();
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef<any>(null);

    // Cleanup on unmount is CRITICAL to prevent "dead mic"
    useEffect(() => {
        return () => {
            if (recognitionRef.current) {
                try {
                    recognitionRef.current.stop();
                } catch(e) {
                    // Ignore errors if already stopped
                }
            }
        };
    }, []);

    const toggleVoice = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
            return;
        }

        if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
            showToast("Voice recognition is not supported in this browser.", "error");
            return;
        }

        // @ts-ignore
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        const recognition = new SpeechRecognition();
        recognitionRef.current = recognition;
        
        recognition.continuous = false; // Stop after one sentence
        recognition.interimResults = false;
        recognition.lang = 'en-IN';

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onerror = (event: any) => {
            console.error("Speech Error", event.error);
            setIsListening(false);
        };

        recognition.onresult = (event: any) => {
            const transcript = event.results[0][0].transcript;
            const newValue = value ? `${value} ${transcript}` : transcript;
            onChange(newValue);
        };

        try {
            recognition.start();
        } catch (e) {
            console.error("Mic start failed", e);
            setIsListening(false);
        }
    };

    const BaseInput = as === 'textarea' ? 'textarea' : 'input';

    return (
        <div className="relative w-full">
            <BaseInput
                value={value}
                onChange={(e: any) => onChange(e.target.value)}
                placeholder={isListening ? "Listening..." : placeholder}
                className={`w-full bg-gray-50 border rounded-xl outline-none focus:ring-2 focus:ring-indigo-500 transition-all ${as === 'textarea' ? 'p-4 min-h-[100px] resize-none' : 'pl-4 pr-12 py-3'} ${isListening ? 'border-red-300 bg-red-50 placeholder-red-400' : 'border-gray-200'} ${className}`}
                autoFocus={autoFocus}
            />
            <button 
                type="button"
                onClick={toggleVoice}
                className={`absolute right-3 ${as === 'textarea' ? 'bottom-3' : 'top-1/2 -translate-y-1/2'} p-2 rounded-lg transition-all ${isListening ? 'bg-red-500 text-white animate-pulse shadow-lg' : 'text-gray-400 hover:bg-gray-200 hover:text-gray-600'}`}
                title="Toggle Voice"
            >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
            </button>
        </div>
    );
};
