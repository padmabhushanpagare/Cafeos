
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

// Vercel Serverless Function (Node.js Runtime)
// We use the standard (req, res) signature for maximum compatibility.

// --- CONFIGURATION ---
// Updated to latest efficient model
const TEXT_MODEL = 'gemini-3-flash-preview';
const IMAGE_GEN_MODEL = 'imagen-3.0-generate-001';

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

export default async function handler(req: any, res: any) {
  // 1. Method Check
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    // 2. Auth Check
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({ error: 'Missing Authorization Header' });
    }

    const token = authHeader.replace('Bearer ', '');
    
    // Check multiple potential names for Supabase variables
    const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!supabaseUrl || !supabaseKey) {
        console.error("Server Config Error: Missing Supabase Keys. Env vars found:", Object.keys(process.env).filter(k => k.includes('SUPABASE')));
        return res.status(500).json({ error: 'Server Misconfiguration: Database keys missing' });
    }

    const supabase = createClient(supabaseUrl, supabaseKey);

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid Session' });
    }

    // 3. AI Setup - Expanded Key Lookup
    const apiKey = 
      process.env.GOOGLE_API_KEY || 
      process.env.VITE_API_KEY || 
      process.env.VITE_GEMINI_API_KEY || 
      process.env.GEMINI_API_KEY || 
      process.env.API_KEY;
    
    if (!apiKey) {
      console.error("Missing API Key. Checked: GOOGLE_API_KEY, VITE_API_KEY, VITE_GEMINI_API_KEY, GEMINI_API_KEY, API_KEY");
      return res.status(500).json({ error: 'Server Config Error: Missing AI Key' });
    }
    
    const ai = new GoogleGenAI({ apiKey });

    // 4. Parse Body (Vercel parses JSON body automatically in req.body)
    const { action, ...payload } = req.body;
    
    if (!action) {
        return res.status(400).json({ error: "Missing 'action' in request body" });
    }

    let result: any;

    switch (action) {
      case 'manager_agent': {
        const { message, context } = payload;
        const response = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: [
            { role: 'user', parts: [{ text: `You are Verve AI Cafe Manager. Context: Revenue ₹${context.sales.revenue}, Orders ${context.sales.activeOrders}. Staff: ${context.staff.length} active. Low Stock: ${context.lowStock.length} items.` }] },
            { role: 'user', parts: [{ text: message }] }
          ],
          config: {
            tools: [{ functionDeclarations: TOOLS }]
          }
        });
        result = {
          text: response.text || "Processing...",
          toolCalls: response.functionCalls?.map((fc: any) => ({ name: fc.name, args: fc.args }))
        };
        break;
      }

      case 'menu_description': {
        const { itemName, ingredients } = payload;
        const response = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: `Short menu description for "${itemName}". Ingredients: ${ingredients}. Max 20 words.`,
        });
        result = { text: response.text?.trim() };
        break;
      }

      case 'upsell_recommendations': {
        const { itemName, availableMenuNames } = payload;
        const response = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: `Customer ordered "${itemName}". Suggest 2 items to pair from: [${availableMenuNames.join(', ')}]. JSON array only.`,
          config: {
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
          model: TEXT_MODEL,
          contents: `
            User Audio Transcript: "${transcript}"
            Task: Map the transcript to the Menu Items provided below.
            Menu: ${menuContext}
            Instructions:
            1. Fuzzy match the item names. e.g. "Two coffees" -> 2x "Hot Coffee".
            2. Return ONLY a JSON array.
          `,
          config: {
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
          model: TEXT_MODEL,
          contents: `Analyze: Revenue ₹${stats.revenue}, Orders ${stats.orders}. Provide 2 actionable insights for a cafe owner.`
        });
        result = { text: response.text };
        break;
      }

      case 'restock_suggestion': {
        const { inventoryStr, salesContext } = payload;
        const response = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: `Inventory: ${inventoryStr}. Sales: ${salesContext}. Suggest 3 items to restock. JSON: [{itemName, suggestedPurchase, unit, reason, estimatedCost}].`,
          config: {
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
        try {
            const response = await ai.models.generateImages({
              model: IMAGE_GEN_MODEL,
              prompt: prompt,
              config: {
                numberOfImages: 1,
                aspectRatio: '1:1',
                outputMimeType: 'image/jpeg'
              }
            });
            const base64 = response.generatedImages?.[0]?.image?.imageBytes;
            result = { image: base64 ? `data:image/jpeg;base64,${base64}` : null };
        } catch (e: any) {
            console.error("Image Gen Error:", e);
            // Fallback or empty if Imagen fails
            result = { image: null, error: e.message };
        }
        break;
      }

      case 'daily_special': {
        const response = await ai.models.generateContent({
          model: TEXT_MODEL,
          contents: "Generate a creative daily special dish for a cafe. Return as JSON with keys: name, description, price (in INR).",
          config: {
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
          model: TEXT_MODEL,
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
        return res.status(400).json({ error: 'Unknown Action' });
    }

    return res.status(200).json(result);

  } catch (error: any) {
    console.error("AI Proxy Error:", error);
    // Explicitly handle 429 Quota Exceeded to pass the status code correctly
    if (error.message?.includes('429') || error.status === 429 || error.code === 429) {
        return res.status(429).json({ error: 'AI Quota Exceeded. Please try again later.' });
    }
    const status = error.status || 500;
    return res.status(status).json({ error: error.message || 'Internal Server Error' });
  }
}
