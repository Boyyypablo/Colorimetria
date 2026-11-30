import { cn } from "@/lib/utils";

type Size = "sm" | "md" | "lg" | "xl";
type Bg = "dark" | "light";

type Props = {
  size?: Size;
  bg?: Bg;
  showTagline?: boolean;
  className?: string;
};

const SIZE_PX: Record<Size, { w: number; h: number }> = {
  sm: { w: 128, h: 44 },
  md: { w: 180, h: 62 },
  lg: { w: 240, h: 82 },
  xl: { w: 320, h: 110 },
};

export function GlowingLogo({
  size = "md",
  bg = "light",
  showTagline = true,
  className,
}: Props) {
  const dims = SIZE_PX[size];
  const src =
    bg === "dark"
      ? "/brand/glowing/logo-full-color-dark.svg"
      : "/brand/glowing/logo-full-color.svg";

  return (
    <span
      className={cn(
        "glowing-logo",
        `glowing-logo--${size}`,
        `glowing-logo--${bg}`,
        className,
      )}
    >
      {/* SVG estático do kit — <img> evita restrições do next/image com SVG */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt="Glowing"
        width={dims.w}
        height={dims.h}
        className="glowing-logo__mark"
        decoding="async"
      />
      {showTagline ? (
        <span className="glowing-logo__tag">Colorimetria & Estética</span>
      ) : null}
    </span>
  );
}
