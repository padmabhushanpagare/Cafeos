import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, '.', '');

  return {
    plugins: [react()],
    // Defines global constants that are replaced at build time.
    // This allows us to use process.env.API_KEY in the browser for the GenAI SDK.
    define: {
      'process.env.API_KEY': JSON.stringify(env.VITE_GEMINI_API_KEY || env.VITE_API_KEY),
      'process.env.NODE_ENV': JSON.stringify(mode),
    },
    build: {
      outDir: 'dist',
      sourcemap: false, // Security: Don't expose source code in production
      rollupOptions: {
        output: {
          // Optimization: Split vendor chunks for better caching
          manualChunks: {
            vendor: ['react', 'react-dom', 'lucide-react', 'recharts'],
            supabase: ['@supabase/supabase-js'],
            ai: ['@google/genai']
          }
        }
      }
    },
    server: {
      port: 3000,
      host: true
    }
  };
});