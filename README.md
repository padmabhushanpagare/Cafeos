
# Verve SaaS - Cafe Operating System

Verve is a multi-tenant, AI-powered POS and Management system for cafes.

## 🌟 Application Modes

### 1. Mock / Demo Mode (Default)
If no backend is connected, the app runs in a fully functional **Offline Demo Mode**.
- **Data**: All data (Menu, Orders, Inventory) is stored in your browser's `localStorage`.
- **Persistence**: Data remains saved even if you refresh the page.
- **Login**: Use the **"Instant Demo Login"** button on the login screen.
- **Reset**: To clear data, go to Settings -> Danger Zone -> Factory Reset Local.

### 2. Cloud Mode (Production)
To enable real-time sync across multiple devices, connect a Supabase backend.

## 🚀 Deployment Instructions

### 1. Backend Setup (Supabase)
1. Create a new project at [supabase.com](https://supabase.com).
2. Go to the **SQL Editor** in the left sidebar.
3. **Run Schema**: Open the file `supabase_schema.sql` from this project root, copy its content, and run it in the SQL Editor. **This is critical.** It creates all necessary tables and security policies.
4. **Result**: You should see "Success" after running the script.

### 2. Environment Variables (Vercel/Netlify)
Add the following variables in your hosting provider's settings (Project Settings -> Environment Variables).

| Variable Name | Value | Description |
| :--- | :--- | :--- |
| `VITE_SUPABASE_URL` | `https://your-project.supabase.co` | From Supabase Settings |
| `VITE_SUPABASE_ANON_KEY` | `eyJhbG...` | From Supabase Settings |
| `GOOGLE_API_KEY` | `AIza...` | Google Gemini API Key (Required for AI) |

*Note: You can also use `VITE_API_KEY` or `API_KEY` for the AI key, the server checks all variations.*

### 3. Deploy
1. Push code to GitHub.
2. Import project into Vercel.
3. Add environment variables.
4. Deploy!

### 4. Local Development
To run the AI features locally, you must use the Vercel CLI to emulate the serverless functions:
```bash
npm i -g vercel
vercel dev
```
Running just `npm run dev` (Vite) will start the frontend, but `/api` routes will not work.

## 🛠 Features
- **POS**: Fast, touch-friendly, supports modifiers & voice commands.
- **Kitchen Display**: Real-time ticket management.
- **Inventory**: Recipe-based deduction, wastage tracking, and AI forecasting.
- **AI Manager**: Chat agent for insights and quick actions.
- **Staff**: Time clock & payroll estimation.
- **Multi-Tenant**: Supports multiple outlets (Buzz, HNT) with data isolation.

## 📱 PWA
This app is PWA-ready.
- **iOS**: Share -> Add to Home Screen.
- **Android**: Chrome Menu -> Install App.
