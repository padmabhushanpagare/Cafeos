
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

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || `AI Proxy Error: ${response.statusText}`);
        }

        return data;
    } catch (error) {
        console.error(`AI Action '${action}' failed:`, error);
        // We re-throw here so specific functions can handle it or the UI can catch it
        throw error;
    }
};

export const generateMenuDescription = async (itemName: string, ingredients: string): Promise<string> => {
  try {
      const res = await callAIProxy('menu_description', { itemName, ingredients });
      return res?.text || "Chef's special selection.";
  } catch (e) {
      return "Description unavailable.";
  }
};

export const getUpsellRecommendations = async (itemName: string, availableMenuNames: string[]): Promise<string[]> => {
    if (availableMenuNames.length === 0) return [];
    try {
        const res = await callAIProxy('upsell_recommendations', { itemName, availableMenuNames });
        return Array.isArray(res) ? res : [];
    } catch (e) {
        return [];
    }
};

export const processNaturalLanguageOrder = async (transcript: string, menu: MenuItem[]): Promise<any[]> => {
    // Pass strictly necessary data to reduce payload size
    const menuContext = menu.map(m => `(ID:${m.id}) ${m.name} [${m.category}]`).join(' | ');
    try {
        const res = await callAIProxy('nlp_order', { transcript, menuContext });
        return Array.isArray(res) ? res : [];
    } catch (e) {
        return [];
    }
};

export const generateBusinessInsights = async (stats: any): Promise<string> => {
    try {
        const res = await callAIProxy('business_insights', { stats });
        return res?.text || "Insights currently unavailable.";
    } catch (e) {
        return "AI Service Unavailable.";
    }
};

export const generateRestockSuggestion = async (inventory: InventoryItem[], recentSalesContext: string): Promise<any[]> => {
    const inventoryStr = inventory.map(i => `${i.name}:${i.quantity}`).join(',');
    try {
        const res = await callAIProxy('restock_suggestion', { inventoryStr, salesContext: recentSalesContext });
        return Array.isArray(res) ? res : [];
    } catch (e) {
        return [];
    }
};

export const runManagerAgent = async (query: string, context: any): Promise<any> => {
    try {
        const res = await callAIProxy('manager_agent', { message: query, context });
        return res;
    } catch (e) {
        return { text: "Connection to Verve AI Server failed. Please check your internet or login status." };
    }
};

export const generateMenuItemImage = async (itemName: string, category: string): Promise<string | null> => {
  try {
      const res = await callAIProxy('generate_image', { 
          prompt: `A professional, appetizing studio food photograph of ${itemName} (${category}). White background, high resolution.` 
      });
      return res?.image || null;
  } catch (e) {
      return null;
  }
};

export const generateDailySpecial = async (): Promise<{ name: string, description: string, price: number }> => {
  try {
      const res = await callAIProxy('daily_special', {});
      return res || { name: "Chef's Catch", description: "Fresh seasonal special creation.", price: 150 };
  } catch (e) {
      return { name: "Special of the Day", description: "Ask your server.", price: 0 };
  }
};

export const parseMenuImage = async (base64Image: string): Promise<Partial<MenuItem>[]> => {
  const base64Data = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
  
  try {
      const res = await callAIProxy('parse_menu_image', { base64Data });
      
      // Strict validation
      if (!res) throw new Error("AI returned no data.");
      if (res.error) throw new Error(res.error);
      
      if (!Array.isArray(res)) {
          console.warn("AI Raw Response (Invalid Format):", res);
          throw new Error("AI response was not a valid list of items.");
      }
      
      return res;
  } catch (error: any) {
      console.error("Menu Parse Critical Failure:", error);
      throw error; // Re-throw to let UI handle the error message
  }
};
