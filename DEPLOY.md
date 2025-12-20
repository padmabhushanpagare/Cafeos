
# Verve SaaS Deployment Guide

This guide covers how to deploy the Verve Cafe OS to a production environment using **Vercel** and **Supabase**.

---

## 1. Backend Setup (Supabase)

Supabase provides the database, authentication, and real-time capabilities.

1.  **Create Project**: Go to [supabase.com](https://supabase.com) and create a new project.
2.  **Get Credentials**:
    *   Go to **Settings** -> **API**.
    *   Copy the `Project URL`.
    *   Copy the `anon` / `public` API Key.
3.  **Setup Database**:
    *   Go to the **SQL Editor** in the left sidebar.
    *   Open the file `supabase_schema.sql` from your project folder.
    *   Copy the entire content and paste it into the Supabase SQL Editor.
    *   Click **Run**.
    *   *Success Check*: You should see "Success" in the results pane.

---

## 2. Frontend Deployment (Vercel)

Vercel is recommended for hosting this Vite React application.

1.  **Push Code**: Ensure your code is pushed to a Git repository (GitHub/GitLab/Bitbucket).
2.  **Import Project**:
    *   Go to [vercel.com](https://vercel.com) and click **Add New Project**.
    *   Select your repository.
3.  **Configure Build**:
    *   **Framework Preset**: Vite
    *   **Root Directory**: `./` (default)
    *   **Build Command**: `npm run build` (or `vite build`)
    *   **Output Directory**: `dist`
4.  **Environment Variables**:
    Add the following variables in the "Environment Variables" section:

    | Variable Name | Value | Description |
    | :--- | :--- | :--- |
    | `VITE_SUPABASE_URL` | `https://your-project.supabase.co` | From Supabase Settings |
    | `VITE_SUPABASE_ANON_KEY` | `eyJhbG...` | From Supabase Settings |
    | `VITE_API_KEY` | `AIza...` | Google Gemini API Key |

5.  **Deploy**: Click **Deploy**.

---

## 3. Post-Deployment Checks

1.  **Visit URL**: Open your live Vercel URL.
2.  **Verify Cloud Connection**:
    *   Log in (or use Demo Login).
    *   Check the sidebar. You should see a **GREEN "CLOUD"** badge.
    *   If you see an **AMBER "DEMO"** badge, the app failed to connect to Supabase (check Env Vars).
3.  **Seed Data**:
    *   Go to **Settings**.
    *   Click **"Initial Sync / Populate Demo Data"**.
    *   This will populate your fresh Supabase database with the menu items and inventory.

---

## 4. PWA Installation

Your deployed app is a Progressive Web App (PWA).
-   **Mobile**: Open in Chrome/Safari -> "Add to Home Screen".
-   **Desktop**: Click the "Install App" button in the sidebar (Chrome/Edge only).

---

## Troubleshooting

-   **White Screen?** Check the browser console for errors.
-   **"Relation does not exist"?** You didn't run the `supabase_schema.sql` script.
-   **Login Fails?** Check `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
