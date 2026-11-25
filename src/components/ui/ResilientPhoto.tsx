"use client";

import { useEffect, useRef, useState } from "react";
import { ImageOff } from "lucide-react";

type ResilientPhotoProps = {
  src: string;
  alt: string;
  className?: string;
  variant?: "thumb" | "portrait" | "mirror";
  fallbackLabel?: string;
};

/**
 * Renderiza a foto enviada pela cliente com fallback editorial suave quando a imagem
 * retorna 404 ou falha ao carregar (inclusive antes da hidratação do React no SSR).
 */
export function ResilientPhoto({
  src,
  alt,
  className,
  variant = "portrait",
  fallbackLabel = "Foto indisponível",
}: ResilientPhotoProps) {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  const hasError = !src || failedSrc === src;

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !src) return;
    if (img.complete && img.naturalWidth === 0) {
      setFailedSrc(src);
    }
  }, [src]);

  if (hasError) {
    return (
      <div
        className={`photo-fallback photo-fallback--${variant}${className ? ` ${className}` : ""}`}
        role="img"
        aria-label={alt || fallbackLabel}
      >
        <span className="photo-fallback__icon" aria-hidden>
          <ImageOff size={variant === "thumb" ? 18 : 24} strokeWidth={1.6} />
        </span>
        {variant !== "thumb" ? (
          <span className="photo-fallback__label">{fallbackLabel}</span>
        ) : null}
      </div>
    );
  }

  return (
    /* eslint-disable-next-line @next/next/no-img-element */
    <img
      ref={imgRef}
      src={src}
      alt={alt}
      className={className}
      onError={() => setFailedSrc(src)}
    />
  );
}
