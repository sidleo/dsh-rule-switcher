import { defineConfig } from 'tsdown'

const PLUGIN_ID = '@sidleo3/dsh-rule-switcher'

export default defineConfig([
  {
    name: 'dsh-rule-switcher/host',
    entry: { index: 'src/index.ts' },
    format: ['esm'],
    platform: 'node',
    target: 'node22',
    outDir: 'lib',
    dts: false,
    sourcemap: true,
    clean: false,
    outExtensions() {
      return { js: '.js' }
    },
    deps: {
      alwaysBundle: ['zod'],
      onlyBundle: false,
    },
  },
  {
    name: 'dsh-rule-switcher/client',
    entry: { client: 'src/client/index.tsx' },
    format: 'cjs',
    platform: 'browser',
    target: 'es2020',
    outDir: 'lib',
    dts: false,
    sourcemap: true,
    clean: false,
    deps: {
      neverBundle: ['react'],
    },
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `window.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {`,
      footer: 'return module.exports; } });',
      intro: 'var module = { exports: {} }; var exports = module.exports;',
    },
  },
])
