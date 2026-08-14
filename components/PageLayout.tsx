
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
    <div className={`h-full overflow-y-auto ${className} flex flex-col`}>
      <div className={`flex-shrink-0 ${noPadding ? 'p-4 pl-16 md:p-6 md:pl-6 pb-0' : 'p-4 pl-16 md:p-8 md:pl-8 pb-2 md:pb-4'}`}>
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-gray-900 tracking-tight leading-tight">{title}</h2>
            {subtitle && <p className="text-gray-500 mt-1 font-medium text-sm">{subtitle}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2 md:gap-3">{actions}</div>}
        </header>
      </div>
      <div className={`flex-1 ${noPadding ? '' : 'p-4 md:p-8 pt-0'} animate-fade-in`}>
        {children}
      </div>
    </div>
  );
};
