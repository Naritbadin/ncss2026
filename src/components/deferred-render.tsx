"use client";

import { useEffect, useRef, useState } from "react";

export function DeferredRender({
  children,
  fallback,
  minHeight,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
  minHeight?: number;
}) {
  const boundaryRef = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const boundary = boundaryRef.current;
    if (!boundary || !("IntersectionObserver" in window)) {
      setReady(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setReady(true);
        observer.disconnect();
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(boundary);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      className="min-w-0"
      data-deferred-render=""
      data-ready={ready ? "true" : "false"}
      ref={boundaryRef}
      style={minHeight ? { minHeight } : undefined}
    >
      {ready ? children : fallback}
    </div>
  );
}
