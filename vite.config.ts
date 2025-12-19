
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  define: {
    // Map VITE_ prefixed variables to process.env for Gemini SDK compatibility
    'process.env.API_KEY': JSON.stringify(process.env.VITE_API_KEY || ''),
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV || 'production')
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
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
});
