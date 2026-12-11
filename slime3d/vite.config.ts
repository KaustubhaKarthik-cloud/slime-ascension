import { defineConfig } from 'vite';

// base './' so dist/ runs from any folder or itch.io-style upload; Phaser alone is ~1.5 MB.
export default defineConfig({ base: './', build: { chunkSizeWarningLimit: 2000 } });
