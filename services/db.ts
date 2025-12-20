
import { InventoryItem, MenuItem, Customer, Employee } from '../types';

/**
 * DB SERVICE (SEED DATA ONLY)
 * This file contains the initial data for setting up the database.
 */

export const SEED_INVENTORY: InventoryItem[] = [
  // Buzz Inventory
  { id: 'i1', tenantId: 'buzz', name: 'Pizza Base', quantity: 50, unit: 'pcs', threshold: 10, costPerUnit: 15 },
  { id: 'i2', tenantId: 'buzz', name: 'Mozzarella Cheese', quantity: 5, unit: 'kg', threshold: 1, costPerUnit: 400 },
  { id: 'i3', tenantId: 'buzz', name: 'Burger Buns', quantity: 40, unit: 'pcs', threshold: 10, costPerUnit: 10 },
  { id: 'i4', tenantId: 'buzz', name: 'Maggi Packets', quantity: 100, unit: 'packets', threshold: 20, costPerUnit: 12 },
  { id: 'i10', tenantId: 'buzz', name: 'Milk', quantity: 20, unit: 'ltr', threshold: 5, costPerUnit: 60 },
  { id: 'i11', tenantId: 'buzz', name: 'Coffee Beans', quantity: 5, unit: 'kg', threshold: 1, costPerUnit: 800 },
  { id: 'i13', tenantId: 'buzz', name: 'Frozen Fries', quantity: 10, unit: 'kg', threshold: 2, costPerUnit: 150 },
  { id: 'i14', tenantId: 'buzz', name: 'Paneer', quantity: 5, unit: 'kg', threshold: 1, costPerUnit: 350 },
  
  // HNT Inventory
  { id: 'i5', tenantId: 'hnt', name: 'Basmati Rice', quantity: 25, unit: 'kg', threshold: 5, costPerUnit: 80 },
  { id: 'i6', tenantId: 'hnt', name: 'Atta (Flour)', quantity: 50, unit: 'kg', threshold: 10, costPerUnit: 40 },
  { id: 'i7', tenantId: 'hnt', name: 'Puri Packet', quantity: 200, unit: 'pcs', threshold: 50, costPerUnit: 2 },
  { id: 'i8', tenantId: 'hnt', name: 'Potatoes', quantity: 10, unit: 'kg', threshold: 2, costPerUnit: 30 },
  { id: 'i9', tenantId: 'hnt', name: 'Cigarettes', quantity: 500, unit: 'packets', threshold: 20, costPerUnit: 150 },
  { id: 'i12', tenantId: 'hnt', name: 'Chicken', quantity: 10, unit: 'kg', threshold: 2, costPerUnit: 200 },
  { id: 'i15', tenantId: 'hnt', name: 'Noodles', quantity: 20, unit: 'packets', threshold: 5, costPerUnit: 40 },
  { id: 'i16', tenantId: 'hnt', name: 'Pani Puri Shells', quantity: 500, unit: 'pcs', threshold: 50, costPerUnit: 1 },
];

