import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// base: './' sorgt dafür, dass die App unter https://<name>.github.io/<repo>/ funktioniert.
export default defineConfig({
  base: './',
  plugins: [preact()],
});
