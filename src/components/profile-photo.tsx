"use client";

import Image from "next/image";
import { useState } from "react";

type Props = {
  code: string;
  name: string;
  personType: "staff" | "students";
  size?: "sm" | "list" | "lg";
  fit?: "cover" | "contain";
};

const extensions = ["jpg", "png", "webp"];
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

export function ProfilePhoto({ code, name, personType, size = "sm", fit = "cover" }: Props) {
  const [attempt, setAttempt] = useState(0);
  const isFallback = attempt >= extensions.length;
  const imageClassName = isFallback
    ? "object-contain p-2"
    : fit === "contain"
      ? "object-contain"
      : `object-cover object-top ${zoomClasses[size]}`;

  return (
    <span
      className={`relative block shrink-0 overflow-hidden border bg-muted ${frameClasses[size]}`}
    >
      <Image
        alt={`รูปภาพ ${name}`}
        className={imageClassName}
        fill
        onError={() => setAttempt((value) => value + 1)}
        quality={72}
        sizes={imageSizes[size]}
        src={
          isFallback
            ? "/profile-images/default-profile.svg"
            : `/profile-images/${personType}/${code}.${extensions[attempt]}`
        }
      />
    </span>
  );
}
