
import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Home } from 'lucide-react';
import { captureError } from '../services/monitoring';

interface Props {
  children?: ReactNode;
}

interface State {
  hasError: boolean;
  error: any; // Relaxed type to handle unknown error shapes
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null
  };

  public static getDerivedStateFromError(error: any): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
    // Send to Sentry with React component stack
    captureError(error, { componentStack: errorInfo.componentStack });
  }

  private getErrorMessage(error: any): string {
      if (!error) return "Unknown Error";
      if (error instanceof Error) return error.message;
      if (typeof error === 'string') return error;
      if (typeof error === 'object') {
          try {
              return JSON.stringify(error, null, 2);
          } catch (e) {
              return "Non-serializable Error Object";
          }
      }
      return String(error);
  }

  public render() {
    if (this.state.hasError) {
      const errorMessage = this.getErrorMessage(this.state.error);

      return (
        <div className="min-h-\[100dvh\] bg-gray-50 flex items-center justify-center p-4">
          <div className="bg-white max-w-lg w-full rounded-2xl shadow-xl border border-gray-100 p-8 text-center">
            <div className="w-16 h-16 bg-red-50 text-red-500 rounded-full flex items-center justify-center mx-auto mb-6">
              <AlertTriangle size={32} />
            </div>
            
            <h1 className="text-2xl font-black text-gray-900 mb-2">System Glitch Detected</h1>
            <p className="text-gray-500 mb-6 leading-relaxed">
              Verve OS encountered an unexpected error. To protect your data, the interface was suspended.
              <br/><span className="text-xs text-gray-400">(Report has been sent to engineering)</span>
            </p>

            <div className="bg-gray-900 p-4 rounded-xl text-left mb-6 overflow-x-auto shadow-inner">
                <code className="text-xs text-red-400 font-mono whitespace-pre-wrap break-all">
                    {errorMessage}
                </code>
            </div>

            <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => window.location.reload()} 
                  className="flex items-center justify-center gap-2 py-3 bg-indigo-600 text-white rounded-xl font-bold hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-200"
                >
                  <RefreshCw size={18} /> Reload App
                </button>
                <button 
                  onClick={() => { localStorage.clear(); window.location.href = '/'; }} 
                  className="flex items-center justify-center gap-2 py-3 bg-white border border-gray-200 text-gray-700 rounded-xl font-bold hover:bg-gray-50 transition-colors"
                >
                  <Home size={18} /> Factory Reset
                </button>
            </div>
          </div>
        </div>
      );
    }

    return (this as any).props.children;
  }
}
