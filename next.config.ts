import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // pdfkit lit ses polices sur le disque : il ne doit pas être regroupé dans le code serveur.
  serverExternalPackages: ["pdfkit"],
  // Le service worker doit être relu à chaque visite, pour suivre les mises à jour.
  headers: async () => [{ source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] }],
  experimental: {
    // Envoi de fichiers : 25 Mo par envoi (src/lib/diffusions.ts), plus une marge pour le formulaire.
    serverActions: { bodySizeLimit: "27mb" },
    proxyClientMaxBodySize: "27mb",
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
