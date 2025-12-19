
import { captureError } from '../services/monitoring';

export const logger = {
  info: (category: string, message: string, data?: any) => {
    console.log(`%c[VERVE][${category}] ℹ️ ${message}`, 'color: #3b82f6; font-weight: bold;', data || '');
  },
  success: (category: string, message: string, data?: any) => {
    console.log(`%c[VERVE][${category}] ✅ ${message}`, 'color: #10b981; font-weight: bold;', data || '');
  },
  warn: (category: string, message: string, data?: any) => {
    console.warn(`%c[VERVE][${category}] ⚠️ ${message}`, 'color: #f59e0b; font-weight: bold;', data || '');
  },
  error: (category: string, message: string, error?: any) => {
    console.error(`%c[VERVE][${category}] ❌ ${message}`, 'color: #ef4444; font-weight: bold;', error || '');
    // Send to Sentry
    captureError(error, { category, message });
  }
};
