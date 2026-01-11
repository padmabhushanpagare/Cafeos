import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  // Load env file based on `mode` in the current working directory.
  const env = loadEnv(mode, '.', '');

  return {
    plugins: [react()],
    // SECURITY PATCH: Removed global process.env.API_KEY definition.
    // Secrets must not be embedded in the client bundle. 
    define: {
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