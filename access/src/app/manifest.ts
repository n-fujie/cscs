import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "CSCS Access",
    short_name: "CSCS Access",
    description: "Housing access records, appeal preparation and support search. Research build of CSCS.",
    start_url: "/ja",
    scope: "/",
    display: "standalone",
    background_color: "#f7f7f4",
    theme_color: "#111111",
    lang: "ja",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
