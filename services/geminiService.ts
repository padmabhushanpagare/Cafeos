
import { InventoryItem, MenuItem } from "../types.ts";
import { supabase } from "./supabase.ts";

/**
 * CLIENT-SIDE SERVICE
 * Now delegates all AI logic to the secure server endpoint: /api/ai/agent
 * No API Keys are stored or used here.
 */

// Helper to make authenticated requests to the AI Proxy
const callAIProxy = async (action: string, payload: any) => {
    const { data: { session } } = await supabase.auth.getSession();
    if (!session?.access_token) {
        console.warn("AI Proxy: No active session. Call aborted.");
        return null;
    }

    try {
        const response = await fetch('/api/ai/agent', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${session.access_token}`
            },
            body: JSON.stringify({ action, ...payload })
        });

        if (!response.ok) {
            throw new Error(`AI Proxy Error: ${response.statusText}`);
        }

        return await response.json();
    } catch (error) {
        console.error(`AI Action '${action}' failed:`, error);
        return null;
    }
};

export const generateMenuDescription = async (itemName: string, ingredients: string): Promise<string> => {
  const res = await callAIProxy('menu_description', { itemName, ingredients });
  return res?.text || "Chef's special selection.";
};

export const getUpsellRecommendations = async (itemName: string, availableMenuNames: string[]): Promise<string[]> => {
    if (availableMenuNames.length === 0) return [];
    const res = await callAIProxy('upsell_recommendations', { itemName, availableMenuNames });
    return Array.isArray(res) ? res : [];
};

export const processNaturalLanguageOrder = async (transcript: string, menu: MenuItem[]): Promise<any[]> => {
    // Pass strictly necessary data to reduce payload size
    const menuContext = menu.map(m => `(ID:${m.id}) ${m.name} [${m.category}]`).join(' | ');
    const res = await callAIProxy('nlp_order', { transcript, menuContext });
    return Array.isArray(res) ? res : [];
};

export const generateBusinessInsights = async (stats: any): Promise<string> => {
    const res = await callAIProxy('business_insights', { stats });
    return res?.text || "Insights currently unavailable.";
};

export const generateRestockSuggestion = async (inventory: InventoryItem[], recentSalesContext: string): Promise<any[]> => {
    const inventoryStr = inventory.map(i => `${i.name}:${i.quantity}`).join(',');
    const res = await callAIProxy('restock_suggestion', { inventoryStr, salesContext: recentSalesContext });
    return Array.isArray(res) ? res : [];
};

export const runManagerAgent = async (query: string, context: any): Promise<any> => {
    const res = await callAIProxy('manager_agent', { message: query, context });
    if (!res) return { text: "Connection to Verve AI Server failed. Please check your internet or login status." };
    return res;
};

export const generateMenuItemImage = async (itemName: string, category: string): Promise<string | null> => {
  const res = await callAIProxy('generate_image', { 
      prompt: `A professional, appetizing studio food photograph of ${itemName} (${category}). White background, high resolution.` 
  });
  return res?.image || null;
};

export const generateDailySpecial = async (): Promise<{ name: string, description: string, price: number }> => {
  const res = await callAIProxy('daily_special', {});
  return res || { name: "Chef's Catch", description: "Fresh seasonal special creation.", price: 150 };
};

export const parseMenuImage = async (base64Image: string): Promise<Partial<MenuItem>[]> => {
  const base64Data = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
  // Note: Large images might hit payload limits on serverless functions (4.5MB on Vercel)
  const res = await callAIProxy('parse_menu_image', { base64Data });
  return Array.isArray(res) ? res : [];
};
