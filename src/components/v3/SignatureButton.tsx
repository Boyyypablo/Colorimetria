"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type BaseProps = {
  children: ReactNode;
  /** Rótulo alternativo (ex.: estado pendente) para preservar a largura estável do botão */
  reserveLabel?: string;
  size?: "md" | "sm";
  fullWidth?: boolean;
  className?: string;
  "aria-label"?: string;
};

type LinkProps = BaseProps & {
  href: string;
  onClick?: () => void;
  type?: never;
  disabled?: never;
};

type ButtonProps = BaseProps & {
  href?: never;
  type?: "button" | "submit" | "reset";
  disabled?: boolean;
  onClick?: () => void;
};

export type SignatureButtonProps = LinkProps | ButtonProps;

function ArrowGlyph() {
  return (
    <span className="v3-signature__arrow" aria-hidden="true">
      <svg
        width="16"
        height="16"
        viewBox="0 0 16 16"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M6 3.5L10.5 8L6 12.5"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function SignatureContent({
  children,
  reserveLabel,
}: {
  children: ReactNode;
  reserveLabel?: string;
}) {
  return (
    <>
      <span className="v3-signature__label">
        {reserveLabel ? (
          <span className="v3-signature__sizer">
            <span>{children}</span>
            <span className="v3-signature__ghost" aria-hidden="true">
              {reserveLabel}
            </span>
          </span>
        ) : (
          children
        )}
      </span>
      <span className="v3-signature__disc" aria-hidden="true">
        <ArrowGlyph />
      </span>
    </>
  );
}

export function SignatureButton(props: SignatureButtonProps) {
  const classes = cn(
    "v3-signature",
    props.size === "sm" && "v3-signature--sm",
    props.fullWidth && "v3-signature--full",
    props.className,
  );

  if (typeof props.href === "string") {
    const isHash = props.href.startsWith("#");
    if (isHash) {
      return (
        <a
          href={props.href}
          className={classes}
          onClick={props.onClick}
          aria-label={props["aria-label"]}
        >
          <SignatureContent reserveLabel={props.reserveLabel}>
            {props.children}
          </SignatureContent>
        </a>
      );
    }
    return (
      <Link
        href={props.href}
        className={classes}
        onClick={props.onClick}
        aria-label={props["aria-label"]}
      >
        <SignatureContent reserveLabel={props.reserveLabel}>
          {props.children}
        </SignatureContent>
      </Link>
    );
  }

  return (
    <button
      type={props.type ?? "button"}
      disabled={props.disabled}
      onClick={props.onClick}
      className={classes}
      aria-label={props["aria-label"]}
    >
      <SignatureContent reserveLabel={props.reserveLabel}>
        {props.children}
      </SignatureContent>
    </button>
  );
}
