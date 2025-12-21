
import * as Sentry from '@sentry/react';

let isInitialized = false;

const getEnv = (key: string): string | undefined => {
    // 1. Try global process (shimmed in index.html)
    if (typeof window !== 'undefined' && (window as any).process?.env) {
        return (window as any).process.env[key];
    }
    
    // 2. Try Vite's import.meta.env
    try {
        // @ts-ignore
        if (typeof import.meta !== 'undefined' && import.meta.env) {
            // @ts-ignore
            return import.meta.env[key] || import.meta.env[`VITE_${key}`];
        }
    } catch (e) {}
    
    return undefined;
};

export const initMonitoring = () => {
    const dsn = getEnv('SENTRY_DSN'); // Checking safe key
    const mode = getEnv('MODE') || 'development';
    
    if (dsn && !isInitialized) {
        try {
            Sentry.init({
                dsn,
                integrations: [
                    Sentry.browserTracingIntegration(),
                    Sentry.replayIntegration(),
                ],
                tracesSampleRate: 1.0, 
                replaysSessionSampleRate: 0.1, 
                replaysOnErrorSampleRate: 1.0, 
                environment: mode,
            });
            isInitialized = true;
            console.log("%c[VERVE] Remote Monitoring Active 📡", "color: #8b5cf6; font-weight: bold;");
        } catch (e) {
            console.error("Failed to initialize Sentry", e);
        }
    }
};

export const captureError = (error: any, context?: Record<string, any>) => {
    if (isInitialized) {
        Sentry.captureException(error, { extra: context });
    }
};
