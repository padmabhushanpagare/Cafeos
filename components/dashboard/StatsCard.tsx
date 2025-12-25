
import React from 'react';
import { LucideIcon } from 'lucide-react';

interface StatsCardProps {
  label: string;
  value: string;
  sub?: string;
  icon: LucideIcon;
  iconColor: string;
  iconBg: string;
  delay?: number;
}

export const StatsCard: React.FC<StatsCardProps> = ({ label, value, sub, icon: Icon, iconColor, iconBg, delay = 0 }) => {
  return (
    <div 
      className="bg-white p-6 rounded-2xl shadow-[0_2px_10px_-4px_rgba(0,0,0,0.05)] border border-gray-100 hover:border-gray-200 transition-all group animate-slide-up" 
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex justify-between items-start mb-3">
        <div className={`p-3.5 rounded-2xl ${iconBg} ${iconColor} transition-transform group-hover:scale-110`}>
          <Icon size={22} strokeWidth={2.5} />
        </div>
      </div>
      <div>
        <h3 className="text-2xl font-black mb-1 text-gray-900 truncate">{value}</h3>
        <div className="flex justify-between items-center">
          <p className="text-sm text-gray-500 font-bold">{label}</p>
          {sub && <p className="text-xs text-gray-400 font-medium">{sub}</p>}
        </div>
      </div>
    </div>
  );
};
