import { defineConfig } from "vite";
import JavaScriptObfuscator from "javascript-obfuscator";

// Production JS code protection: obfuscates ALL game source modules (src/*.js) with RC4 string encoding
// & hex identifier mangling while leaving open-source node_modules (Three.js/GSAP/Capacitor) at native
// V8 JIT speed -> unreadable game code in APK + fast startup + 60 FPS on mid-tier phones!
function prodObfuscatorPlugin(){
  return {
    name: "prod-js-obfuscator",
    apply: "build",
    enforce: "post",
    transform(code, id){
      const norm = id.replace(/\\/g, "/");
      if (!norm.includes("/src/") || norm.includes("node_modules") || !norm.endsWith(".js")) return null;
      const res = JavaScriptObfuscator.obfuscate(code, {
        compact: true,
        controlFlowFlattening: false,
        deadCodeInjection: false,
        debugProtection: false,
        identifierNamesGenerator: "hexadecimal",
        renameGlobals: false,
        selfDefending: false,
        simplify: true,
        splitStrings: false,
        stringArray: true,
        stringArrayCallsTransform: true,
        stringArrayEncoding: ["rc4"],
        stringArrayIndexShift: true,
        stringArrayRotate: true,
        stringArrayShuffle: true,
        stringArrayThreshold: 0.80,
        unicodeEscapeSequence: false
      });
      return { code: res.getObfuscatedCode(), map: null };
    }
  };
}

// base "./" + classic IIFE bundle => dist/index.html also works when double-clicked (file://)
export default defineConfig({
  base: "./",
  build: {
    sourcemap: false,
    minify: true,
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
    modulePreload: false,
    chunkSizeWarningLimit: 2500
  },
  plugins: [
    prodObfuscatorPlugin(),
    {
      name: "file-protocol-friendly",
      enforce: "post",
      transformIndexHtml(html){
        return html.replace(/<script type="module" crossorigin src="([^"]+)"><\/script>/, '<script defer src="$1"></script>')
                   .replace(/ crossorigin/g, "");
      }
    }
  ]
});
