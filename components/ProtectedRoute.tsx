
import React from 'react';
import { useUserRole } from '../hooks/useUserRole';
import { UserRole } from '../types';
import { Unauthorized } from './Unauthorized';

interface ProtectedRouteProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const role = useUserRole();

  // Check if the current role is in the allowed list
  // We explicitly handle 'counter' and 'staff' as synonymous for backward compatibility if needed,
  // but strict check is better security. 
  if (!allowedRoles.includes(role)) {
    return <Unauthorized />;
  }

  return <>{children}</>;
};
