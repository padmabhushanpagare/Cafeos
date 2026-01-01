
let audioCtx: AudioContext | null = null;

// Lazy-load Audio Context to respect browser autoplay policies
export const initAudio = () => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    return audioCtx;
};

// Must be called from a user interaction event (click/touchstart)
export const unlockAudio = () => {
    const ctx = initAudio();
    if (ctx.state === 'suspended') {
        ctx.resume().catch(e => console.warn("Audio unlock failed:", e));
    }
};

export const playSound = (type: 'beep' | 'ding') => {
    try {
        const ctx = initAudio();
        
        // Safety check: if context is still suspended (no user interaction yet), don't error out
        if (ctx.state === 'suspended') {
            // Attempt auto-resume (works in some browsers if triggered by code flow initiated by UI)
            ctx.resume().catch(() => {}); 
            return;
        }

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        
        osc.connect(gain);
        gain.connect(ctx.destination);
        
        if (type === 'beep') {
            // High pitch short beep (POS Action)
            osc.type = 'sine';
            osc.frequency.setValueAtTime(880, ctx.currentTime);
            gain.gain.setValueAtTime(0.1, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.1);
            osc.start();
            osc.stop(ctx.currentTime + 0.1);
        } else {
            // Lower pitch chime (Kitchen Alert)
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(600, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(400, ctx.currentTime + 0.5);
            gain.gain.setValueAtTime(0.3, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.00001, ctx.currentTime + 0.8);
            osc.start();
            osc.stop(ctx.currentTime + 0.8);
        }
    } catch(e) {
        console.error("Audio playback failed", e);
    }
};
