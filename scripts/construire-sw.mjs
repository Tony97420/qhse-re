// Compile le service worker (src/sw/index.ts) dans public/sw.js. Lancé avant « next dev » et « next build ».
import { build } from "esbuild";

await build({ entryPoints: ["src/sw/index.ts"], outfile: "public/sw.js", bundle: true, minify: true, format: "iife", target: "es2020", logLevel: "warning" });
