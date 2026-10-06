"use client";

import Image from "next/image";

type Props = {
  code: string;
  name: string;
  personType: "staff" | "students";
  size?: "sm" | "list" | "lg";
  fit?: "cover" | "contain";
  priority?: boolean;
  revision?: number;
};

const frameClasses = {
  sm: "h-12 w-12 rounded-md",
  list: "h-20 w-16 rounded-lg",
  lg: "h-52 w-40 rounded-lg",
};
const imageSizes = {
  sm: "48px",
  list: "64px",
  lg: "160px",
};
const zoomClasses = {
  sm: "",
  list: "scale-125",
  lg: "",
};

export function ProfilePhoto({ code, name, personType, size = "sm", fit = "cover", priority = false, revision = 0 }: Props) {
  const photoCode = encodeURIComponent(code.trim().toLowerCase());
  const imageClassName = fit === "contain"
    ? "object-contain"
    : `object-cover object-top ${zoomClasses[size]}`;

  return (
    <span
      className={`relative block shrink-0 overflow-hidden border bg-muted ${frameClasses[size]}`}
    >
      <Image
        alt={`รูปภาพ ${name}`}
        className={`pointer-events-none select-none ${imageClassName}`}
        fill
        unoptimized
        priority={priority}
        sizes={imageSizes[size]}
        src={`/profile-images/${personType}/${photoCode}.jpg${revision ? `?v=${revision}` : ""}`}
      />
    </span>
  );
}