export const SEED_MENU: MenuItem[] = [
  // Pizza (Images: High quality pizza shots)
  { id: 'b1', tenantId: 'buzz', name: 'Cheese Margarita Pizza', description: 'Classic cheese pizza with basil', price: 90, category: 'pizza', inStock: true, image: 'https://images.unsplash.com/photo-1574071318508-1cdbab80d002?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i1', quantity: 1 }] },
  { id: 'b2', tenantId: 'buzz', name: 'Veg Cheese Pizza', description: 'Loaded with fresh bell peppers and onions', price: 100, category: 'pizza', inStock: true, image: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i1', quantity: 1 }] },
  { id: 'b3', tenantId: 'buzz', name: 'Cheese And Corn Pizza', description: 'Sweet corn and mozzarella delight', price: 110, category: 'pizza', inStock: true, image: 'https://images.unsplash.com/photo-1628840042765-356cda07504e?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i1', quantity: 1 }] },
  { id: 'b4', tenantId: 'buzz', name: 'Paneer Classic Pizza', description: 'Spiced paneer chunks on cheese base', price: 120, category: 'pizza', inStock: true, image: 'https://images.unsplash.com/photo-1593560708920-63984dc01ae9?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i1', quantity: 1 }, { inventoryItemId: 'i14', quantity: 0.1 }] },
  { id: 'b5', tenantId: 'buzz', name: 'Tandoori Paneer Pizza', description: 'Smoky tandoori flavor with red paprika', price: 120, category: 'pizza', inStock: true, image: 'https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i1', quantity: 1 }] },
  
  // Burgers (Images: Juicy burgers)
  { id: 'b10', tenantId: 'buzz', name: 'Veg Burger', description: 'Classic vegetable patty with lettuce', price: 50, category: 'burger', inStock: true, image: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i3', quantity: 1 }] },
  { id: 'b11', tenantId: 'buzz', name: 'Spinach Corn Burger', description: 'Healthy spinach patty with corn', price: 60, category: 'burger', inStock: true, image: 'https://images.unsplash.com/photo-1550547660-d9450f859349?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i3', quantity: 1 }] },
  { id: 'b12', tenantId: 'buzz', name: 'Veg Cheese Burger', description: 'With slice of cheddar and mayo', price: 70, category: 'burger', inStock: true, image: 'https://images.unsplash.com/photo-1551615593-ef5fe247e8f7?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i3', quantity: 1 }] },
  { id: 'b13', tenantId: 'buzz', name: 'Tandoori Paneer Burger', description: 'Grilled paneer steak with tandoori mayo', price: 70, category: 'burger', inStock: true, image: 'https://images.unsplash.com/photo-1619250907727-2b509f63567b?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i3', quantity: 1 }] },

  // Rolls
  { id: 'b20', tenantId: 'buzz', name: 'Veg Roll', description: 'Mixed vegetable filling in paratha', price: 50, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?auto=format&fit=crop&w=500&q=80' },
  { id: 'b21', tenantId: 'buzz', name: 'Spinach Corn Roll', description: 'Creamy corn and spinach wrap', price: 70, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=500&q=80' },
  { id: 'b22', tenantId: 'buzz', name: 'Tandoori Paneer Roll', description: 'Spicy paneer tikka wrap', price: 80, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1587820155255-b8a7f7220268?auto=format&fit=crop&w=500&q=80' },

  // Pasta
  { id: 'b30', tenantId: 'buzz', name: 'Red Cheese Pasta', description: 'Tangy tomato arrabbiata sauce', price: 100, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1563379926898-05f4575a45d8?auto=format&fit=crop&w=500&q=80' },
  { id: 'b31', tenantId: 'buzz', name: 'White Cheese Pasta', description: 'Creamy bechamel sauce with herbs', price: 100, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1555949258-eb67b1ef0ceb?auto=format&fit=crop&w=500&q=80' },
  { id: 'b32', tenantId: 'buzz', name: 'Masala Pasta', description: 'Desi style fusion pasta', price: 100, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1612927601601-6638404737ce?auto=format&fit=crop&w=500&q=80' },

  // Momos (Images: Dumplings)
  { id: 'b40', tenantId: 'buzz', name: 'Veg Momos', description: 'Steamed vegetable dumplings', price: 80, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1496116218417-1a781b1c423c?auto=format&fit=crop&w=500&q=80' },
  { id: 'b41', tenantId: 'buzz', name: 'Paneer Momos', description: 'Stuffed with soft cottage cheese', price: 90, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1625220194771-7ebdea0b70b9?auto=format&fit=crop&w=500&q=80' },

  // Maggi & Fries
  { id: 'b50', tenantId: 'buzz', name: 'Masala Maggie', description: 'Classic street style noodles', price: 40, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i4', quantity: 1 }] },
  { id: 'b51', tenantId: 'buzz', name: 'Butter Masala Maggie', description: 'Rich buttery flavor', price: 50, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1599423300746-b62507ac97f5?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i4', quantity: 1 }] },
  { id: 'b52', tenantId: 'buzz', name: 'Regular Fries', description: 'Salted crispy golden fries', price: 60, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1630384060421-cb20d0e0649d?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i13', quantity: 0.2 }] },
  { id: 'b53', tenantId: 'buzz', name: 'Peri Peri Fries', description: 'Spicy masala dusted fries', price: 80, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1630431341973-02e1b406f5da?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i13', quantity: 0.2 }] },

  // Desserts
  { id: 'b60', tenantId: 'buzz', name: 'Choco Lava Cake', description: 'Molten chocolate center', price: 80, category: 'pastry', inStock: true, image: 'https://images.unsplash.com/photo-1624353365286-3f8d62daad51?auto=format&fit=crop&w=500&q=80' },
  { id: 'b61', tenantId: 'buzz', name: 'Walnut Brownie', description: 'Warm fudge brownie with walnuts', price: 90, category: 'pastry', inStock: true, image: 'https://images.unsplash.com/photo-1606313564200-e75d5e304abd?auto=format&fit=crop&w=500&q=80' },

  // --- HUNGER N THIRST MENU ---
  
  // Tea
  { id: 'h20', tenantId: 'hnt', name: 'Regular Tea', description: 'Authentic Indian cutting chai', price: 15, category: 'tea', inStock: true, image: 'https://images.unsplash.com/photo-1561336313-0bd5e0b27ec8?auto=format&fit=crop&w=500&q=80' },
  { id: 'h21', tenantId: 'hnt', name: 'Adrak Tea', description: 'Fresh ginger infused tea', price: 20, category: 'tea', inStock: true, image: 'https://images.unsplash.com/photo-1597318181409-cf64d0b5d8a2?auto=format&fit=crop&w=500&q=80' },
  { id: 'h22', tenantId: 'hnt', name: 'Green Tea', description: 'Healthy antioxidant brew', price: 20, category: 'tea', inStock: true, image: 'https://images.unsplash.com/photo-1627435601361-ec25f5b1d0e5?auto=format&fit=crop&w=500&q=80' },
  
  // Coffee
  { id: 'h30', tenantId: 'hnt', name: 'Hot Coffee', description: 'Steaming hot creamy coffee', price: 30, category: 'coffee', inStock: true, image: 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=500&q=80' },
  { id: 'h32', tenantId: 'hnt', name: 'Cold Coffee', description: 'Classic iced coffee blend', price: 50, category: 'coffee', inStock: true, image: 'https://images.unsplash.com/photo-1517701604599-bb29b5c7dd90?auto=format&fit=crop&w=500&q=80' },
  { id: 'h33', tenantId: 'hnt', name: 'Special Cold Coffee', description: 'Served thick with ice cream', price: 60, category: 'coffee', inStock: true, image: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=500&q=80' },
  
  // Sandwiches
  { id: 'h40', tenantId: 'hnt', name: 'Chili Garlic Toast', description: 'Spicy garlic bread toast', price: 50, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1584776296944-46e46328581e?auto=format&fit=crop&w=500&q=80' },
  { id: 'h41', tenantId: 'hnt', name: 'Cheese Sandwich', description: 'Simple cheese slice sandwich', price: 70, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=500&q=80' },
  { id: 'h43', tenantId: 'hnt', name: 'Veg Cheese Grill', description: 'Grilled golden brown', price: 100, category: 'food', inStock: true, image: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=500&q=80' },
  
  // Chinese
  { id: 'h55', tenantId: 'hnt', name: 'Veg Hakka Noodles', description: 'Wok tossed noodles with veggies', price: 90, category: 'chinese', inStock: true, image: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i15', quantity: 1 }] },
  { id: 'h56', tenantId: 'hnt', name: 'Schezwan Noodles', description: 'Spicy schezwan style noodles', price: 100, category: 'chinese', inStock: true, image: 'https://images.unsplash.com/photo-1534422298391-e4f8c172dddb?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i15', quantity: 1 }] },
  
  // Chaat
  { id: 'h60', tenantId: 'hnt', name: 'Pani Puri', description: '6 pcs with spicy water', price: 30, category: 'chaat', inStock: true, image: 'https://images.unsplash.com/photo-1599307767316-77f064db9dc1?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i16', quantity: 6 }] },
  { id: 'h61', tenantId: 'hnt', name: 'Sev Puri', description: 'Loaded with chutney and sev', price: 40, category: 'chaat', inStock: true, image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=500&q=80' },

  // Beverage
  { id: 'h70', tenantId: 'hnt', name: 'Virgin Mojito', description: 'Mint and lime refresher', price: 80, category: 'beverage', inStock: true, image: 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=500&q=80' },
  { id: 'h71', tenantId: 'hnt', name: 'Blue Lagoon', description: 'Blue curacao mocktail', price: 90, category: 'beverage', inStock: true, image: 'https://images.unsplash.com/photo-1536935338725-8f319ac6f6ee?auto=format&fit=crop&w=500&q=80' },

  // Meal Boxes (Thalis)
  { id: 'h10', tenantId: 'hnt', name: 'Veg Economic Meal', description: 'Dal, Rice, 2 Chapati, Salad', price: 80, category: 'meal-box', inStock: true, image: 'https://images.unsplash.com/photo-1546833999-b9f5816029bd?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i5', quantity: 0.15 }, { inventoryItemId: 'i6', quantity: 0.1 }] },
  { id: 'h11', tenantId: 'hnt', name: 'Veg Maharaja Meal', description: '2 Sabji, Dal, Rice, 3 Chapati, Sweet, Papad', price: 150, category: 'meal-box', inStock: true, image: 'https://images.unsplash.com/photo-1626082927389-6cd097cdc6ec?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i5', quantity: 0.2 }, { inventoryItemId: 'i6', quantity: 0.15 }] },
  { id: 'h16', tenantId: 'hnt', name: 'Chicken Thali', description: 'Chicken Curry, Rice, 2 Chapati, Salad', price: 180, category: 'meal-box', inStock: true, image: 'https://images.unsplash.com/photo-1588166524941-3bf61a9c41db?auto=format&fit=crop&w=500&q=80', recipe: [{ inventoryItemId: 'i12', quantity: 0.2 }] },
  
  // Tobacco (Professional Placeholders)
  { id: 'h50', tenantId: 'hnt', name: 'Classic Milds', description: 'Pack of 20', price: 340, category: 'tobacco', inStock: true, image: 'https://placehold.co/400x400/1f2937/FFF?text=Classic+Milds', recipe: [{ inventoryItemId: 'i9', quantity: 1 }] },
  { id: 'h51', tenantId: 'hnt', name: 'Gold Flake Kings', description: 'Pack of 10', price: 170, category: 'tobacco', inStock: true, image: 'https://placehold.co/400x400/1f2937/FFF?text=Gold+Flake', recipe: [{ inventoryItemId: 'i9', quantity: 1 }] },
  { id: 'h52', tenantId: 'hnt', name: 'Ice Burst', description: 'Menthol Capsule', price: 18, category: 'tobacco', inStock: true, image: 'https://placehold.co/400x400/1f2937/FFF?text=Ice+Burst', recipe: [{ inventoryItemId: 'i9', quantity: 1 }] },
];

export const SEED_CUSTOMERS: Customer[] = [
    { id: 'c1', tenantId: 'buzz', name: 'Rajesh Koothrappali', phone: '9876543210', totalVisits: 12, totalSpent: 4500, lastVisit: Date.now() - 86400000, loyaltyPoints: 450 },
    { id: 'c2', tenantId: 'buzz', name: 'Penny Hofstadter', phone: '9988776655', totalVisits: 5, totalSpent: 1200, lastVisit: Date.now() - 172800000, loyaltyPoints: 120 },
    { id: 'c3', tenantId: 'hnt', name: 'Sheldon Cooper', phone: '7766554433', totalVisits: 20, totalSpent: 8500, lastVisit: Date.now() - 3600000, loyaltyPoints: 850 },
    { id: 'c4', tenantId: 'hnt', name: 'Leonard Hofstadter', phone: '8877665544', totalVisits: 8, totalSpent: 3200, lastVisit: Date.now() - 259200000, loyaltyPoints: 320 },
];

export const SEED_EMPLOYEES: Employee[] = [
    { id: 'emp1', tenantId: 'buzz', name: 'John Doe', role: 'Manager', pin: '1234', hourlyRate: 200, isClockedIn: false },
    { id: 'emp2', tenantId: 'buzz', name: 'Jane Smith', role: 'Server', pin: '0000', hourlyRate: 100, isClockedIn: false },
    { id: 'emp3', tenantId: 'buzz', name: 'Mike Chef', role: 'Chef', pin: '1111', hourlyRate: 150, isClockedIn: false },
    { id: 'emp4', tenantId: 'hnt', name: 'Rahul Barista', role: 'Barista', pin: '2222', hourlyRate: 120, isClockedIn: false },
];
