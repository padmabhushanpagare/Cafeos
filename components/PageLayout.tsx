import React, { ReactNode } from 'react';

interface PageLayoutProps {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  noPadding?: boolean;
}

export const PageLayout: React.FC<PageLayoutProps> = ({ 
  title, 
  subtitle, 
  actions, 
  children, 
  className = "bg-gray-50",
  noPadding = false
}) => {
  return (
    <div className={`h-screen overflow-y-auto ${className} flex flex-col`}>
      <div className={`flex-shrink-0 ${noPadding ? 'p-6 pb-0' : 'p-8 pb-4'}`}>
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-3xl font-bold text-gray-900 tracking-tight leading-tight">{title}</h2>
            {subtitle && <p className="text-gray-500 mt-1 font-medium text-sm">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-3">{actions}</div>}
        </header>
      </div>
      <div className={`flex-1 ${noPadding ? '' : 'p-8 pt-0'} animate-fade-in`}>
        {children}
      </div>
    </div>
  );
};