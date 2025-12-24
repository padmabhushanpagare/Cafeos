
import { useCafe } from '../context/CafeContext';
import { UserRole } from '../types';

export const useUserRole = (): UserRole => {
  const { currentUser } = useCafe();
  // Default to 'staff' (safe fallback) or 'counter' if user is undefined (shouldn't happen in protected views)
  return currentUser?.role || 'staff';
};
