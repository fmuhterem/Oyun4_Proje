import { defineConfig } from "vite";
import JavaScriptObfuscator from "javascript-obfuscator";

// Production JS code protection: obfuscates ALL game source modules (src/*.js) with RC4 string encoding
// & hex identifier mangling while leaving open-source node_modules (Three.js/GSAP/Capacitor) at native
// V8 JIT speed -> unreadable game code in APK + fast startup + 60 FPS on mid-tier phones!
function prodObfuscatorPlugin(){
  let isProduction = false;
  return {
    name: "prod-js-obfuscator",
    apply: "build",
    enforce: "post",
    configResolved(config){
      isProduction = config.isProduction;
    },
    transform(code, id){
      const norm = id.replace(/\\/g, "/");
      if (!norm.includes("/src/") || norm.includes("node_modules") || !norm.endsWith(".js")) return null;
      const source = isProduction ? code.replace(/import\.meta\.env\.DEV\b/g, "false") : code;
      const res = JavaScriptObfuscator.obfuscate(source, {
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

// Keep Vite's native ES module output so Capacitor dependencies can use import.meta safely.
export default defineConfig({
  base: "./",
  build: {
    emptyOutDir: true,
    sourcemap: false,
    minify: true,
    modulePreload: false,
    chunkSizeWarningLimit: 2500
  },
  plugins: [prodObfuscatorPlugin()]
});
