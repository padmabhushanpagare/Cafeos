import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { InventoryItem, MenuItem } from "../types.ts";

// Always use process.env.API_KEY exclusively as per guidelines
// We add a fallback check to prevent app crash if the key is missing during deployment
const apiKey = process.env.API_KEY || '';
const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;

// Standard Request Config with Thinking Budget disabled for simple latency-sensitive tasks
const FAST_CONFIG = { thinkingConfig: { thinkingBudget: 0 } };

// --- TOOL DEFINITIONS ---
const tools: FunctionDeclaration[] = [
  {
    name: "update_inventory_stock",
    description: "Update the quantity of an inventory item.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemName: { type: Type.STRING, description: "Item name" },
        quantityChange: { type: Type.NUMBER, description: "Change amount" },
        reason: { type: Type.STRING, description: "Reason" }
      },
      required: ["itemName", "quantityChange"]
    }
  },
  {
    name: "set_menu_availability",
    description: "86 an item or bring it back.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        itemName: { type: Type.STRING },
        inStock: { type: Type.BOOLEAN }
      },
      required: ["itemName", "inStock"]
    }
  }
];

const checkAI = () => {
    if (!ai) {
        console.warn("Gemini API Key is missing. AI features disabled.");
        return false;
    }
    return true;
};

export const generateMenuDescription = async (itemName: string, ingredients: string): Promise<string> => {
  if (!checkAI()) return "Delightful creation.";
  try {
    const response = await ai!.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: `Short menu description for "${itemName}". Ingredients: ${ingredients}. Max 20 words.`,
      config: FAST_CONFIG
    });
    return response.text?.trim() || "Deliciously prepared.";
  } catch (error) {
    return "Chef's special selection.";
  }
};

export const getUpsellRecommendations = async (itemName: string, availableMenuNames: string[]): Promise<string[]> => {
    if (!checkAI() || availableMenuNames.length === 0) return [];
    try {
        const response = await ai!.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `Customer ordered "${itemName}". Suggest 2 items to pair from: [${availableMenuNames.join(', ')}]. JSON array only.`,
            config: {
                ...FAST_CONFIG,
                responseMimeType: "application/json",
                responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } }
            }
        });
        return JSON.parse(response.text || "[]");
    } catch (error) {
        return [];
    }
};

export const processNaturalLanguageOrder = async (transcript: string, menu: MenuItem[]): Promise<any[]> => {
    if (!checkAI()) return [];
    try {
        // Enriched context with Category and Price to help disambiguation
        const context = menu.map(m => `(ID:${m.id}) ${m.name} [${m.category}]`).join(' | ');
        
        const response = await ai!.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `
              User Audio Transcript: "${transcript}"
              
              Task: Map the transcript to the Menu Items provided below.
              Menu: ${context}
              
              Instructions:
              1. Fuzzy match the item names. e.g. "Two coffees" -> 2x "Hot Coffee" (or most popular coffee).
              2. Extract quantities. Default to 1 if not specified.
              3. Extract notes (e.g. "no sugar", "spicy").
              4. Return ONLY a JSON array.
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
        return JSON.parse(response.text || "[]");
    } catch (error) {
        console.error("NLP Order Error:", error);
        return [];
    }
};

export const generateBusinessInsights = async (stats: any): Promise<string> => {
    if (!checkAI()) return "AI Insights require a configured API Key.";
    try {
        const response = await ai!.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `Analyze: Revenue ₹${stats.revenue}, Orders ${stats.orders}. Provide 2 actionable insights for a cafe owner.`,
            config: FAST_CONFIG
        });
        return response.text || "Insights currently unavailable.";
    } catch (error) {
        return "Check back later for automated insights.";
    }
};

export const generateRestockSuggestion = async (inventory: InventoryItem[], recentSalesContext: string): Promise<any[]> => {
    if (!checkAI()) return [];
    try {
        const invStr = inventory.map(i => `${i.name}:${i.quantity}`).join(',');
        const response = await ai!.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: `Inventory: ${invStr}. Sales: ${recentSalesContext}. Sugest 3 items to restock. JSON: [{itemName, suggestedPurchase, unit, reason, estimatedCost}].`,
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
        return JSON.parse(response.text || "[]");
    } catch (error) {
        return [];
    }
};

export const runManagerAgent = async (query: string, context: any): Promise<any> => {
    if (!checkAI()) return { text: "Please configure VITE_API_KEY to enable the AI Manager." };
    try {
        const response = await ai!.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: [
                { role: 'user', parts: [{ text: `You are Verve AI Cafe Manager. Context: Revenue ₹${context.sales.revenue}, Orders ${context.sales.activeOrders}.` }] },
                { role: 'user', parts: [{ text: query }] }
            ],
            config: {
                ...FAST_CONFIG,
                tools: [{ functionDeclarations: tools }]
            }
        });

        return {
            text: response.text || "Processing...",
            toolCalls: response.functionCalls?.map(fc => ({ name: fc.name, args: fc.args }))
        };
    } catch (error) {
        return { text: "Connection to Verve AI was interrupted." };
    }
};

export const generateMenuItemImage = async (itemName: string, category: string): Promise<string | null> => {
  if (!checkAI()) return null;
  try {
    const response = await ai!.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { text: `A professional, appetizing studio food photograph of ${itemName} (${category}). White background, high resolution.` },
        ],
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      },
    });
    
    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        const base64EncodeString: string = part.inlineData.data;
        return `data:image/png;base64,${base64EncodeString}`;
      }
    }
    return null;
  } catch (error) {
    console.error("Image generation failed:", error);
    return null;
  }
};

export const generateDailySpecial = async (): Promise<{ name: string, description: string, price: number }> => {
  if (!checkAI()) return { name: "Special of the Day", description: "Ask your server for details.", price: 99 };
  try {
    const response = await ai!.models.generateContent({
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
    return JSON.parse(response.text || "{}");
  } catch (error) {
    return { name: "Chef's Catch", description: "Fresh seasonal special creation.", price: 150 };
  }
};

export const parseMenuImage = async (base64Image: string): Promise<Partial<MenuItem>[]> => {
  if (!checkAI()) return [];
  try {
    const data = base64Image.includes(',') ? base64Image.split(',')[1] : base64Image;
    const response = await ai!.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: {
        parts: [
          { inlineData: { data, mimeType: 'image/jpeg' } },
          { text: "Extract all menu items from this image including their name, description, price, and category. Return as a JSON array." }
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
              category: { type: Type.STRING }
            },
            required: ["name", "price"]
          }
        }
      }
    });
    return JSON.parse(response.text || "[]");
  } catch (error) {
    console.error("Menu parsing failed:", error);
    return [];
  }
};