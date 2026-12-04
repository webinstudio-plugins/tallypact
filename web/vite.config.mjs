import { createRequire } from 'node:module'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  optimizeDeps: {
    esbuildOptions: {
      plugins: [
        {
          name: 'resolve-package-relative-js',
          setup(build) {
            // Resolve package-local imports directly on restricted Windows workspaces.
            if (process.platform !== 'win32') return
            build.onResolve(
              { filter: /^\.\.?\/.*\.js$/ },
              ({ path, importer }) => {
                if (/[\\/]node_modules[\\/]/.test(importer)) {
                  return { path: createRequire(importer).resolve(path) }
                }
              },
            )
          },
        },
      ],
    },
  },
})
