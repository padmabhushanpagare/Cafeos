
export type TenantId = string; // UUID
export type UserRole = 'owner' | 'manager' | 'staff' | 'counter' | 'kitchen';

export interface SubOutlet {
  id: string;
  name: string;
  categories: string[]; // List of categories visible to this outlet
  receiptHeader?: string; // Override receipt title
  receiptSubHeader?: string;
  themeColor?: string; // Optional override
}

export interface Tenant {
  id: TenantId;
  name: string;
  type: string;
  themeColor: string;
  subOutlets?: SubOutlet[]; // Generic configuration for multi-brand outlets
}

export interface User {
  id: string;
  email?: string;
  name: string;
  role: UserRole;
  tenantId: TenantId; // Critical for RLS
  token?: string;
}

export interface AuthCredentials {
  email: string;
  password: string;
}

export interface SignupCredentials extends AuthCredentials {
  name: string;
  workspaceName?: string;
  role?: UserRole;
}

export interface RecipeIngredient {
  inventoryItemId: string;
  quantity: number;
}

export interface ModifierOption {
  name: string;
  price: number;
  recipe?: RecipeIngredient[];
}

export interface ModifierGroup {
  id: string;
  name: string;
  selectionType: 'single' | 'multiple';
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  tenantId: TenantId;
  outletId?: string; // NEW: Link to specific outlet (null if global)
  name: string;
  description: string;
  price: number;
  category: 'coffee' | 'tea' | 'pastry' | 'food' | 'meal-box' | 'chinese' | 'pizza' | 'burger' | 'chaat' | 'tobacco' | 'beverage';
  image?: string;
  inStock: boolean;
  recipe?: RecipeIngredient[];
  modifierGroups?: ModifierGroup[];
}

export interface Modifier {
  name: string;
  price: number;
  category: 'milk' | 'syrup' | 'option';
  recipe?: RecipeIngredient[];
  inventoryItemId?: string;
  deductQty?: number;
}

export interface OrderItem extends MenuItem {
  quantity: number;
  modifiers?: Modifier[];
  notes?: string;
  isCustom?: boolean; // Flag for ad-hoc items not in DB
}

export type PaymentMethod = 'cash' | 'upi' | 'card';
export type OrderType = 'dine-in' | 'takeaway' | 'delivery';
export type OrderSource = 'direct' | 'zomato' | 'swiggy' | 'uber-eats' | 'qr';

export interface Order {
  id: string;
  orderNumber?: string; // Readable ID (e.g. ORD-230501-123)
  tenantId: TenantId;
  userId?: string; // Links to Employee/User who placed it
  items: OrderItem[];
  total: number;
  status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled' | 'refunded';
  timestamp: number;
  customerName?: string;
  customerId?: string;
  paymentMethod: PaymentMethod;
  tenderedAmount?: number;
  change?: number;
  orderType: OrderType;
  orderSource?: OrderSource;
  tableId?: string;
  discount?: { type: 'percent' | 'fixed', value: number, reason?: string };
  pointsEarned?: number;
  pointsRedeemed?: number;
}

export interface InventoryItem {
  id: string;
  tenantId: TenantId;
  name: string;
  quantity: number;
  unit: 'kg' | 'g' | 'l' | 'ml' | 'pc'; // Strict union
  threshold: number;
  costPerUnit: number;
  category?: string;
}

export interface InventoryLog {
  id: number;
  tenantId: TenantId;
  itemName: string;
  qty: number;
  type: 'in' | 'out' | 'waste';
  timestamp: string;
  user: string;
  supplier?: string;
}

export interface Customer {
  id: string;
  tenantId: TenantId;
  name: string;
  phone: string;
  totalVisits: number;
  totalSpent: number;
  lastVisit: number;
  loyaltyPoints: number;
}

export interface Reservation {
  id: string;
  tenantId: TenantId;
  customerName: string;
  phone: string;
  tableId?: string;
  guests: number;
  time: number;
  notes?: string;
  status: 'confirmed' | 'seated' | 'cancelled';
}

export interface Expense {
  id: string;
  tenantId: TenantId;
  shiftId: string;
  amount: number;
  reason: string;
  category: 'supplies' | 'salary' | 'maintenance' | 'other';
  timestamp: number;
  userName: string;
}

export interface Shift {
  id: string;
  tenantId: TenantId;
  openedBy: string;
  startTime: number;
  endTime?: number;
  openingFloat: number;
  cashSales: number;
  expectedCash: number;
  actualCash?: number;
  variance?: number;
  status: 'open' | 'closed';
  notes?: string;
  totalSales?: number;
  orderCount?: number;
  totalExpenses?: number;
}

export interface Employee {
  id: string;
  tenantId: TenantId;
  userId?: string;
  name: string;
  role: UserRole;
  pin: string;
  hourlyRate: number;
  isClockedIn: boolean;
  lastClockIn?: number;
}

export interface TimeEntry {
  id: string;
  tenantId: TenantId;
  employeeId: string;
  employeeName: string;
  clockIn: number;
  clockOut?: number;
  duration?: number;
  earned?: number;
}

export interface TableNode {
    id: string;
    label: string;
    x: number;
    y: number;
    type: 'square' | 'round' | 'rect';
    seats: number;
    rotation: number;
}

export enum AppView {
  LOGIN = 'LOGIN',
  POS = 'POS',
  ORDERS = 'ORDERS',
  KITCHEN = 'KITCHEN',
  MENU = 'MENU',
  ANALYTICS = 'ANALYTICS', // Merged Dashboard + Reports
  INVENTORY = 'INVENTORY',
  CUSTOMERS = 'CUSTOMERS',
  TABLES = 'TABLES',
  AI_ASSISTANT = 'AI_ASSISTANT',
  SETTINGS = 'SETTINGS',
  STAFF = 'STAFF'
}
