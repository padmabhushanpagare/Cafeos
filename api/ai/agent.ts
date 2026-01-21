
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

// SWITCH TO NODE.JS RUNTIME (More robust for Google SDK than Edge)
// export const config = { runtime: 'edge' }; 

// --- SHARED TOOL DEFINITIONS ---
const TOOLS: FunctionDeclaration[] = [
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

const FAST_CONFIG = { thinkingConfig: { thinkingBudget: 0 } };

export default async function handler(req: Request) {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), { status: 405 });
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Missing Authorization Header' }), { status: 401 });
    }

    const token = authHeader.replace('Bearer ', '');
    
    // Server-Side: We access process.env directly. 
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
        console.error("Server Config Error: Missing Supabase Keys");
        return new Response(JSON.stringify({ error: 'Server Misconfiguration: Database keys missing' }), { status: 500 });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized: Invalid Session' }), { status: 401 });
    }

    // PRIORITY: GOOGLE_API_KEY (Server Standard) > VITE_API_KEY (Legacy)
    const apiKey = process.env.GOOGLE_API_KEY || process.env.VITE_API_KEY;
    
    if (!apiKey) {
      console.error("Missing GOOGLE_API_KEY in server environment variables.");
      return new Response(JSON.stringify({ error: 'Server Config Error: Missing AI Key' }), { status: 500 });
    }
    
    const ai = new GoogleGenAI({ apiKey });

    // Parse Body
    const bodyText = await req.text();
    if (!bodyText) {
        return new Response(JSON.stringify({ error: "Empty request body" }), { status: 400 });
    }
    const { action, ...payload } = JSON.parse(bodyText);
    
    let result: any;

    switch (action) {
      case 'manager_agent': {
        const { message, context } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
          contents: [
            { role: 'user', parts: [{ text: `You are Verve AI Cafe Manager. Context: Revenue ₹${context.sales.revenue}, Orders ${context.sales.activeOrders}. Staff: ${context.staff.length} active. Low Stock: ${context.lowStock.length} items.` }] },
            { role: 'user', parts: [{ text: message }] }
          ],
          config: {
            ...FAST_CONFIG,
            tools: [{ functionDeclarations: TOOLS }]
          }
        });
        result = {
          text: response.text || "Processing...",
          toolCalls: response.functionCalls?.map(fc => ({ name: fc.name, args: fc.args }))
        };
        break;
      }

      case 'menu_description': {
        const { itemName, ingredients } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
          contents: `Short menu description for "${itemName}". Ingredients: ${ingredients}. Max 20 words.`,
          config: FAST_CONFIG
        });
        result = { text: response.text?.trim() };
        break;
      }

      case 'upsell_recommendations': {
        const { itemName, availableMenuNames } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
          contents: `Customer ordered "${itemName}". Suggest 2 items to pair from: [${availableMenuNames.join(', ')}]. JSON array only.`,
          config: {
            ...FAST_CONFIG,
            responseMimeType: "application/json",
            responseSchema: { type: Type.ARRAY, items: { type: Type.STRING } }
          }
        });
        result = JSON.parse(response.text || "[]");
        break;
      }

      case 'nlp_order': {
        const { transcript, menuContext } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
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
        result = JSON.parse(response.text || "[]");
        break;
      }

      case 'business_insights': {
        const { stats } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
          contents: `Analyze: Revenue ₹${stats.revenue}, Orders ${stats.orders}. Provide 2 actionable insights for a cafe owner.`,
          config: FAST_CONFIG
        });
        result = { text: response.text };
        break;
      }

      case 'restock_suggestion': {
        const { inventoryStr, salesContext } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
          contents: `Inventory: ${inventoryStr}. Sales: ${salesContext}. Suggest 3 items to restock. JSON: [{itemName, suggestedPurchase, unit, reason, estimatedCost}].`,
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
        result = JSON.parse(response.text || "[]");
        break;
      }

      case 'generate_image': {
        const { prompt } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents: { parts: [{ text: prompt }] },
          config: { imageConfig: { aspectRatio: "1:1" } },
        });
        const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
        result = { image: part?.inlineData?.data ? `data:image/png;base64,${part.inlineData.data}` : null };
        break;
      }

      case 'daily_special': {
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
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
        result = JSON.parse(response.text || "{}");
        break;
      }

      case 'parse_menu_image': {
        const { base64Data } = payload;
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-preview',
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
                        name: { type: Type.STRING }, 
                        selectionType: { type: Type.STRING },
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
        result = JSON.parse(response.text || "[]");
        break;
      }

      default:
        return new Response(JSON.stringify({ error: 'Unknown Action' }), { status: 400 });
    }

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (error: any) {
    console.error("AI Proxy Error:", error);
    return new Response(JSON.stringify({ error: error.message || 'Internal Server Error' }), { status: 500 });
  }
}
