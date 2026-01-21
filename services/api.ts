
import { MenuItem, Order, InventoryItem, Customer, TenantId, PaymentMethod, OrderType, OrderSource, OrderItem, InventoryLog, User, Shift, Reservation, Employee, TableNode } from '../types.ts';
import * as OrderService from './modules/orderService.ts';
import * as InventoryService from './modules/inventoryService.ts';
import * as MenuService from './modules/menuService.ts';
import * as CustomerService from './modules/customerService.ts';
import * as TenantService from './modules/tenantService.ts';
import * as AnalyticsService from './modules/analyticsService.ts';
import * as ShiftService from './modules/shiftService.ts';
import * as ReservationService from './modules/reservationService.ts';
import * as StaffService from './modules/staffService.ts';
import * as TableService from './modules/tableService.ts';

/**
 * MAIN API FACADE
 */

export const api = {
  // Menu
  getMenu: MenuService.getMenu,
  addMenuItem: MenuService.addMenuItem,
  updateMenuItem: MenuService.updateMenuItem,
  deleteMenuItem: MenuService.deleteMenuItem,

  // Orders
  getOrders: OrderService.getOrders,
  getOrderById: OrderService.getOrderById,
  searchOrders: OrderService.searchOrders,
  getCustomerOrders: OrderService.getCustomerOrders,
  createOrder: async (tenantId: TenantId, items: MenuItem[], customerName: string, paymentMethod: PaymentMethod, orderType: OrderType, tableId?: string, customerId?: string, orderSource?: OrderSource, tendered?: number, change?: number, discount?: any, shiftId?: string, overrides?: any): Promise<Order> => {
      return OrderService.createOrder(tenantId, items, customerName, paymentMethod, orderType, tableId, customerId, orderSource, tendered, change, discount, shiftId, overrides);
  },
  updateOrderStatus: OrderService.updateOrderStatus,
  refundOrder: OrderService.refundOrder,
  deleteOrder: OrderService.deleteOrder,
  cancelOrder: async (orderId: string, items: OrderItem[], tenantId: TenantId): Promise<void> => {
      await OrderService.cancelOrder(orderId, items, tenantId);
  },
  remakeOrder: OrderService.remakeOrder,
  settleTableOrders: OrderService.settleTableOrders,
  
  // Inventory
  getInventory: InventoryService.getInventory,
  createInventoryItem: InventoryService.createInventoryItem, 
  updateInventoryItem: InventoryService.updateInventoryItem,
  stockInItem: InventoryService.stockInItem, 
  restoreInventory: InventoryService.restoreInventory,
  getInventoryLogs: InventoryService.getInventoryLogs,
  addInventoryLog: InventoryService.addInventoryLog,

  // Customers
  getCustomers: CustomerService.getCustomers,
  addCustomer: CustomerService.addCustomer,
  deleteAllCustomers: CustomerService.deleteAllCustomers,

  // Analytics
  getDashboardMetrics: AnalyticsService.getDashboardMetrics,
  getRawReportData: AnalyticsService.getRawReportData,

  // Shifts
  getActiveShift: ShiftService.getActiveShift,
  checkActiveShift: ShiftService.checkActiveShift,
  startShift: ShiftService.startShift,
  endShift: ShiftService.endShift,
  getShiftStats: ShiftService.getShiftStats,
  addExpense: ShiftService.addExpense,

  // Reservations
  getReservations: ReservationService.getReservations,
  addReservation: ReservationService.addReservation,
  updateReservationStatus: ReservationService.updateReservationStatus,

  // Staff
  getEmployees: StaffService.getEmployees,
  addEmployee: StaffService.addEmployee,
  updateEmployee: StaffService.updateEmployee,
  deleteEmployee: StaffService.deleteEmployee,
  clockIn: StaffService.clockIn,
  clockOut: StaffService.clockOut,
  getTimeEntries: StaffService.getTimeEntries,

  // Tables
  getLayout: TableService.getLayout,
  saveLayout: TableService.saveLayout,

  // System
  getTenant: TenantService.getTenant,
  updateTenantSubOutlets: TenantService.updateTenantSubOutlets,
  wipeTenantData: TenantService.wipeTenantData,
  seedDatabase: TenantService.seedDatabase,
  factoryReset: TenantService.factoryReset
};
