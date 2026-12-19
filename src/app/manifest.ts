import type { MetadataRoute } from "next";
import { DEFAULT_SCHOOL_PROFILE } from "@/lib/school-profile";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NCSS 2026",
    short_name: "NCSS 2026",
    description: `ระบบสารสนเทศ${DEFAULT_SCHOOL_PROFILE.nameTh}`,
    start_url: "/login",
    scope: "/",
    display: "standalone",
    background_color: "#eef1fc",
    theme_color: "#3454cf",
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
