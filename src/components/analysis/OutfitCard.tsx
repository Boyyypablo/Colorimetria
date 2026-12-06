import { motion } from "motion/react";
import { Heart, Sparkles } from "lucide-react";
import { OutfitFlatLay } from "@/components/analysis/OutfitFlatLay";
import type {
  Occasion,
  Outfit,
  OutfitPieceKind,
  OutfitRole,
} from "@/lib/wardrobe/outfits";

const KIND_LABEL: Record<OutfitPieceKind, { pt: string; en: string }> = {
  blusa: { pt: "Blusa", en: "Top" },
  camisa: { pt: "Camisa", en: "Shirt" },
  vestido: { pt: "Vestido", en: "Dress" },
  blazer: { pt: "Blazer", en: "Blazer" },
  calca: { pt: "Calça", en: "Trousers" },
  saia: { pt: "Saia", en: "Skirt" },
  sapato: { pt: "Sapato", en: "Shoes" },
  bolsa: { pt: "Bolsa", en: "Bag" },
};

const ROLE_LABEL: Record<OutfitRole, { pt: string; en: string }> = {
  face: { pt: "Perto do rosto", en: "Near your face" },
  base: { pt: "Base", en: "Base" },
  accent: { pt: "Detalhe", en: "Accent" },
};

export const OCCASION_LABEL: Record<Occasion, { pt: string; en: string }> = {
  trabalho: { pt: "Trabalho", en: "Work" },
  casual: { pt: "Casual", en: "Casual" },
  noite: { pt: "Noite", en: "Evening" },
};

const PLAN_AREA_LABEL: Record<string, { pt: string; en: string }> = {
  acessorio: { pt: "Acessório", en: "Accessory" },
  batom: { pt: "Batom", en: "Lipstick" },
  sombra: { pt: "Sombra", en: "Eyeshadow" },
};

const ROLES: OutfitRole[] = ["face", "base", "accent"];

function joinKinds(kinds: OutfitPieceKind[], isEn: boolean): string {
  const labels = kinds.map((k) => KIND_LABEL[k][isEn ? "en" : "pt"]);
  if (labels.length <= 1) return labels[0] ?? "";
  const last = labels.pop()!;
  return `${labels.join(", ")} ${isEn ? "and" : "e"} ${last.toLowerCase()}`;
}

