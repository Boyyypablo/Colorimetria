"use client";

import { useI18n } from "@/components/i18n/I18nProvider";

type Props = {
  items: Array<{ href: string; label: string }>;
};

export function AnalysisNav({ items }: Props) {
  const { isEn } = useI18n();
  if (items.length === 0) return null;
  return (
    <nav className="analysis-nav" aria-label={isEn ? "Reading sections" : "Seções do resultado"}>
      {items.map((item) => (
        <a key={item.href} href={item.href}>
          {item.label}
        </a>
      ))}
    </nav>
  );
}
