import { defineConfig } from "vite";
// base "./" + classic IIFE bundle => dist/index.html also works when double-clicked (file://)
export default defineConfig({
  base: "./",
  build: {
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
    modulePreload: false,
    chunkSizeWarningLimit: 1500
  },
  plugins: [{
    name: "file-protocol-friendly",
    enforce: "post",
    transformIndexHtml(html){
      return html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>')
                 .replace(/ crossorigin/g, "");
    }
  }]
});
