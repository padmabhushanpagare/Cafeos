
import { InventoryItem, MenuItem } from "../types.ts";
import { supabase } from "./supabase.ts";

/**
 * CLIENT-SIDE SERVICE WRAPPER
 * 
 * SECURITY UPDATE:
 * Removed exposed API key. All AI calls are now proxied through the secure backend agent.
 * This ensures the API key remains secret on the server/edge function.
 */

const AGENT_ENDPOINT = '/api/ai/agent';

async function callAgent(action: string, payload: any) {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token;
    
    if (!token) throw new Error("Unauthorized: Login required for AI features");

    try {
        const response = await fetch(AGENT_ENDPOINT, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ action, ...payload })
        });

        // Handle HTML responses (e.g. 404 pages in Vite dev mode or Vercel misconfig)
        const contentType = response.headers.get("content-type");
        if (contentType && contentType.indexOf("application/json") === -1) {
            const text = await response.text();
            console.error("AI Service Error: Received HTML instead of JSON.", text.slice(0, 200));
            throw new Error("AI Endpoint Unavailable. Please check server logs and vercel.json rewrites.");
        }

        if (!response.ok) {
            // Specific handling for Rate Limit / Quota
            if (response.status === 429) {
                throw new Error("⚠️ AI Quota Exceeded. The free tier limit has been reached. Please try again in a few minutes.");
            }
            const err = await response.json();
            throw new Error(err.error || `AI Service Error: ${response.statusText}`);
        }

        return response.json();
    } catch (e: any) {
        console.error("AI Agent Call Failed:", e);
        throw e; // Re-throw to let callers handle specific messages
    }
}

export const generateMenuDescription = async (itemName: string, ingredients: string): Promise<string> => {
  try {
      const res = await callAgent('menu_description', { itemName, ingredients });
      return res.text || "Description unavailable.";
  } catch (e: any) {
      return e.message || "Description unavailable.";
  }
};

export const getUpsellRecommendations = async (itemName: string, availableMenuNames: string[]): Promise<string[]> => {
    if (availableMenuNames.length === 0) return [];
    try {
        const res = await callAgent('upsell_recommendations', { itemName, availableMenuNames });
        return res;
    } catch (e) {
        return [];
    }
};

export const processNaturalLanguageOrder = async (transcript: string, menu: MenuItem[]): Promise<any[]> => {
    const menuContext = menu.map(m => `(ID:${m.id}) ${m.name} [${m.category}]`).join(' | ');
    try {
        const res = await callAgent('nlp_order', { transcript, menuContext });
        return res;
    } catch (e) {
        return [];
    }
};

export const generateBusinessInsights = async (stats: any): Promise<string> => {
    try {
        const res = await callAgent('business_insights', { stats });
        return res.text || "Insights currently unavailable.";
    } catch (e: any) {
        return e.message || "AI Service Unavailable.";
    }
};

export const generateRestockSuggestion = async (inventory: InventoryItem[], recentSalesContext: string): Promise<any[]> => {
    const inventoryStr = inventory.map(i => `${i.name}:${i.quantity}`).join(',');
    try {
        const res = await callAgent('restock_suggestion', { inventoryStr, salesContext: recentSalesContext });
        return res;
    } catch (e) {
        return [];
    }
};

export const runManagerAgent = async (query: string, context: any): Promise<any> => {
    try {
        const res = await callAgent('manager_agent', { message: query, context });
        return res;
    } catch (e: any) {
        // Return error text to be displayed in chat
        throw e; 
    }
};

export const generateMenuItemImage = async (itemName: string, category: string): Promise<string | null> => {
  try {
      const res = await callAgent('generate_image', { prompt: `A professional, appetizing studio food photograph of ${itemName} (${category}). White background, high resolution.` });
      return res.image;
  } catch (e) {
      return null;
  }
};

export const generateDailySpecial = async (): Promise<{ name: string, description: string, price: number }> => {
  try {
      const res = await callAgent('daily_special', {});
      return res;
  } catch (e) {
      return { name: "Special of the Day", description: "Ask your server.", price: 0 };
  }
};

export const parseMenuImage = async (base64Image: string): Promise<Partial<MenuItem>[]> => {
  try {
      const base64Data = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
      const res = await callAgent('parse_menu_image', { base64Data });
      if (!Array.isArray(res)) throw new Error("Invalid AI response");
      return res;
  } catch (error: any) {
      console.error("Menu Parse Critical Failure:", error);
      throw error;
  }
};
