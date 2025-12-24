
import React from 'react';
import { ShieldAlert, ArrowLeft } from 'lucide-react';
import { useCafe } from '../context/CafeContext';
import { AppView } from '../types';

export const Unauthorized: React.FC = () => {
  const { setView } = useCafe();

  return (
    <div className="flex flex-col items-center justify-center h-full text-center p-8">
      <div className="bg-red-50 p-6 rounded-full mb-6">
        <ShieldAlert size={64} className="text-red-600" />
      </div>
      <h1 className="text-3xl font-black text-gray-900 mb-2">Access Denied</h1>
      <p className="text-gray-500 max-w-md mb-8 text-lg">
        You do not have the required permissions to view this page. Please contact your manager if this is an error.
      </p>
      <button 
        onClick={() => setView(AppView.POS)}
        className="flex items-center gap-2 px-6 py-3 bg-gray-900 text-white rounded-xl font-bold hover:bg-black transition-colors shadow-lg"
      >
        <ArrowLeft size={20} /> Back to POS
      </button>
    </div>
  );
};
