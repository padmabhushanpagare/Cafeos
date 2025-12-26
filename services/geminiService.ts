import { GoogleGenAI, Type } from "@google/genai";
import { InventoryItem, MenuItem } from "../types.ts";

/**
 * CLIENT-SIDE SERVICE
 * strict usage of import.meta.env.VITE_GEMINI_API_KEY as requested.
 */

// 1. Safety Check & Initialization
const getAIClient = () => {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || import.meta.env.VITE_API_KEY;
  if (!apiKey) {
    throw new Error("Configuration Error: VITE_GEMINI_API_KEY is missing from .env file.");
  }
  return new GoogleGenAI({ apiKey });
};

// --- SHARED CONFIG ---
const FAST_CONFIG = { thinkingConfig: { thinkingBudget: 0 } };

export const generateMenuDescription = async (itemName: string, ingredients: string): Promise<string> => {
  try {
      const ai = getAIClient();
      const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Short menu description for "${itemName}". Ingredients: ${ingredients}. Max 20 words.`,
          config: FAST_CONFIG
      });
      return response.text?.trim() || "Chef's special selection.";
  } catch (e: any) {
      console.error("AI Error:", e);
      return "Description unavailable.";
  }
};

export const getUpsellRecommendations = async (itemName: string, availableMenuNames: string[]): Promise<string[]> => {
    if (availableMenuNames.length === 0) return [];
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Customer ordered "${itemName}". Suggest 2 items to pair from: [${availableMenuNames.join(', ')}]. JSON array only.`,
          config: {
            ...FAST_CONFIG,
            responseMimeType: "application/json",
            responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } }
          }
        });
        const text = response.text || "[]";
        return JSON.parse(text);
    } catch (e) {
        return [];
    }
};

export const processNaturalLanguageOrder = async (transcript: string, menu: MenuItem[]): Promise<any[]> => {
    const menuContext = menu.map(m => `(ID:${m.id}) ${m.name} [${m.category}]`).join(' | ');
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `
            User Audio Transcript: "${transcript}"
            Task: Map the transcript to the Menu Items provided below.
            Menu: ${menuContext}
            Instructions:
            1. Fuzzy match the item names. e.g. "Two coffees" -> 2x "Hot Coffee".
            2. Return ONLY a JSON array.
          `,
          config: {
            ...FAST_CONFIG,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  quantity: { type: Type.NUMBER },
                  notes: { type: Type.STRING }
                },
                required: ["id", "quantity"]
              }
            }
          }
        });
        const text = response.text || "[]";
        return JSON.parse(text);
    } catch (e) {
        return [];
    }
};

export const generateBusinessInsights = async (stats: any): Promise<string> => {
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Analyze: Revenue ₹${stats.revenue}, Orders ${stats.orders}. Provide 2 actionable insights for a cafe owner.`,
          config: FAST_CONFIG
        });
        return response.text || "Insights currently unavailable.";
    } catch (e) {
        return "AI Service Unavailable.";
    }
};

export const generateRestockSuggestion = async (inventory: InventoryItem[], recentSalesContext: string): Promise<any[]> => {
    const inventoryStr = inventory.map(i => `${i.name}:${i.quantity}`).join(',');
    try {
        const ai = getAIClient();
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: `Inventory: ${inventoryStr}. Sales: ${recentSalesContext}. Suggest 3 items to restock. JSON: [{itemName, suggestedPurchase, unit, reason, estimatedCost}].`,
          config: {
            ...FAST_CONFIG,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  itemName: { type: Type.STRING },
                  suggestedPurchase: { type: Type.NUMBER },
                  unit: { type: Type.STRING },
                  reason: { type: Type.STRING },
                  estimatedCost: { type: Type.NUMBER }
                }
              }
            }
          }
        });
        const text = response.text || "[]";
        return JSON.parse(text);
    } catch (e) {
        return [];
    }
};

export const runManagerAgent = async (query: string, context: any): Promise<any> => {
    try {
        const ai = getAIClient();
        // Agent logic simplified for direct client call
        const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: [
            { role: 'user', parts: [{ text: `You are Verve AI Cafe Manager. Context: Revenue ₹${context.sales.revenue}, Orders ${context.sales.activeOrders}. Staff: ${context.staff.length} active. Low Stock: ${context.lowStock.length} items.` }] },
            { role: 'user', parts: [{ text: query }] }
          ],
          config: {
            ...FAST_CONFIG,
            // Tools omitted in client-side fallback to avoid complex function calling handling on client
            // Simple text response for now
          }
        });
        return { text: response.text };
    } catch (e: any) {
        return { text: `Error: ${e.message}` };
    }
};

export const generateMenuItemImage = async (itemName: string, category: string): Promise<string | null> => {
  try {
      const ai = getAIClient();
      const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents: { parts: [{ text: `A professional, appetizing studio food photograph of ${itemName} (${category}). White background, high resolution.` }] },
          config: { imageConfig: { aspectRatio: "1:1" } },
      });
      // Extract image
      const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
      return part?.inlineData?.data ? `data:image/png;base64,${part.inlineData.data}` : null;
  } catch (e) {
      return null;
  }
};

export const generateDailySpecial = async (): Promise<{ name: string, description: string, price: number }> => {
  try {
      const ai = getAIClient();
      const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: "Generate a creative daily special dish for a cafe. Return as JSON with keys: name, description, price (in INR).",
          config: {
            ...FAST_CONFIG,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                description: { type: Type.STRING },
                price: { type: Type.NUMBER }
              },
              required: ["name", "description", "price"]
            }
          }
      });
      const text = response.text || "{}";
      return JSON.parse(text);
  } catch (e) {
      return { name: "Special of the Day", description: "Ask your server.", price: 0 };
  }
};

export const parseMenuImage = async (base64Image: string): Promise<Partial<MenuItem>[]> => {
  try {
      // 1. Validate Key immediately
      const ai = getAIClient();
      
      const base64Data = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
      
      const response = await ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: {
            parts: [
              { inlineData: { data: base64Data, mimeType: 'image/jpeg' } },
              { text: `
                Extract menu items.
                1. Look for Name, Description, Price, and Category.
                2. Look for 'Add-ons' or 'Options' listed with the item. Extract these as 'modifierGroups'.
                3. DO NOT guess ingredients or recipes. Leave recipe empty.
                4. Categorize items into: 'coffee', 'tea', 'pastry', 'food', 'beverage'.
                5. Return JSON only.
              ` }
            ]
          },
          config: {
            ...FAST_CONFIG,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  price: { type: Type.NUMBER },
                  category: { type: Type.STRING },
                  modifierGroups: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING }, // e.g. "Choice of Milk"
                        selectionType: { type: Type.STRING }, // "single" or "multiple"
                        options: {
                          type: Type.ARRAY,
                          items: {
                            type: Type.OBJECT,
                            properties: {
                              name: { type: Type.STRING },
                              price: { type: Type.NUMBER }
                            }
                          }
                        }
                      }
                    }
                  }
                },
                required: ["name", "price"]
              }
            }
          }
      });

      const text = response.text;
      if (!text) throw new Error("AI returned empty response");
      
      const items = JSON.parse(text);
      if (!Array.isArray(items)) throw new Error("AI did not return a list of items");
      
      return items;

  } catch (error: any) {
      console.error("Menu Parse Critical Failure:", error);
      // Propagate error message to UI
      throw new Error(error.message || "Failed to process image");
  }
};