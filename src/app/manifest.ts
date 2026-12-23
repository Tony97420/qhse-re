import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "QHSE.RE",
    short_name: "QHSE.RE",
    description: "Qualité, hygiène, sécurité, environnement",
    start_url: "/",
    display: "standalone",
    background_color: "#14181d",
    theme_color: "#14181d",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml" },
    ],
  };
}
