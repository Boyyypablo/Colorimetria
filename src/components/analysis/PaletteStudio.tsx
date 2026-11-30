"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import {
  Ban,
  Check,
  Columns2,
  Copy,
  Heart,
  RefreshCw,
  Sparkles,
  Square,
} from "lucide-react";
import {
  favoritesStorageKey,
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  normalizeFavoriteId,
  subscribeFavorites,
  toggleStoredFavorite,
} from "@/lib/analysis/favorites";
import {
  PALETTE_FILTER_OPTIONS,
  matchesPaletteFilter,
  resolveColorName,
  type PaletteFilterId,
} from "@/lib/color/color-names";
import { useI18n } from "@/components/i18n/I18nProvider";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";

type PaletteSwatch = {
  hex: string;
  why: string;
  label?: string;
};

type Props = {
  analysisId?: string;
  photoUrl: string;
  seasonName: string | null;
  useColors: PaletteSwatch[];
  avoidColors: string[];
};

const DEFAULT_USE_WHY_PT =
  "Harmoniza com seu subtom natural e ilumina o rosto.";
const DEFAULT_USE_WHY_EN =
  "Harmonizes with your natural undertone and brightens your face.";
const DEFAULT_AVOID_WHY_PT =
  "Tende a pesar ou apagar seu contraste perto do rosto — prefira em acessórios ou longe do colo.";
const DEFAULT_AVOID_WHY_EN =
  "Tends to weigh down or mute your contrast near the face — better for accessories or away from the neckline.";