export function OutfitCard({
  look,
  isEn,
  isFav,
  onToggleFav,
  index,
}: {
  look: Outfit;
  isEn: boolean;
  isFav: boolean;
  onToggleFav: () => void;
  index: number;
}) {
  const lang = isEn ? "en" : "pt";

  // Agrupa peças da mesma cor e papel: "Calça e sapato · Camelo".
  const groups: Array<{
    role: OutfitRole;
    hex: string;
    name: string;
    kinds: OutfitPieceKind[];
  }> = [];
  for (const role of ROLES) {
    for (const piece of look.pieces.filter((p) => p.role === role)) {
      const existing = groups.find(
        (g) => g.role === role && g.hex === piece.hex,
      );
      if (existing) existing.kinds.push(piece.kind);
      else
        groups.push({
          role,
          hex: piece.hex,
          name: piece.name,
          kinds: [piece.kind],
        });
    }
  }
  const roleHex = (role: OutfitRole) =>
    groups.find((g) => g.role === role)?.hex ?? "transparent";

  const finish = [
    look.makeup.lipstick
      ? { label: isEn ? "Lipstick" : "Batom", ...look.makeup.lipstick }
      : null,
    look.makeup.eyeshadow
      ? { label: isEn ? "Eyeshadow" : "Sombra", ...look.makeup.eyeshadow }
      : null,
    look.makeup.blush ? { label: "Blush", ...look.makeup.blush } : null,
    look.metal ? { label: "Metal", ...look.metal, metal: true } : null,
  ].filter((f): f is NonNullable<typeof f> => f !== null);

  const flatLayLabel = `${look.title}: ${groups
    .map((g) => `${joinKinds(g.kinds, isEn)} ${g.name}`)
    .join(", ")}`;

  return (
    <motion.article
      className={`ar-outfit${look.source === "plan" ? " ar-outfit--plan" : ""}`}
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.3,
        delay: index * 0.06,
        ease: [0.22, 1, 0.36, 1],
      }}
    >
      <div className="ar-outfit__stage">
        <OutfitFlatLay look={look} label={flatLayLabel} />
      </div>

      <div className="ar-outfit__body">
        <header className="ar-outfit__head">
          <div>
            <p className="ar-outfit__eyebrow">
              {look.source === "plan" ? (
                <span className="ar-outfit__badge">
                  <Sparkles size={12} aria-hidden />
                  {isEn ? "Personal plan" : "Plano personalizado"}
                </span>
              ) : null}
              <span>{OCCASION_LABEL[look.occasion][lang]}</span>
            </p>
            <h3 className="ar-outfit__title">{look.title}</h3>
          </div>
          <button
            type="button"
            className={`ar-fav-btn ar-fav-btn--row${isFav ? " ar-fav-btn--on" : ""}`}
            aria-pressed={isFav}
            aria-label={
              isFav
                ? isEn
                  ? `Remove ${look.title} from saved`
                  : `Remover ${look.title} das favoritas`
                : isEn
                  ? `Save ${look.title}`
                  : `Favoritar ${look.title}`
            }
            onClick={onToggleFav}
          >
            <Heart
              size={14}
              fill={isFav ? "currentColor" : "none"}
              aria-hidden
            />
          </button>
        </header>

        <ul className="ar-outfit__pieces">
          {groups.map((g) => (
            <li key={`${g.role}-${g.hex}`} className="ar-outfit__piece">
              <span
                className="ar-outfit__swatch"
                style={{ background: g.hex }}
                aria-hidden
              />
              <span className="ar-outfit__piece-copy">
                <span className="ar-outfit__piece-kind">
                  {joinKinds(g.kinds, isEn)}
                </span>
                <span className="ar-outfit__piece-name">{g.name}</span>
              </span>
              <span className={`ar-outfit__role ar-outfit__role--${g.role}`}>
                {ROLE_LABEL[g.role][lang]}
              </span>
            </li>
          ))}
        </ul>

        <div className="ar-outfit__ratio">
          <div className="ar-outfit__ratio-bar" aria-hidden>
            {ROLES.map((role) =>
              look.proportion[role] > 0 ? (
                <span
                  key={role}
                  style={{
                    width: `${look.proportion[role]}%`,
                    background: roleHex(role),
                  }}
                />
              ) : null,
            )}
          </div>
          <p className="ar-outfit__ratio-legend">
            {ROLES.filter((r) => look.proportion[r] > 0)
              .map((r) => `${ROLE_LABEL[r][lang]} ${look.proportion[r]}%`)
              .join(" · ")}
          </p>
        </div>

        <ul
          className="ar-outfit__finish"
          aria-label={isEn ? "Makeup and metal" : "Maquiagem e metal"}
        >
          {finish.map((f) => (
            <li key={f.label} className="ar-outfit__finish-item">
              <span
                className={`ar-outfit__finish-dot${"metal" in f ? " ar-outfit__finish-dot--metal" : ""}`}
                style={{ background: f.hex }}
                aria-hidden
              />
              <span className="ar-outfit__finish-copy">
                <span className="ar-outfit__finish-label">{f.label}</span>
                <span className="ar-outfit__finish-name">{f.name}</span>
              </span>
            </li>
          ))}
        </ul>

        <p className="ar-outfit__why">{look.why}</p>

        {look.plan ? (
          <div className="ar-outfit__plan">
            <p className="ar-outfit__plan-text">{look.plan.suggestion}</p>
            <p className="ar-outfit__plan-do">
              <strong>{isEn ? "Do: " : "Faça: "}</strong>
              {look.plan.do}
            </p>
            <p className="ar-outfit__plan-dont">
              <strong>{isEn ? "Avoid: " : "Evite: "}</strong>
              {look.plan.dont}
            </p>
            {look.plan.extras.length > 0 ? (
              <ul className="ar-outfit__plan-extras">
                {look.plan.extras.map((extra, i) => (
                  <li key={`${extra.area}-${i}`}>
                    <strong>
                      {
                        (PLAN_AREA_LABEL[extra.area] ?? {
                          pt: extra.area,
                          en: extra.area,
                        })[lang]
                      }
                      :
                    </strong>{" "}
                    {extra.suggestion}
                    {extra.colors.map((hex) => (
                      <span
                        key={hex}
                        className="ar-outfit__plan-dot"
                        style={{ background: hex }}
                        aria-hidden
                      />
                    ))}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </motion.article>
  );
}
