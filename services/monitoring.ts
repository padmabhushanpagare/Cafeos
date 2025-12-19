import * as Sentry from '@sentry/react';

let isInitialized = false;

// Helper to safely access environment variables in various environments
const getEnv = (key: string): string | undefined => {
    try {
        // @ts-ignore
        if (typeof import.meta !== 'undefined' && import.meta.env) {
            // @ts-ignore
            return import.meta.env[key];
        }
    } catch (e) {
        // Ignore errors in environments where import.meta is not supported
    }
    
    try {
        // Fallback for Node/Jest/CRA environments
        // @ts-ignore
        if (typeof process !== 'undefined' && process.env) {
            // @ts-ignore
            return process.env[key] || process.env[`REACT_APP_${key}`];
        }
    } catch (e) {
        // Ignore errors
    }
    
    return undefined;
};

export const initMonitoring = () => {
    const dsn = getEnv('VITE_SENTRY_DSN');
    const mode = getEnv('MODE') || 'development';
    
    if (dsn && !isInitialized) {
        try {
            Sentry.init({
                dsn,
                integrations: [
                    Sentry.browserTracingIntegration(),
                    Sentry.replayIntegration(),
                ],
                // Performance Monitoring
                tracesSampleRate: 1.0, 
                // Session Replay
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