export function PaletteStudio({
  analysisId = "default",
  photoUrl,
  seasonName,
  useColors,
  avoidColors,
}: Props) {
  const { isEn } = useI18n();
  const defaultUseWhy = isEn ? DEFAULT_USE_WHY_EN : DEFAULT_USE_WHY_PT;
  const defaultAvoidWhy = isEn ? DEFAULT_AVOID_WHY_EN : DEFAULT_AVOID_WHY_PT;
  const [mirrorMode, setMirrorMode] = useState<"single" | "compare">("single");
  const [singleFocus, setSingleFocus] = useState<"use" | "avoid">("use");
  const [activeUseIndex, setActiveUseIndex] = useState(0);
  const [activeAvoidIndex, setActiveAvoidIndex] = useState(0);
  const [activeFilter, setActiveFilter] = useState<PaletteFilterId | "favorites">("all");
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const favKey = favoritesStorageKey(analysisId, "palette");
  const favoriteHexes = useSyncExternalStore(
    subscribeFavorites,
    () => getFavoritesSnapshot(favKey),
    getFavoritesServerSnapshot,
  );
  const favoriteSet = useMemo(() => new Set(favoriteHexes), [favoriteHexes]);

  function toggleFavoriteHex(hex: string) {
    toggleStoredFavorite(favKey, hex);
  }

  const dedupedAvoidColors = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const hex of avoidColors) {
      const trimmed = hex.trim();
      if (!trimmed) continue;
      const key = trimmed.toUpperCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(trimmed);
    }
    return out;
  }, [avoidColors]);

  const canCompare = useColors.length > 0 && dedupedAvoidColors.length > 0;
  const effectiveMode = canCompare ? mirrorMode : "single";

  const currentUse = useColors[activeUseIndex] ?? useColors[0] ?? {
    hex: "#b8603a",
    why: defaultUseWhy,
  };
  const currentUseName = resolveColorName(currentUse.hex, currentUse.label);

  const currentAvoidHex =
    dedupedAvoidColors[activeAvoidIndex] ?? dedupedAvoidColors[0] ?? null;
  const currentAvoidName = currentAvoidHex
    ? resolveColorName(currentAvoidHex)
    : null;

  const singleSelected =
    singleFocus === "avoid" && currentAvoidHex
      ? {
          hex: currentAvoidHex,
          name: currentAvoidName || resolveColorName(currentAvoidHex),
          kind: "avoid" as const,
          why: defaultAvoidWhy,
        }
      : {
          hex: currentUse.hex,
          name: currentUseName,
          kind: "use" as const,
          why: currentUse.why || defaultUseWhy,
        };

  const indexedUseColors = useMemo(
    () =>
      useColors.map((item, idx) => ({
        ...item,
        originalIndex: idx,
        name: resolveColorName(item.hex, item.label),
      })),
    [useColors],
  );

  const filterCounts = useMemo(() => {
    const counts: Record<PaletteFilterId, number> = {
      all: indexedUseColors.length,
      neutrals: 0,
      accents: 0,
      light: 0,
      deep: 0,
    };
    for (const item of indexedUseColors) {
      if (matchesPaletteFilter(item.hex, "neutrals")) counts.neutrals += 1;
      if (matchesPaletteFilter(item.hex, "accents")) counts.accents += 1;
      if (matchesPaletteFilter(item.hex, "light")) counts.light += 1;
      if (matchesPaletteFilter(item.hex, "deep")) counts.deep += 1;
    }
    return counts;
  }, [indexedUseColors]);

  const favoriteCount = useMemo(
    () =>
      indexedUseColors.filter((item) =>
        favoriteSet.has(normalizeFavoriteId(item.hex)),
      ).length,
    [indexedUseColors, favoriteSet],
  );

  const filteredUseColors = useMemo(() => {
    if (activeFilter === "favorites") {
      return indexedUseColors.filter((item) =>
        favoriteSet.has(normalizeFavoriteId(item.hex)),
      );
    }
    return indexedUseColors.filter((item) =>
      matchesPaletteFilter(item.hex, activeFilter),
    );
  }, [indexedUseColors, activeFilter, favoriteSet]);

  function selectUse(originalIndex: number) {
    if (!useColors[originalIndex]) return;
    setActiveUseIndex(originalIndex);
    setSingleFocus("use");
  }

  function selectAvoid(index: number) {
    if (!dedupedAvoidColors[index]) return;
    setActiveAvoidIndex(index);
    setSingleFocus("avoid");
  }

  function cycleNextUse() {
    if (useColors.length === 0) return;
    const nextIdx = (activeUseIndex + 1) % useColors.length;
    selectUse(nextIdx);
  }

  function cycleNextAvoid() {
    if (dedupedAvoidColors.length === 0) return;
    const nextIdx = (activeAvoidIndex + 1) % dedupedAvoidColors.length;
    setActiveAvoidIndex(nextIdx);
  }

  async function copyHex(hex: string) {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      window.setTimeout(() => {
        setCopiedHex((cur) => (cur === hex ? null : cur));
      }, 1800);
    } catch {
      /* clipboard indisponível */
    }
  }

  return (
    <div className="ar-palette">
      {canCompare && (
        <div
          className="ar-mirror-mode"
          role="group"
          aria-label={isEn ? "Color mirror mode" : "Modo do espelho de cores"}
        >
          <button
            type="button"
            className={`ar-mirror-mode__btn${effectiveMode === "single" ? " ar-mirror-mode__btn--on" : ""}`}
            aria-pressed={effectiveMode === "single"}
            onClick={() => setMirrorMode("single")}
          >
            <Square size={14} aria-hidden />
            <span>{isEn ? "Single mirror" : "Espelho simples"}</span>
          </button>
          <button
            type="button"
            className={`ar-mirror-mode__btn${effectiveMode === "compare" ? " ar-mirror-mode__btn--on" : ""}`}
            aria-pressed={effectiveMode === "compare"}
            onClick={() => setMirrorMode("compare")}
          >
            <Columns2 size={14} aria-hidden />
            <span>{isEn ? "Side by Side (Wear × Avoid)" : "Comparar Lado a Lado (Usar × Evitar)"}</span>
          </button>
        </div>
      )}

      {effectiveMode === "compare" && currentAvoidHex ? (
        <div
          className="ar-drape-compare"
          aria-label="Comparação lado a lado entre cor para usar e cor para evitar"
        >
          <article
            className="ar-drape-compare__pane ar-drape-compare__pane--use"
            style={{ ["--drape" as string]: currentUse.hex }}
          >
            <span className="ar-drape__pill ar-drape__pill--use">
              <Sparkles size={13} aria-hidden /> {isEn ? "Wear" : "Usar"}
              {seasonName ? ` · ${seasonName}` : ""}
            </span>

            <div className="ar-drape__stage">
              <div className="ar-drape__aura" aria-hidden />
              <motion.div
                key={`cmp-use-${currentUse.hex}`}
                className="ar-drape__frame ar-drape__frame--compact"
                initial={{ scale: 0.96, opacity: 0.85 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
              >
                <ResilientPhoto
                  src={photoUrl}
                  alt={`Teste com ${currentUseName} (${currentUse.hex})`}
                  className="ar-drape__photo"
                  variant="mirror"
                />
                <div className="ar-drape__collar" aria-hidden />
              </motion.div>
            </div>

            <div className="ar-drape-compare__meta">
              <div className="ar-drape__hex-row">
                <span
                  className="ar-drape__dot"
                  style={{ background: currentUse.hex }}
                  aria-hidden
                />
                <div className="ar-drape__name-wrap">
                  <h3 className="ar-drape__name">{currentUseName}</h3>
                  <button
                    type="button"
                    className="ar-drape__hex-copy"
                    onClick={() => void copyHex(currentUse.hex)}
                  >
                    {copiedHex === currentUse.hex ? (
                      <>
                        <Check size={12} aria-hidden /> {isEn ? "Copied!" : "Copiado!"}
                      </>
                    ) : (
                      <>
                        <Copy size={12} aria-hidden /> {currentUse.hex}
                      </>
                    )}
                  </button>
                </div>
              </div>
              <p className="ar-drape__why">
                {currentUse.why || defaultUseWhy}
              </p>
              <button
                type="button"
                className="ar-drape__btn ar-drape__btn--ghost"
                onClick={cycleNextUse}
              >
                <RefreshCw size={14} aria-hidden />
                {isEn ? "Next wear tone" : "Trocar cor para usar"}
              </button>
            </div>
          </article>

          <article
            className="ar-drape-compare__pane ar-drape-compare__pane--avoid"
            style={{ ["--drape" as string]: currentAvoidHex }}
          >
            <span className="ar-drape__pill ar-drape__pill--avoid">
              <Ban size={13} aria-hidden /> {isEn ? "Keep away from face" : "Evitar perto do rosto"}
            </span>

            <div className="ar-drape__stage">
              <div className="ar-drape__aura" aria-hidden />
              <motion.div
                key={`cmp-avoid-${currentAvoidHex}`}
                className="ar-drape__frame ar-drape__frame--compact"
                initial={{ scale: 0.96, opacity: 0.85 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 26 }}
              >
                <ResilientPhoto
                  src={photoUrl}
                  alt={`Comparação com ${currentAvoidName} (${currentAvoidHex})`}
                  className="ar-drape__photo"
                  variant="mirror"
                />
                <div className="ar-drape__collar" aria-hidden />
              </motion.div>
            </div>

            <div className="ar-drape-compare__meta">
              <div className="ar-drape__hex-row">
                <span
                  className="ar-drape__dot"
                  style={{ background: currentAvoidHex }}
                  aria-hidden
                />
                <div className="ar-drape__name-wrap">
                  <h3 className="ar-drape__name">{currentAvoidName}</h3>
                  <button
                    type="button"
                    className="ar-drape__hex-copy"
                    onClick={() => void copyHex(currentAvoidHex)}
                  >
                    {copiedHex === currentAvoidHex ? (
                      <>
                        <Check size={12} aria-hidden /> {isEn ? "Copied!" : "Copiado!"}
                      </>
                    ) : (
                      <>
                        <Copy size={12} aria-hidden /> {currentAvoidHex}
                      </>
                    )}
                  </button>
                </div>
              </div>
              <p className="ar-drape__why">{defaultAvoidWhy}</p>
              <button
                type="button"
                className="ar-drape__btn ar-drape__btn--ghost"
                onClick={cycleNextAvoid}
              >
                <RefreshCw size={14} aria-hidden />
                {isEn ? "Next avoid tone" : "Trocar cor para evitar"}
              </button>
            </div>
          </article>
        </div>
      ) : (
        /* Espelho interativo simples */
        <div
          className="ar-drape"
          style={{ ["--drape" as string]: singleSelected.hex }}
        >
          <div className="ar-drape__stage">
            <div className="ar-drape__aura" aria-hidden />
            <motion.div
              key={singleSelected.hex}
              className="ar-drape__frame"
              initial={{ scale: 0.96, opacity: 0.85 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 320, damping: 26 }}
            >
              <ResilientPhoto
                src={photoUrl}
                alt={`Teste com ${singleSelected.name} perto do seu rosto`}
                className="ar-drape__photo"
                variant="mirror"
              />
              <div className="ar-drape__collar" aria-hidden />
            </motion.div>
          </div>

          <div className="ar-drape__info">
            <span
              className={`ar-drape__pill ${
                singleSelected.kind === "use"
                  ? "ar-drape__pill--use"
                  : "ar-drape__pill--avoid"
              }`}
            >
              {singleSelected.kind === "use" ? (
                <>
                  <Sparkles size={13} aria-hidden /> {isEn ? "In your palette" : "Na sua paleta"}
                  {seasonName ? ` · ${seasonName}` : ""}
                </>
              ) : (
                <>
                  <Ban size={13} aria-hidden /> {isEn ? "Better away from the face" : "Melhor longe do rosto"}
                </>
              )}
            </span>

            <div className="ar-drape__hex-row">
              <span
                className="ar-drape__dot"
                style={{ background: singleSelected.hex }}
                aria-hidden
              />
              <div className="ar-drape__name-wrap">
                <h3 className="ar-drape__name">{singleSelected.name}</h3>
                <button
                  type="button"
                  className="ar-drape__hex-copy"
                  onClick={() => void copyHex(singleSelected.hex)}
                  aria-label={`Copiar código ${singleSelected.hex}`}
                >
                  {copiedHex === singleSelected.hex ? (
                    <>
                      <Check size={12} aria-hidden /> Copiado!
                    </>
                  ) : (
                    <>
                      <Copy size={12} aria-hidden /> {singleSelected.hex}
                    </>
                  )}
                </button>
              </div>
            </div>

            <p className="ar-drape__why">{singleSelected.why}</p>

            <p className="ar-drape__tip">
              {isEn ? "Tap any tone below — or switch to Side by Side — to see how each shade interacts near your face." : "Toque em qualquer cor abaixo — ou ative o modo Comparar Lado a Lado — para ver como cada tom reage perto do seu rosto."}
            </p>

            <div className="ar-drape__actions">
              <button
                type="button"
                className="ar-drape__btn ar-drape__btn--primary"
                onClick={cycleNextUse}
              >
                <RefreshCw size={15} aria-hidden />
                {isEn ? "Try next tone" : "Testar próxima cor"}
              </button>
              <button
                type="button"
                className="ar-drape__btn ar-drape__btn--ghost"
                onClick={() => void copyHex(singleSelected.hex)}
              >
                {copiedHex === singleSelected.hex ? (
                  <>
                    <Check size={15} aria-hidden /> {isEn ? "Copied!" : "Copiado!"}
                  </>
                ) : (
                  <>
                    <Copy size={15} aria-hidden /> {isEn ? "Copy" : "Copiar"} {singleSelected.hex}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cores para usar */}
      <div className="ar-palette-group">
        <div className="ar-palette-group__head">
          <p className="ar-subhead">{isEn ? "Tones to wear" : "Cores para usar"}</p>
          <span className="ar-palette-group__hint">
            {effectiveMode === "compare"
              ? isEn
                ? "Click to update the Wear side in the mirror"
                : "Clique para atualizar o lado “Usar” no espelho"
              : isEn
                ? "Click a swatch to drape in the mirror"
                : "Clique em um cartão para provar no espelho"}
          </span>
        </div>

        <div
          className="ar-topic-filters ar-palette-filters"
          role="group"
          aria-label={isEn ? "Filter tones to wear" : "Filtrar cores para usar por característica"}
        >
          {PALETTE_FILTER_OPTIONS.map((opt) => {
            const count = filterCounts[opt.id];
            const isOn = activeFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className={`ar-topic-filter${isOn ? " ar-topic-filter--on" : ""}`}
                aria-pressed={isOn}
                onClick={() => setActiveFilter(opt.id)}
              >
                <span>{opt.label}</span>
                <span className="ar-palette-filter__count">({count})</span>
              </button>
            );
          })}
          <button
            type="button"
            className={`ar-topic-filter ar-topic-filter--fav${activeFilter === "favorites" ? " ar-topic-filter--on" : ""}`}
            aria-pressed={activeFilter === "favorites"}
            onClick={() => setActiveFilter("favorites")}
          >
            <Heart size={13} aria-hidden />
            <span>{isEn ? "Favorites" : "Favoritas"}</span>
            <span className="ar-palette-filter__count">({favoriteCount})</span>
          </button>
        </div>

        {filteredUseColors.length === 0 ? (
          <p className="ar-palette-empty">
            {activeFilter === "favorites"
              ? isEn
                ? "Tap the heart icon on any tone to build your shortlist for shopping. "
                : "Toque no coração em qualquer cor para montar sua lista curta de compras. "
              : isEn
                ? "No tones in this selection match this filter. "
                : "Nenhuma cor desta seleção se encaixa neste filtro. "}
            <button
              type="button"
              className="ar-palette-empty__reset"
              onClick={() => setActiveFilter("all")}
            >
              {isEn ? "Show all tones" : "Ver todas as cores"}
            </button>
          </p>
        ) : (
          <div className="ar-swatch-deck" role="group" aria-label={isEn ? "Tones to wear" : "Cores para usar"}>
            {filteredUseColors.map((c) => {
              const isSelected =
                effectiveMode === "compare"
                  ? activeUseIndex === c.originalIndex
                  : singleFocus === "use" && activeUseIndex === c.originalIndex;
              const isFav = favoriteSet.has(normalizeFavoriteId(c.hex));
              return (
                <motion.div
                  key={`${c.hex}-${c.originalIndex}`}
                  whileHover={{ y: -5 }}
                  transition={{ type: "spring", stiffness: 380, damping: 24 }}
                  className={`ar-swatch-tile${isSelected ? " ar-swatch-tile--on" : ""}`}
                  style={{ ["--swatch" as string]: c.hex }}
                >
                  <button
                    type="button"
                    onClick={() => selectUse(c.originalIndex)}
                    className="ar-swatch-tile__select"
                    aria-pressed={isSelected}
                  >
                    <div className="ar-swatch-tile__chip" aria-hidden>
                      <span className="ar-swatch-tile__rank">
                        {String(c.originalIndex + 1).padStart(2, "0")}
                      </span>
                      {isSelected ? (
                        <span className="ar-swatch-tile__active-tag">
                          {effectiveMode === "compare"
                            ? isEn
                              ? "Wear side"
                              : "Lado Usar"
                            : isEn
                              ? "In mirror"
                              : "No espelho"}
                        </span>
                      ) : null}
                    </div>
                    <div className="ar-swatch-tile__meta">
                      <p className="ar-swatch-tile__name">{c.name}</p>
                      {c.why ? (
                        <p className="ar-swatch-tile__why">{c.why}</p>
                      ) : null}
                    </div>
                  </button>
                  <div className="ar-swatch-tile__foot">
                    <button
                      type="button"
                      className="ar-swatch-tile__copy"
                      onClick={() => void copyHex(c.hex)}
                      aria-label={`${isEn ? "Copy code" : "Copiar código"} ${c.hex} (${c.name})`}
                    >
                      {copiedHex === c.hex ? (
                        <>
                          <Check size={12} aria-hidden /> {isEn ? "Copied!" : "Copiado!"}
                        </>
                      ) : (
                        <>
                          <Copy size={12} aria-hidden /> {c.hex}
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      className={`ar-fav-btn${isFav ? " ar-fav-btn--on" : ""}`}
                      aria-pressed={isFav}
                      aria-label={
                        isFav
                          ? isEn
                            ? `Remove ${c.name} from favorites`
                            : `Remover ${c.name} das favoritas`
                          : isEn
                            ? `Save ${c.name} to favorites`
                            : `Favoritar ${c.name}`
                      }
                      onClick={() => toggleFavoriteHex(c.hex)}
                    >
                      <Heart
                        size={13}
                        fill={isFav ? "currentColor" : "none"}
                        aria-hidden
                      />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      {/* Cores para evitar */}
      {dedupedAvoidColors.length > 0 && (
        <div className="ar-palette-avoid">
          <div className="ar-palette-group__head">
            <p className="ar-subhead">
              {isEn ? "Tones to keep away from your face" : "Cores para evitar"}
            </p>
            <span className="ar-palette-group__hint">
              {effectiveMode === "compare"
                ? isEn
                  ? "Tap to update the Avoid side in the mirror"
                  : "Toque para atualizar o lado “Evitar” na comparação"
                : isEn
                  ? "Tap to compare contrast in the mirror"
                  : "Toque para comparar o contraste no espelho"}
            </span>
          </div>
          <div className="ar-avoid-deck" role="group" aria-label={isEn ? "Tones to avoid" : "Cores para evitar"}>
            {dedupedAvoidColors.map((hex, i) => {
              const name = resolveColorName(hex);
              const isSelected =
                effectiveMode === "compare"
                  ? activeAvoidIndex === i
                  : singleFocus === "avoid" && activeAvoidIndex === i;
              return (
                <motion.div
                  key={`${hex}-${i}`}
                  whileHover={{ y: -3 }}
                  className={`ar-avoid-pill${isSelected ? " ar-avoid-pill--on" : ""}`}
                >
                  <button
                    type="button"
                    onClick={() => selectAvoid(i)}
                    className="ar-avoid-pill__select"
                    aria-pressed={isSelected}
                  >
                    <span
                      className="ar-avoid-pill__chip"
                      style={{ background: hex }}
                      aria-hidden
                    />
                    <span className="ar-avoid-pill__copy">
                      <span className="ar-avoid-pill__name">{name}</span>
                      <span className="ar-avoid-pill__hint">
                        {isSelected
                          ? effectiveMode === "compare"
                            ? isEn
                              ? "Avoid side"
                              : "Lado Evitar"
                            : isEn
                              ? "In mirror"
                              : "Testando no espelho"
                          : isEn
                            ? "Away from face"
                            : "Longe do rosto"}
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="ar-avoid-pill__copy-hex"
                    onClick={() => void copyHex(hex)}
                    aria-label={`${isEn ? "Copy code" : "Copiar código"} ${hex} (${name})`}
                  >
                    {copiedHex === hex ? (
                      <Check size={12} aria-hidden />
                    ) : (
                      <Copy size={12} aria-hidden />
                    )}
                    <span>{copiedHex === hex ? (isEn ? "Copied" : "Copiado") : hex}</span>
                  </button>
                </motion.div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
