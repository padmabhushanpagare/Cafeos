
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

### 1. Database Setup (Supabase)
1. Create a new project at [supabase.com](https://supabase.com).
2. Go to the **SQL Editor** in your Supabase dashboard.
3. **Run Schema**: Open the file `supabase_schema.sql` from this project root, copy its content, and run it in the SQL Editor. **This is critical.** It creates all necessary tables and security policies.
4. **Result**: You should see "Success" after running the script.

### 2. Environment Variables (Vercel/Netlify)
Set these in your hosting provider's settings to activate Cloud Mode. 

```env
VITE_SUPABASE_URL=your_supabase_project_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_API_KEY=your_google_gemini_api_key
```

*Note: If these keys are missing or invalid, the app automatically falls back to Mock Mode.*

### 3. Deploy
1. Push code to GitHub.
2. Import project into Vercel/Netlify.
3. Add environment variables.
4. Deploy!

## 🛠 Features
- **POS**: Fast, touch-friendly, supports modifiers & voice commands.
- **Kitchen Display**: Real-time ticket management.
- **Inventory**: Recipe-based deduction, wastage tracking, and AI forecasting.
- **AI Manager**: Chat agent for insights and quick actions (Requires `VITE_API_KEY`).
- **Staff**: Time clock & payroll estimation.
- **Multi-Tenant**: Supports multiple outlets (Buzz, HNT) with data isolation.

## 📱 PWA
This app is PWA-ready.
- **iOS**: Share -> Add to Home Screen.
- **Android**: Chrome Menu -> Install App.
