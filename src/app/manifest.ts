import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NCSS 2026",
    short_name: "NCSS 2026",
    description: "ระบบสารสนเทศโรงเรียนนาจานศึกษา",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#f6f7f8",
    theme_color: "#c7360a",
    lang: "th",
    categories: ["education", "productivity"],
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/apple-icon.png",
        sizes: "180x180",
        type: "image/png",
        purpose: "any",
      },
    ],
  };
}
