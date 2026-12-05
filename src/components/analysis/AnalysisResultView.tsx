"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Ban,
  Bookmark,
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardList,
  Clock,
  Compass,
  Contrast,
  Droplets,
  Eye,
  Heart,
  Layers,
  MessageCircleHeart,
  MoonStar,
  Palette,
  Pipette,
  Quote,
  Scissors,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  SunMedium,
  Thermometer,
  Wand2,
  X,
} from "lucide-react";
import { FeedbackPanel } from "@/components/FeedbackPanel";
import { ConsultantReviewForm } from "@/components/ReviewActions";
import {
  ConsultantCareCard,
  type CareLiveSummary,
} from "@/components/analysis/ConsultantCareCard";
import { GarmentPreview } from "@/components/analysis/GarmentPreview";
import { MatchCheckerModal } from "@/components/analysis/MatchCheckerModal";
import { PaletteStudio } from "@/components/analysis/PaletteStudio";
import { PocketCardModal } from "@/components/analysis/PocketCardModal";
import { ResilientPhoto } from "@/components/ui/ResilientPhoto";
import {
  favoritesStorageKey,
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  normalizeFavoriteId,
  subscribeFavorites,
  toggleStoredFavorite,
} from "@/lib/analysis/favorites";
import { buildPocketCardData } from "@/lib/color/pocket-card";
import { useI18n } from "@/components/i18n/I18nProvider";
import { formatChatWindow } from "@/lib/desk/chat-window";
import type { ConsultantPlan } from "@/lib/ai/consultant-plan-schema";
import {
  GARMENT_KINDS,
  GARMENT_LABEL,
  type GarmentKind,
} from "../../../data/wardrobe/garments";

export type RecItem = {
  hex: string;
  label: string;
  why?: string;
  garment?: string;
  garmentLabel?: string;
  photoUrl?: string;
};

export type AnalysisResultViewProps = {
  analysisId: string;
  photoUrl: string;
  statusKey: "PENDING" | "READY" | "NEEDS_REVIEW" | "APPROVED";
  seasonId: string | null;
  seasonName: string | null;
  seasonDescription: string | null;
  undertoneLabel: string | null;
  undertoneHint: string | null;
  sisterNote: string | null;
  evaluation: {
    why: string;
    axes: Array<{
      id: string;
      label: string;
      value: string;
      hint?: string;
      uncertain?: boolean;
    }>;
    checks: Array<{ id: string; label: string; pass: boolean; note: string }>;
    reviewReasons: string[];
    needsReview?: boolean;
  } | null;
  confidencePercent: number | null;
  confidenceBand: "baixa" | "moderada" | "alta" | null;
  confidenceNote: string | null;
  lowConfidenceWarning: boolean;
  intention: string | null;
  goalLabels: string[];
  contextLabel: string | null;
  consultantNote: { author: string | null; date: string; text: string } | null;
  useColors: string[];
  rankedUse: Array<{ hex: string; why: string }>;
  avoidColors: string[];
  consultantPlan: Pick<
    ConsultantPlan,
    "assessment" | "priorities" | "changes" | "seasonAlignment" | "needsHumanReview"
  > | null;
  looks: {
    clothing: RecItem[];
    lipstick: RecItem[];
    eyeshadow: RecItem[];
    base: RecItem[];
  };
  coachingBlocks: Array<{ title: string; tips: string[] }>;
  skinCorrection: {
    intro: string;
    items: Array<{ hex: string; label: string; role: string; why: string }>;
  } | null;
  ethicalNote: string | null;
  navItems: Array<{ href: string; label: string }>;
  isOwner: boolean;
  isStaff: boolean;
  qualityWarnings: string[];
  qualityFailedTips: string[];
  canRequestReview: boolean;
  paymentsEnabled: boolean;
  reviewPriceLabel: string;
  initialCare?: CareLiveSummary | null;
  feedback: {
    seasonName: string;
    clothing: RecItem[];
    lipstick: RecItem[];
    eyeshadow: RecItem[];
    base: RecItem[];
    corrections: Array<{ hex: string; label: string; target: string }>;
    aiChanges: Array<{ id: string; label: string; target: string; hex?: string }>;
    initialVotes: Array<{ target: string; kind: "HELPED" | "DID_NOT_HELP" }>;
  } | null;
  staffTech: {
    context: string;
    contrastScore: number | null;
    contrastSource: string | null;
    detectorProvider: string | null;
    qualityBand: string | null;
  } | null;
  staffReview: {
    seasons: Array<{ id: string; namePt: string }>;
    currentSeasonId: string | null;
  } | null;
};

const ROLE_LABEL: Record<string, string> = {
  corretor: "Corretivo",
  base: "Base",
  iluminador: "Iluminador",
  evitar_local: "Evitar no teste de cores",
  foco_olhar: "Foco no olhar",
};

const qualityBandLabel: Record<string, string> = {
  boa: "boa",
  aceitavel: "aceitável",
  ruim: "ruim",
};

const PRIORITY_ACTION_LABEL: Record<"suavizar" | "exaltar" | "manter", string> = {
  suavizar: "Suavizar",
  exaltar: "Exaltar",
  manter: "Manter",
};

const CHANGE_AREA_LABEL: Record<string, string> = {
  olhar: "Olhar",
  olheiras: "Olheiras",
  sobrancelha: "Sobrancelha",
  labios: "Lábios",
  pele: "Pele",
  cabelo: "Cabelo",
  roupa: "Roupa",
  batom: "Batom",
  sombra: "Sombra",
  base: "Base",
  acessorio: "Acessório",
  outro: "Geral",
};

function resolveGarmentKind(kind: string | undefined): GarmentKind {
  return kind && (GARMENT_KINDS as readonly string[]).includes(kind)
    ? (kind as GarmentKind)
    : "blusa";
}

const TAB_META: Record<
  string,
  { subtitlePt: string; subtitleEn: string; icon: (active: boolean) => ReactNode }
> = {
  leitura: {
    subtitlePt: "Sua estação",
    subtitleEn: "Your season",
    icon: () => <Sparkles size={16} aria-hidden />,
  },
  paleta: {
    subtitlePt: "Espelho & cores",
    subtitleEn: "Mirror & tones",
    icon: () => <Palette size={16} aria-hidden />,
  },
  plano: {
    subtitlePt: "Sob medida",
    subtitleEn: "Tailored plan",
    icon: () => <ClipboardList size={16} aria-hidden />,
  },
  looks: {
    subtitlePt: "Roupas & make",
    subtitleEn: "Clothes & make",
    icon: () => <Shirt size={16} aria-hidden />,
  },
  orientacoes: {
    subtitlePt: "Guia prático",
    subtitleEn: "Practical guide",
    icon: () => <Compass size={16} aria-hidden />,
  },
  cuidados: {
    subtitlePt: "Sua pele",
    subtitleEn: "Your skin",
    icon: () => <Droplets size={16} aria-hidden />,
  },
  feedback: {
    subtitlePt: "Calibrar",
    subtitleEn: "Calibrate",
    icon: () => <Heart size={16} aria-hidden />,
  },
  consultora: {
    subtitlePt: "Atendimento",
    subtitleEn: "1-on-1 chat",
    icon: () => <MessageCircleHeart size={16} aria-hidden />,
  },
};

function guidanceTone(title: string): "default" | "soft" | "avoid" {
  if (/^evitar$/i.test(title) || /fora da paleta/i.test(title)) return "avoid";
  if (/^suavizar/i.test(title)) return "soft";
  return "default";
}

function guidanceIcon(title: string): ReactNode {
  if (/roupa|estilo/i.test(title)) return <Shirt size={16} aria-hidden />;
  if (/maquiagem/i.test(title)) return <Sparkles size={16} aria-hidden />;
  if (/cabelo|fio/i.test(title)) return <Scissors size={16} aria-hidden />;
  if (/suavizar/i.test(title)) return <Eye size={16} aria-hidden />;
  if (/evitar/i.test(title)) return <Ban size={16} aria-hidden />;
  return <Wand2 size={16} aria-hidden />;
}

function axisIcon(axisId: string): ReactNode {
  const key = axisId.toLowerCase();
  if (key.includes("temp")) return <Thermometer size={15} aria-hidden />;
  if (key.includes("val")) return <SunMedium size={15} aria-hidden />;
  if (key.includes("chrom") || key.includes("crom")) {
    return <Sparkles size={15} aria-hidden />;
  }
  if (key.includes("contr")) return <Contrast size={15} aria-hidden />;
  return <Palette size={15} aria-hidden />;
}

function axisMeterPercent(axisId: string, rawValue: string): number {
  const v = rawValue.toLowerCase();
  if (/alto|high|profund|deep|brilh|bright|quente|warm/.test(v)) return 84;
  if (/m[eé]di|medium|neutr/.test(v)) return 56;
  if (/baixo|low|claro|light|suave|soft|frio|cool/.test(v)) return 34;
  return axisId.includes("temp") ? 64 : 58;
}

function undertoneIcon(label: string): ReactNode {
  if (/quente|dourad|warm/i.test(label)) return <SunMedium size={15} aria-hidden />;
  if (/frio|rosad|cool/i.test(label)) return <Snowflake size={15} aria-hidden />;
  return <Droplets size={15} aria-hidden />;
}

function contextIcon(label: string): ReactNode {
  if (/trabalh|work|office/i.test(label)) return <Briefcase size={15} aria-hidden />;
  if (/noite|festa|evening|night/i.test(label)) return <MoonStar size={15} aria-hidden />;
  return <Sun size={15} aria-hidden />;
}

function goalChipIcon(label: string): ReactNode {
  if (/roupa|look|cloth/i.test(label)) return <Shirt size={13} aria-hidden />;
  if (/cabelo|hair/i.test(label)) return <Scissors size={13} aria-hidden />;
  if (/olheir|olhar|eye/i.test(label)) return <Eye size={13} aria-hidden />;
  if (/make|maquiag|batom|makeup/i.test(label)) return <Sparkles size={13} aria-hidden />;
  if (/mancha|base|vermelh|pele|skin|tone/i.test(label)) {
    return <Droplets size={13} aria-hidden />;
  }
  return <Palette size={13} aria-hidden />;
}

export function AnalysisResultView(props: AnalysisResultViewProps) {
  const { locale, isEn } = useI18n();
  const tabs = props.navItems.map((item) => ({
    id: item.href.replace("#", ""),
    label: item.label,
  }));
  const firstTab = tabs[0]?.id ?? "leitura";
  const [activeTab, setActiveTab] = useState(firstTab);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [looksFilter, setLooksFilter] = useState<
    "all" | "clothing" | "makeup" | "favorites"
  >("all");
  const [pocketOpen, setPocketOpen] = useState(false);
  const [matcherOpen, setMatcherOpen] = useState(false);
  const [careSummary, setCareSummary] = useState<CareLiveSummary | null>(
    props.initialCare ?? null,
  );
  const pocketTriggerRef = useRef<HTMLButtonElement | null>(null);
  const matcherTriggerRef = useRef<HTMLButtonElement | null>(null);
  const tabButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const looksFavKey = favoritesStorageKey(props.analysisId, "looks");
  const favoriteLookIds = useSyncExternalStore(
    subscribeFavorites,
    () => getFavoritesSnapshot(looksFavKey),
    getFavoritesServerSnapshot,
  );
  const favoriteLookSet = useMemo(() => new Set(favoriteLookIds), [favoriteLookIds]);

  function toggleLookFavorite(lookId: string) {
    toggleStoredFavorite(looksFavKey, lookId);
  }

  useEffect(() => {
    const activeButton = tabButtonRefs.current[activeTab];
    if (activeButton && typeof activeButton.scrollIntoView === "function") {
      activeButton.scrollIntoView({
        behavior: "smooth",
        inline: "center",
        block: "nearest",
      });
    }
  }, [activeTab]);

  const careWindow = useMemo(
    () =>
      formatChatWindow(careSummary?.access, {
        now: careSummary?.serverNow ? new Date(careSummary.serverNow) : undefined,
        locale,
      }),
    [careSummary, locale],
  );
  const showConsultoraUnreadBadge =
    props.isOwner &&
    activeTab !== "consultora" &&
    Boolean(careSummary?.hasUnreadFromConsultant);
  const showLeituraCareStrip =
    props.isOwner &&
    (Boolean(careSummary?.hasUnreadFromConsultant) ||
      (careWindow.showCounter && careWindow.urgent && !careWindow.expired));

  useEffect(() => {
    const validIds = new Set(
      props.navItems.map((item) => item.href.replace("#", "")),
    );
    const applyHash = () => {
      const params = new URLSearchParams(window.location.search);
      const toolParam = params.get("tool");
      if (toolParam === "pocket" || toolParam === "matcher") {
        if (validIds.has("paleta")) setActiveTab("paleta");
        if (toolParam === "pocket") {
          setPocketOpen(true);
        } else {
          setMatcherOpen(true);
        }
        params.delete("tool");
        const nextSearch = params.toString();
        const nextHash = window.location.hash || (validIds.has("paleta") ? "#paleta" : "");
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${nextSearch ? `?${nextSearch}` : ""}${nextHash}`,
        );
        return;
      }
      const hash = window.location.hash.replace(/^#/, "");
      if (hash && validIds.has(hash)) {
        setActiveTab(hash);
        return;
      }
      if (params.has("payment_status") && validIds.has("consultora")) {
        setActiveTab("consultora");
      }
    };
    const raf = window.requestAnimationFrame(applyHash);
    window.addEventListener("hashchange", applyHash);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", applyHash);
    };
  }, [props.navItems]);

  function openTab(id: string) {
    const prevIdx = tabs.findIndex((t) => t.id === activeTab);
    const nextIdx = tabs.findIndex((t) => t.id === id);
    if (prevIdx !== -1 && nextIdx !== -1 && nextIdx !== prevIdx) {
      setDirection(nextIdx > prevIdx ? 1 : -1);
    }
    setActiveTab(id);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `#${id}`);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  const currentIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab),
  );
  const prevTab = currentIndex > 0 ? tabs[currentIndex - 1] : null;
  const nextTab =
    currentIndex < tabs.length - 1 ? tabs[currentIndex + 1] : null;
  const progressPercent =
    tabs.length > 0 ? ((currentIndex + 1) / tabs.length) * 100 : 100;

  const paletteUse = useMemo(
    () =>
      props.rankedUse.length > 0
        ? props.rankedUse
        : props.useColors.map((hex) => ({ hex, why: "" })),
    [props.rankedUse, props.useColors],
  );

  const contrastAxisValue =
    props.evaluation?.axes.find((a) => a.id === "contrast")?.value ?? null;

  const pocketCardData = useMemo(() => {
    if (!props.seasonName || paletteUse.length === 0) return null;
    return buildPocketCardData({
      seasonId: props.seasonId,
      seasonName: props.seasonName,
      undertoneLabel: props.undertoneLabel,
      contrastLabel: contrastAxisValue,
      rankedUse: props.rankedUse,
      useColors: props.useColors,
      clothing: props.looks.clothing,
      lipstick: props.looks.lipstick,
      eyeshadow: props.looks.eyeshadow,
    });
  }, [
    props.seasonId,
    props.seasonName,
    props.undertoneLabel,
    contrastAxisValue,
    props.rankedUse,
    props.useColors,
    props.looks.clothing,
    props.looks.lipstick,
    props.looks.eyeshadow,
    paletteUse.length,
  ]);

  const matcherUseColors = useMemo(() => {
    const labelByHex = new Map<string, string>();
    for (const item of props.looks.clothing) {
      const k = item.hex.trim().toUpperCase();
      if (item.label && !labelByHex.has(k)) labelByHex.set(k, item.label);
    }
    return paletteUse.map((c) => ({
      hex: c.hex,
      label: labelByHex.get(c.hex.trim().toUpperCase()),
    }));
  }, [paletteUse, props.looks.clothing]);

  const previewSwatches = paletteUse.slice(0, 3).map((c) => c.hex);
  const hasLooks =
    props.looks.clothing.length > 0 ||
    props.looks.lipstick.length > 0 ||
    props.looks.eyeshadow.length > 0 ||
    props.looks.base.length > 0;
  const makeupLookGroups = [
    { key: "lipstick", title: "Batons", items: props.looks.lipstick },
    { key: "eyeshadow", title: "Sombras", items: props.looks.eyeshadow },
    { key: "base", title: "Base e pele", items: props.looks.base },
  ].filter((group) => group.items.length > 0);

  const visibleCoachingBlocks =
    topicFilter === "all"
      ? props.coachingBlocks
      : props.coachingBlocks.filter((b) => b.title === topicFilter);

  const showClientPhotoTips =
    !props.isStaff && props.qualityFailedTips.length > 0;
  const showStaffQuality =
    props.isStaff &&
    (props.qualityWarnings.length > 0 ||
      props.qualityFailedTips.length > 0 ||
      (props.evaluation?.reviewReasons.length ?? 0) > 0);

  return (
    <div className="ar-stage">
      <div className="ar-stage__wash" aria-hidden />

      {tabs.length > 0 && (
        <nav className="ar-dock-bar" aria-label="Capítulos da sua análise">
          <div className="ar-dock-wrap">
            <div className="ar-dock" role="tablist">
              {tabs.map((tab, idx) => {
                const isActive = activeTab === tab.id;
                const meta = TAB_META[tab.id];
                return (
                  <motion.button
                    key={tab.id}
                    ref={(node) => {
                      tabButtonRefs.current[tab.id] = node;
                    }}
                    id={`tab-${tab.id}`}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    aria-controls={`panel-${tab.id}`}
                    whileTap={{ scale: 0.97 }}
                    className={`ar-dock__tab${isActive ? " ar-dock__tab--active" : ""}`}
                    onClick={() => openTab(tab.id)}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="ar-dock-pill"
                        className="ar-dock__pill"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        aria-hidden
                      />
                    )}
                    <span className="ar-dock__content">
                      <span className="ar-dock__icon">
                        {meta ? meta.icon(isActive) : <Sparkles size={16} />}
                      </span>
                      <span className="ar-dock__labels">
                        <span className="ar-dock__title">
                          {tab.label}
                          {tab.id === "consultora" &&
                          showConsultoraUnreadBadge ? (
                            <span className="ar-dock__unread-pill">
                              {isEn ? "New message" : "Nova mensagem"}
                            </span>
                          ) : null}
                          {tab.id === "paleta" && previewSwatches.length > 0 ? (
                            <span className="ar-dock__dots" aria-hidden>
                              {previewSwatches.map((hex) => (
                                <span
                                  key={hex}
                                  className="ar-dock__dot"
                                  style={{ background: hex }}
                                />
                              ))}
                            </span>
                          ) : null}
                        </span>
                        <span className="ar-dock__sub">
                          {meta
                            ? isEn
                              ? meta.subtitleEn
                              : meta.subtitlePt
                            : `${isEn ? "Step" : "Passo"} 0${idx + 1}`}
                        </span>
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            </div>

            <div className="ar-dock-progress" aria-hidden>
              <motion.div
                className="ar-dock-progress__bar"
                animate={{ width: `${progressPercent}%` }}
                transition={{ type: "spring", stiffness: 280, damping: 28 }}
              />
            </div>
          </div>
        </nav>
      )}

      <div className="ar-shell">
        <div className="ar-shell__rail ar-shell__rail--left" aria-hidden />
        <div className="ar-shell__inner">
          <div className="ar-window-meta">
            <span className="ar-window-meta__step">
              {String(currentIndex + 1).padStart(2, "0")} /{" "}
              {String(tabs.length || 1).padStart(2, "0")}
            </span>
            <span className="ar-window-meta__name">
              {tabs[currentIndex]?.label || "Leitura"}
              {props.seasonName ? ` · ${props.seasonName}` : ""}
            </span>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {activeTab === "leitura" && (
              <motion.div
                key="leitura"
                id="panel-leitura"
                role="tabpanel"
                aria-labelledby="tab-leitura"
                className="ar-window"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <section className="ar-hero">
                  <div className="ar-hero__layout">
                    <motion.aside
                      className="ar-hero__media"
                      initial={{ opacity: 0, y: 12, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                    >
                      <div className="ar-hero__photo-wrap">
                        <ResilientPhoto
                          src={props.photoUrl}
                          alt="Foto enviada para a leitura"
                          className="ar-hero__photo"
                          variant="portrait"
                        />
                      </div>
                      {(props.undertoneLabel ||
                        (props.isStaff && props.confidencePercent != null)) && (
                        <div className="ar-hero__media-meta">
                          {props.undertoneLabel ? (
                            <p className="ar-hero__media-meta-row">
                              <span className="ar-hero__media-label">
                                <span className="ar-inline-icon">
                                  {undertoneIcon(props.undertoneLabel)}
                                </span>
                                {isEn ? "Undertone" : "Subtom"}
                              </span>
                              <strong>{props.undertoneLabel}</strong>
                            </p>
                          ) : null}
                          {props.isStaff && props.confidencePercent != null ? (
                            <p className="ar-hero__media-meta-row">
                              <span>Certeza</span>
                              <strong>
                                {props.confidencePercent}%
                                {props.confidenceBand
                                  ? ` · ${props.confidenceBand}`
                                  : ""}
                              </strong>
                            </p>
                          ) : null}
                        </div>
                      )}

                      {paletteUse.length > 0 ? (
                        <motion.button
                          type="button"
                          className="ar-hero__palette-strip"
                          onClick={() => openTab("paleta")}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.985 }}
                        >
                          <span className="ar-hero__palette-strip-head">
                            <Palette size={13} aria-hidden />
                            <span>
                              {isEn ? "Your key tones" : "Tons da sua cartela"}
                            </span>
                          </span>
                          <span className="ar-hero__palette-dots" aria-hidden>
                            {paletteUse.slice(0, 6).map((swatch, idx) => (
                              <motion.i
                                key={swatch.hex}
                                style={{ backgroundColor: swatch.hex }}
                                initial={{ scale: 0.5, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{
                                  delay: 0.14 + idx * 0.045,
                                  type: "spring",
                                  stiffness: 360,
                                  damping: 22,
                                }}
                              />
                            ))}
                          </span>
                        </motion.button>
                      ) : null}
                    </motion.aside>

                    <div className="ar-hero__copy">
                      <motion.div
                        className="ar-hero__intro"
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.34, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
                      >
                        <p className="ar-hero__eyebrow ar-eyebrow-icon">
                          <Sparkles size={13} aria-hidden />
                          <span>
                            {isEn ? "Your color season" : "Sua estação de cor"}
                          </span>
                        </p>
                        <h1 className="ar-hero__season">
                          {props.seasonName || (isEn ? "In progress" : "Em processamento")}
                        </h1>
                      </motion.div>

                      {props.statusKey === "NEEDS_REVIEW" && (
                        <motion.div
                          className="ar-hero__provisional ar-hero__provisional--iconic"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, delay: 0.08 }}
                        >
                          <span className="ar-hero__provisional-icon" aria-hidden>
                            <Sun size={17} />
                          </span>
                          <p>
                            {isEn
                              ? "Reading in progress — we may ask for a photo in clearer light or confirmation from your specialist to finalize your palette."
                              : "Leitura em andamento — pedimos uma foto com melhor luz ou a validação da nossa consultora para finalizar sua cartela."}
                          </p>
                        </motion.div>
                      )}

                      {showLeituraCareStrip ? (
                        <div className="p2-care-strip" role="status">
                          <span className="p2-care-strip__text">
                            {careSummary?.hasUnreadFromConsultant
                              ? isEn
                                ? "New message from your specialist"
                                : "Nova mensagem da consultora"
                              : `${careWindow.remainingLabel} · ${careWindow.deadlineLabel || (isEn ? "There’s still time to chat with your consultant." : "Ainda dá tempo de conversar com sua consultora.")}`}
                          </span>
                          <button
                            type="button"
                            className="p2-care-strip__cta"
                            onClick={() => openTab("consultora")}
                          >
                            {isEn ? "Open chat" : "Ver atendimento"}
                          </button>
                        </div>
                      ) : null}

                      {props.isStaff ? (
                        props.confidenceNote ? (
                          <p className="ar-hero__meta-note">
                            {props.confidenceNote}
                          </p>
                        ) : null
                      ) : (
                        <div
                          className={`ar-hero__status-pill ar-hero__status-pill--${props.statusKey.toLowerCase()}`}
                        >
                          {props.statusKey === "APPROVED" ? (
                            <BadgeCheck size={15} aria-hidden />
                          ) : props.statusKey === "READY" ? (
                            <CheckCircle2 size={15} aria-hidden />
                          ) : (
                            <Clock size={15} aria-hidden />
                          )}
                          <span>
                            {props.statusKey === "APPROVED"
                              ? isEn
                                ? "Confirmed by your specialist"
                                : "Validada pela sua consultora"
                              : props.statusKey === "READY"
                                ? isEn
                                  ? "Palette prepared by the Glowing team"
                                  : "Cartela preparada pela equipe Glowing"
                                : isEn
                                  ? "Under review by the Glowing team"
                                  : "Em análise pela equipe Glowing"}
                          </span>
                        </div>
                      )}

                      {props.seasonDescription && (
                        <p className="ar-hero__desc">
                          {props.seasonDescription}
                        </p>
                      )}
                      {props.undertoneHint && (
                        <p className="ar-hero__desc">{props.undertoneHint}</p>
                      )}
                      {props.sisterNote && (
                        <p className="ar-hero__desc">{props.sisterNote}</p>
                      )}

                      {(paletteUse.length > 0 || props.isOwner) && (
                        <motion.div
                          className="ar-quick-tools"
                          aria-label={
                            isEn ? "Use your palette now" : "Usar minha cartela agora"
                          }
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.32, delay: 0.1 }}
                        >
                          <p className="ar-quick-tools__label ar-eyebrow-icon">
                            <Wand2 size={13} aria-hidden />
                            <span>
                              {isEn ? "Use your palette right away" : "Usar sua cartela agora"}
                            </span>
                          </p>
                          <div className="ar-quick-tools__grid">
                            {paletteUse.length > 0 ? (
                              <motion.button
                                type="button"
                                className="ar-quick-tools__btn ar-quick-tools__btn--accent"
                                onClick={() => openTab("paleta")}
                                whileHover={{ y: -2 }}
                                whileTap={{ scale: 0.98 }}
                              >
                                <Palette size={15} aria-hidden />
                                <span>
                                  {isEn ? "Color mirror" : "Provar no espelho"}
                                </span>
                              </motion.button>
                            ) : null}
                            {pocketCardData ? (
                              <motion.button
                                type="button"
                                className="ar-quick-tools__btn"
                                onClick={() => setPocketOpen(true)}
                                whileHover={{ y: -2 }}
                                whileTap={{ scale: 0.98 }}
                              >
                                <Bookmark size={15} aria-hidden />
                                <span>
                                  {isEn ? "Pocket card 9:16" : "Cartela de bolso"}
                                </span>
                              </motion.button>
                            ) : null}
                            {paletteUse.length > 0 ? (
                              <motion.button
                                type="button"
                                className="ar-quick-tools__btn"
                                onClick={() => setMatcherOpen(true)}
                                whileHover={{ y: -2 }}
                                whileTap={{ scale: 0.98 }}
                              >
                                <Pipette size={15} aria-hidden />
                                <span>
                                  {isEn ? "Check a shade" : "Combina comigo?"}
                                </span>
                              </motion.button>
                            ) : null}
                            {props.isOwner ? (
                              <motion.button
                                type="button"
                                className="ar-quick-tools__btn"
                                onClick={() => openTab("consultora")}
                                whileHover={{ y: -2 }}
                                whileTap={{ scale: 0.98 }}
                              >
                                <MessageCircleHeart size={15} aria-hidden />
                                <span>
                                  {isEn ? "Specialist chat" : "Falar com consultora"}
                                </span>
                              </motion.button>
                            ) : null}
                          </div>
                        </motion.div>
                      )}

                      {props.evaluation && (
                        <motion.div
                          id="leitura"
                          className="ar-why"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.36, delay: 0.14 }}
                        >
                          <p className="ar-why__label ar-eyebrow-icon">
                            <Compass size={14} aria-hidden />
                            <span>
                              {isEn ? "Why this palette" : "Por que esta cartela"}
                            </span>
                          </p>
                          <p className="ar-why__text">{props.evaluation.why}</p>
                          <ul className="ar-why__axes">
                            {props.evaluation.axes.map((axis, idx) => {
                              const pct = axisMeterPercent(axis.id, axis.value);
                              return (
                                <motion.li
                                  key={axis.id}
                                  className={`ar-why__axis${axis.uncertain ? " ar-why__axis--uncertain" : ""}`}
                                  initial={{ opacity: 0, y: 10 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  transition={{
                                    duration: 0.28,
                                    delay: 0.16 + idx * 0.055,
                                    ease: [0.22, 1, 0.36, 1],
                                  }}
                                  whileHover={{ y: -2 }}
                                >
                                  <div className="ar-why__axis-head">
                                    <span className="ar-why__axis-icon" aria-hidden>
                                      {axisIcon(axis.id)}
                                    </span>
                                    <span className="ar-why__axis-label">
                                      {axis.label}
                                    </span>
                                  </div>
                                  <span className="ar-why__axis-value">
                                    {axis.value}
                                  </span>
                                  <span className="ar-why__axis-meter" aria-hidden>
                                    <motion.i
                                      initial={{ scaleX: 0 }}
                                      animate={{ scaleX: pct / 100 }}
                                      transition={{
                                        duration: 0.55,
                                        delay: 0.22 + idx * 0.06,
                                        ease: [0.22, 1, 0.36, 1],
                                      }}
                                    />
                                  </span>
                                  {axis.hint ? (
                                    <span className="ar-why__axis-hint">
                                      {axis.hint}
                                    </span>
                                  ) : null}
                                </motion.li>
                              );
                            })}
                          </ul>
                          {props.isStaff &&
                            props.evaluation.checks &&
                            props.evaluation.checks.length > 0 && (
                              <ul className="ar-why__checks">
                                {props.evaluation.checks.map((check) => (
                                  <li
                                    key={check.id}
                                    className={
                                      check.pass
                                        ? "ar-why__check"
                                        : "ar-why__check ar-why__check--fail"
                                    }
                                  >
                                    <span className="ar-why__check-label">
                                      {check.label}
                                    </span>
                                    <span className="ar-why__check-note">
                                      {check.note}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            )}
                        </motion.div>
                      )}

                      {!props.isStaff && props.lowConfidenceWarning && (
                        <p className="ar-hero__desc ar-hero__desc--warn">
                          Leitura sob luz delicada — uma consultora pode
                          confirmar sua estação.
                        </p>
                      )}

                      {(props.intention || props.contextLabel) && (
                        <dl className="ar-hero__facts">
                          {props.intention && (
                            <motion.div
                              className="ar-hero__fact"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.3, delay: 0.2 }}
                              whileHover={{ y: -2 }}
                            >
                              <dt className="ar-hero__fact-head">
                                <span className="ar-hero__fact-icon" aria-hidden>
                                  <Quote size={14} />
                                </span>
                                <span>{isEn ? "Intention" : "Intenção"}</span>
                              </dt>
                              <dd>&ldquo;{props.intention}&rdquo;</dd>
                            </motion.div>
                          )}
                          {props.contextLabel && (
                            <motion.div
                              className="ar-hero__fact"
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              transition={{ duration: 0.3, delay: 0.25 }}
                              whileHover={{ y: -2 }}
                            >
                              <dt className="ar-hero__fact-head">
                                <span className="ar-hero__fact-icon" aria-hidden>
                                  {contextIcon(props.contextLabel)}
                                </span>
                                <span>{isEn ? "Context" : "Contexto"}</span>
                              </dt>
                              <dd>{props.contextLabel}</dd>
                            </motion.div>
                          )}
                        </dl>
                      )}

                      {props.goalLabels.length > 0 && (
                        <motion.div
                          className="ar-hero__areas"
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3, delay: 0.28 }}
                        >
                          <p className="ar-hero__areas-label ar-eyebrow-icon">
                            <Layers size={13} aria-hidden />
                            <span>
                              {isEn ? "Analyzed areas" : "Áreas analisadas"}
                            </span>
                          </p>
                          <div className="ar-hero__areas-list">
                            {props.goalLabels.map((g, idx) => (
                              <motion.span
                                key={g}
                                className="ar-hero__area-chip"
                                initial={{ opacity: 0, scale: 0.92 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{
                                  delay: 0.3 + idx * 0.045,
                                  type: "spring",
                                  stiffness: 380,
                                  damping: 26,
                                }}
                                whileHover={{ y: -1 }}
                              >
                                <span className="ar-hero__area-chip-icon" aria-hidden>
                                  {goalChipIcon(g)}
                                </span>
                                <span>{g}</span>
                              </motion.span>
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </div>
                  </div>
                </section>

                {(showClientPhotoTips ||
                  showStaffQuality ||
                  props.consultantNote) && (
                  <div className="ar-body">
                    {showClientPhotoTips && (
                      <div className="ar-quality">
                        <div className="ar-quality__tips">
                          <p className="ar-quality__tips-title">
                            Para a próxima foto
                          </p>
                          <ul>
                            {props.qualityFailedTips.map((t) => (
                              <li key={t}>{t}</li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    )}

                    {showStaffQuality && (
                      <div className="ar-quality">
                        {props.evaluation &&
                          props.evaluation.reviewReasons.length > 0 && (
                            <ul className="ar-quality__warnings">
                              {props.evaluation.reviewReasons.map((w) => (
                                <li key={w}>{w}</li>
                              ))}
                            </ul>
                          )}
                        {props.qualityWarnings.length > 0 && (
                          <ul className="ar-quality__warnings">
                            {props.qualityWarnings.map((w) => (
                              <li key={w}>{w}</li>
                            ))}
                          </ul>
                        )}
                        {props.qualityFailedTips.length > 0 && (
                          <div className="ar-quality__tips">
                            <p className="ar-quality__tips-title">
                              Para a próxima foto
                            </p>
                            <ul>
                              {props.qualityFailedTips.map((t) => (
                                <li key={t}>{t}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    )}

                    {props.consultantNote && (
                      <div className="ar-note">
                        <div className="ar-note__head">
                          <p className="ar-note__author">
                            Nota da consultora
                            {props.consultantNote.author
                              ? ` · ${props.consultantNote.author}`
                              : ""}
                          </p>
                          <p className="ar-note__date">
                            {props.consultantNote.date}
                          </p>
                        </div>
                        <p className="ar-note__text">
                          &ldquo;{props.consultantNote.text}&rdquo;
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === "paleta" && paletteUse.length > 0 && (
              <motion.div
                key="paleta"
                id="panel-paleta"
                role="tabpanel"
                aria-labelledby="tab-paleta"
                className="ar-window ar-body"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <section id="paleta" className="ar-section">
                  <div className="ar-section__head">
                    <h2 className="ar-section__title">{isEn ? "Color palette" : "Paleta de cores"}</h2>
                    <span className="ar-section__label">
                      {isEn ? "Interactive studio" : "Estúdio interativo"}
                    </span>
                  </div>

                  <div className="p2-palette-cards">
                    <article className="p2-tool-card">
                      <div className="p2-tool-card__body">
                        <span className="p2-tool-card__icon" aria-hidden>
                          <Bookmark size={18} />
                        </span>
                        <h3 className="p2-tool-card__title font-display">
                          {isEn ? "Pocket palette" : "Cartela de bolso"}
                        </h3>
                        <p className="p2-tool-card__desc">
                          {pocketCardData
                            ? isEn
                              ? "Take your favorite tones with you when shopping or getting dressed."
                              : "Leve suas cores favoritas para as compras e para o dia a dia."
                            : isEn
                              ? "Your pocket palette appears here once your colors are ready."
                              : "Sua cartela de bolso aparece aqui quando suas cores estiverem disponíveis."}
                        </p>
                      </div>
                      {pocketCardData ? (
                        <button
                          ref={pocketTriggerRef}
                          type="button"
                          className="p2-btn p2-btn--primary"
                          onClick={() => setPocketOpen(true)}
                        >
                          {isEn ? "Open pocket palette" : "Abrir cartela de bolso"}
                        </button>
                      ) : null}
                    </article>

                    <article className="p2-tool-card">
                      <div className="p2-tool-card__body">
                        <span className="p2-tool-card__icon" aria-hidden>
                          <Pipette size={18} />
                        </span>
                        <h3 className="p2-tool-card__title font-display">
                          {isEn ? "Does it match?" : "Combina comigo?"}
                        </h3>
                        <p className="p2-tool-card__desc">
                          {isEn ? "Compare the tone of a garment or lipstick against your palette." : "Compare a cor de uma roupa ou de um batom com a sua cartela."}
                        </p>
                      </div>
                      <button
                        ref={matcherTriggerRef}
                        type="button"
                        className="p2-btn p2-btn--secondary"
                        onClick={() => setMatcherOpen(true)}
                      >
                        {isEn ? "Test a tone" : "Testar uma cor"}
                      </button>
                    </article>
                  </div>

                  <PaletteStudio
                    analysisId={props.analysisId}
                    photoUrl={props.photoUrl}
                    seasonName={props.seasonName}
                    useColors={paletteUse}
                    avoidColors={props.avoidColors}
                  />
                </section>
              </motion.div>
            )}

            {activeTab === "plano" && props.consultantPlan && (
              <motion.div
                key="plano"
                id="panel-plano"
                role="tabpanel"
                aria-labelledby="tab-plano"
                className="ar-window ar-body"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <section id="plano" className="ar-section">
                  <div className="ar-section__head">
                    <h2 className="ar-section__title">{isEn ? "Personal plan" : "Plano personalizado"}</h2>
                    <span className="ar-section__label">
                      {isEn ? "Aligned with your intention" : "Alinhado à sua intenção"}
                    </span>
                  </div>

                  <div className="ar-plan-hero">
                    <p className="ar-plan-hero__eyebrow">Avaliação editorial</p>
                    <p className="ar-plan-hero__assessment">
                      {props.consultantPlan.assessment}
                    </p>
                    <div className="ar-plan-hero__alignment">
                      <span className="ar-plan-hero__alignment-label">
                        Alinhamento da estação
                      </span>
                      <p className="ar-plan-hero__alignment-text">
                        {props.consultantPlan.seasonAlignment}
                      </p>
                    </div>
                  </div>

                  <div className="ar-plan-block">
                    <h3 className="ar-subhead">Prioridades</h3>
                    <div className="ar-plan-priorities">
                      {props.consultantPlan.priorities.map((priority, idx) => (
                        <article
                          key={`${priority.trait}-${idx}`}
                          className="ar-plan-priority"
                        >
                          <header className="ar-plan-priority__head">
                            <h4 className="ar-plan-priority__trait">
                              {priority.trait}
                            </h4>
                            <span
                              className={`ar-plan-action ar-plan-action--${priority.action}`}
                            >
                              {PRIORITY_ACTION_LABEL[priority.action]}
                            </span>
                          </header>
                          <p className="ar-plan-priority__why">
                            {priority.why}
                          </p>
                          <p className="ar-plan-priority__conf">
                            Relevância estimada:{" "}
                            <strong>
                              {Math.round(priority.confidence * 100)}%
                            </strong>
                          </p>
                        </article>
                      ))}
                    </div>
                  </div>

                  <div className="ar-plan-block">
                    <h3 className="ar-subhead">Mudanças práticas</h3>
                    <div className="ar-plan-changes">
                      {props.consultantPlan.changes.map((change) => (
                        <article key={change.id} className="ar-plan-change">
                          <header className="ar-plan-change__head">
                            <span className="ar-plan-change__area">
                              {CHANGE_AREA_LABEL[change.area] || change.area}
                            </span>
                            {change.colors.length > 0 && (
                              <div
                                className="ar-plan-change__colors"
                                aria-label="Cores sugeridas"
                              >
                                {change.colors.map((hex) => (
                                  <span
                                    key={`${change.id}-${hex}`}
                                    className="ar-plan-color-pill"
                                  >
                                    <span
                                      className="ar-plan-color-pill__dot"
                                      style={{ background: hex }}
                                    />
                                    <span className="ar-plan-color-pill__hex">
                                      {hex}
                                    </span>
                                  </span>
                                ))}
                              </div>
                            )}
                          </header>
                          <p className="ar-plan-change__suggestion">
                            {change.suggestion}
                          </p>
                          <div className="ar-plan-change__rules">
                            <div className="ar-plan-rule ar-plan-rule--do">
                              <span className="ar-plan-rule__label">
                                <Check size={14} aria-hidden />O que fazer
                              </span>
                              <p className="ar-plan-rule__text">{change.do}</p>
                            </div>
                            <div className="ar-plan-rule ar-plan-rule--dont">
                              <span className="ar-plan-rule__label">
                                <X size={14} aria-hidden />O que evitar
                              </span>
                              <p className="ar-plan-rule__text">
                                {change.dont}
                              </p>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  </div>
                </section>
              </motion.div>
            )}

            {activeTab === "looks" && hasLooks && (() => {
              const clothingWithIds = props.looks.clothing.map((item, idx) => ({
                item,
                idx,
                favId: normalizeFavoriteId(`clothing:${item.hex}:${item.label}`),
              }));
              const makeupGroupsWithIds = makeupLookGroups.map((group) => ({
                ...group,
                titleDisplay: isEn
                  ? group.key === "lipstick"
                    ? "Lipsticks"
                    : group.key === "eyeshadow"
                      ? "Eyeshadows"
                      : "Base & skin"
                  : group.title,
                entries: group.items.map((item, idx) => ({
                  item,
                  idx,
                  favId: normalizeFavoriteId(`${group.key}:${item.hex}:${item.label}`),
                })),
              }));

              const visibleClothing =
                looksFilter === "makeup"
                  ? []
                  : looksFilter === "favorites"
                    ? clothingWithIds.filter((e) => favoriteLookSet.has(e.favId))
                    : clothingWithIds;

              const visibleMakeupGroups =
                looksFilter === "clothing"
                  ? []
                  : makeupGroupsWithIds
                      .map((g) => ({
                        ...g,
                        entries:
                          looksFilter === "favorites"
                            ? g.entries.filter((e) => favoriteLookSet.has(e.favId))
                            : g.entries,
                      }))
                      .filter((g) => g.entries.length > 0);

              const totalLookFavs =
                clothingWithIds.filter((e) => favoriteLookSet.has(e.favId)).length +
                makeupGroupsWithIds.reduce(
                  (sum, g) =>
                    sum +
                    g.entries.filter((e) => favoriteLookSet.has(e.favId)).length,
                  0,
                );

              const hasAnyVisible =
                visibleClothing.length > 0 || visibleMakeupGroups.length > 0;

              return (
                <motion.div
                  key="looks"
                  id="panel-looks"
                  role="tabpanel"
                  aria-labelledby="tab-looks"
                  className="ar-window ar-body"
                  initial={{ opacity: 0, x: direction * 24 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -24 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                >
                  <section id="looks" className="ar-section">
                    <div className="ar-section__head">
                      <h2 className="ar-section__title">
                        {isEn ? "Looks & Makeup" : "Looks e Maquiagem"}
                      </h2>
                      <span className="ar-section__label">
                        {isEn ? "Pieces & shades from your palette" : "Peças e tons da cartela"}
                      </span>
                    </div>

                    <div
                      className="ar-topic-filters"
                      role="group"
                      aria-label={isEn ? "Filter looks" : "Filtrar looks e maquiagem"}
                    >
                      <button
                        type="button"
                        className={`ar-topic-filter${looksFilter === "all" ? " ar-topic-filter--on" : ""}`}
                        aria-pressed={looksFilter === "all"}
                        onClick={() => setLooksFilter("all")}
                      >
                        {isEn ? "All" : "Tudo"}
                      </button>
                      {props.looks.clothing.length > 0 ? (
                        <button
                          type="button"
                          className={`ar-topic-filter${looksFilter === "clothing" ? " ar-topic-filter--on" : ""}`}
                          aria-pressed={looksFilter === "clothing"}
                          onClick={() => setLooksFilter("clothing")}
                        >
                          <Shirt size={13} aria-hidden />
                          <span>
                            {isEn ? "Wardrobe" : "Roupas"} ({props.looks.clothing.length})
                          </span>
                        </button>
                      ) : null}
                      {makeupLookGroups.length > 0 ? (
                        <button
                          type="button"
                          className={`ar-topic-filter${looksFilter === "makeup" ? " ar-topic-filter--on" : ""}`}
                          aria-pressed={looksFilter === "makeup"}
                          onClick={() => setLooksFilter("makeup")}
                        >
                          <Sparkles size={13} aria-hidden />
                          <span>{isEn ? "Makeup" : "Maquiagem"}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className={`ar-topic-filter ar-topic-filter--fav${looksFilter === "favorites" ? " ar-topic-filter--on" : ""}`}
                        aria-pressed={looksFilter === "favorites"}
                        onClick={() => setLooksFilter("favorites")}
                      >
                        <Heart size={13} aria-hidden />
                        <span>
                          {isEn ? "Saved" : "Favoritas"} ({totalLookFavs})
                        </span>
                      </button>
                    </div>

                    {!hasAnyVisible ? (
                      <p className="ar-palette-empty">
                        {isEn
                          ? "Tap the heart on any garment or makeup tone to build your personal shopping list. "
                          : "Toque no coração em qualquer peça ou tom de maquiagem para montar sua lista pessoal de compras. "}
                        <button
                          type="button"
                          className="ar-palette-empty__reset"
                          onClick={() => setLooksFilter("all")}
                        >
                          {isEn ? "Show all looks" : "Ver todos os looks"}
                        </button>
                      </p>
                    ) : (
                      <div className="ar-looks-grid">
                        {visibleClothing.length > 0 && (
                          <article className="ar-look-card ar-look-card--wardrobe">
                            <header className="ar-look-card__head">
                              <h3 className="ar-look-card__title">
                                {isEn
                                  ? "Key garments in your palette"
                                  : "Peças-modelo na sua paleta"}
                              </h3>
                              <span className="ar-look-card__count">
                                {visibleClothing.length}{" "}
                                {visibleClothing.length === 1
                                  ? isEn
                                    ? "piece"
                                    : "peça"
                                  : isEn
                                    ? "pieces"
                                    : "peças"}
                              </span>
                            </header>
                            <div className="ar-garment-grid">
                              {visibleClothing.map(({ item, idx, favId }) => {
                                const kind = resolveGarmentKind(item.garment);
                                const isFav = favoriteLookSet.has(favId);
                                return (
                                  <motion.div
                                    key={`${item.hex}-${item.label}-${idx}`}
                                    className="ar-garment-card ar-garment-card--interactive"
                                    initial={{ opacity: 0, y: 12 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{
                                      duration: 0.28,
                                      delay: idx * 0.05,
                                      ease: [0.22, 1, 0.36, 1],
                                    }}
                                    whileHover={{ y: -3 }}
                                  >
                                    <button
                                      type="button"
                                      className={`ar-fav-btn ar-fav-btn--corner${isFav ? " ar-fav-btn--on" : ""}`}
                                      aria-pressed={isFav}
                                      aria-label={
                                        isFav
                                          ? isEn
                                            ? `Remove ${item.label} from saved`
                                            : `Remover ${item.label} das favoritas`
                                          : isEn
                                            ? `Save ${item.label}`
                                            : `Favoritar ${item.label}`
                                      }
                                      onClick={() => toggleLookFavorite(favId)}
                                    >
                                      <Heart
                                        size={13}
                                        fill={isFav ? "currentColor" : "none"}
                                        aria-hidden
                                      />
                                    </button>
                                    <GarmentPreview
                                      kind={kind}
                                      hex={item.hex}
                                      label={item.label}
                                      photoUrl={item.photoUrl}
                                    />
                                    <div className="ar-garment-card__info">
                                      <p className="ar-garment-card__kind">
                                        {item.garmentLabel || GARMENT_LABEL[kind]}
                                      </p>
                                      <p className="ar-garment-card__name">
                                        {item.label}
                                      </p>
                                      <p className="ar-garment-card__hex">
                                        {item.hex}
                                      </p>
                                      {item.why ? (
                                        <p className="ar-garment-card__why">
                                          {item.why}
                                        </p>
                                      ) : null}
                                    </div>
                                  </motion.div>
                                );
                              })}
                            </div>
                          </article>
                        )}

                        {visibleMakeupGroups.map((group) => (
                          <article key={group.key} className="ar-look-card">
                            <header className="ar-look-card__head">
                              <h3 className="ar-look-card__title">
                                {group.titleDisplay}
                              </h3>
                              <span className="ar-look-card__count">
                                {group.entries.length}{" "}
                                {group.entries.length === 1
                                  ? isEn
                                    ? "shade"
                                    : "tom"
                                  : isEn
                                    ? "shades"
                                    : "tons"}
                              </span>
                            </header>
                            <div className="ar-look-card__body">
                              {group.entries.map(({ item, idx, favId }) => {
                                const isFav = favoriteLookSet.has(favId);
                                return (
                                  <div
                                    key={`${group.key}-${item.hex}-${idx}`}
                                    className="ar-look-card__row"
                                  >
                                    <span
                                      className="ar-look-card__dot"
                                      style={{ background: item.hex }}
                                      aria-hidden
                                    />
                                    <div className="ar-look-card__row-copy">
                                      <div className="ar-look-card__row-head">
                                        <span className="ar-look-card__row-value">
                                          {item.label}
                                        </span>
                                        <span className="ar-look-card__row-hex">
                                          {item.hex}
                                        </span>
                                      </div>
                                      {item.why ? (
                                        <p className="ar-look-card__row-why">
                                          {item.why}
                                        </p>
                                      ) : null}
                                    </div>
                                    <button
                                      type="button"
                                      className={`ar-fav-btn ar-fav-btn--row${isFav ? " ar-fav-btn--on" : ""}`}
                                      aria-pressed={isFav}
                                      aria-label={
                                        isFav
                                          ? isEn
                                            ? `Remove ${item.label} from saved`
                                            : `Remover ${item.label} das favoritas`
                                          : isEn
                                            ? `Save ${item.label}`
                                            : `Favoritar ${item.label}`
                                      }
                                      onClick={() => toggleLookFavorite(favId)}
                                    >
                                      <Heart
                                        size={13}
                                        fill={isFav ? "currentColor" : "none"}
                                        aria-hidden
                                      />
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                </motion.div>
              );
            })()}

            {activeTab === "orientacoes" && props.coachingBlocks.length > 0 && (
              <motion.div
                key="orientacoes"
                id="panel-orientacoes"
                role="tabpanel"
                aria-labelledby="tab-orientacoes"
                className="ar-window ar-body"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <section id="orientacoes" className="ar-section">
                  <div className="ar-section__head">
                    <h2 className="ar-section__title">Orientações</h2>
                    <span className="ar-section__label">Guia prático</span>
                  </div>

                  {props.coachingBlocks.length > 1 && (
                    <div
                      className="ar-topic-filters"
                      role="group"
                      aria-label="Filtrar tema das orientações"
                    >
                      <button
                        type="button"
                        className={`ar-topic-filter${topicFilter === "all" ? " ar-topic-filter--on" : ""}`}
                        onClick={() => setTopicFilter("all")}
                      >
                        Todas ({props.coachingBlocks.length})
                      </button>
                      {props.coachingBlocks.map((block) => (
                        <button
                          key={block.title}
                          type="button"
                          className={`ar-topic-filter${topicFilter === block.title ? " ar-topic-filter--on" : ""}`}
                          onClick={() => setTopicFilter(block.title)}
                        >
                          {guidanceIcon(block.title)}
                          <span>{block.title}</span>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="ar-topics-grid">
                    {visibleCoachingBlocks.map((block, bIdx) => {
                      const tone = guidanceTone(block.title);
                      return (
                        <motion.article
                          key={block.title}
                          className={`ar-topic ar-topic--card ar-topic--${tone}`}
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{
                            duration: 0.28,
                            delay: bIdx * 0.055,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          whileHover={{ y: -2 }}
                        >
                          <header className="ar-topic__head">
                            <div className="ar-topic__title-wrap">
                              <span className="ar-topic__icon">
                                {guidanceIcon(block.title)}
                              </span>
                              <h3 className="ar-topic__title">{block.title}</h3>
                            </div>
                            <span className="ar-topic__count">
                              {block.tips.length}{" "}
                              {block.tips.length === 1 ? "dica" : "dicas"}
                            </span>
                          </header>
                          <ol className="ar-topic__list">
                            {block.tips.map((tip, idx) => (
                              <li key={tip} className="ar-topic__item">
                                <span className="ar-topic__n" aria-hidden>
                                  {String(idx + 1).padStart(2, "0")}
                                </span>
                                <p className="ar-topic__text">{tip}</p>
                              </li>
                            ))}
                          </ol>
                        </motion.article>
                      );
                    })}
                  </div>
                </section>
              </motion.div>
            )}

            {activeTab === "cuidados" && props.skinCorrection && (
              <motion.div
                key="cuidados"
                id="panel-cuidados"
                role="tabpanel"
                aria-labelledby="tab-cuidados"
                className="ar-window ar-body"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <section id="cuidados" className="ar-section">
                  <div className="ar-section__head">
                    <h2 className="ar-section__title">Cuidados com a pele</h2>
                    <span className="ar-section__label">Recomendações</span>
                  </div>
                  <p className="ar-care-intro">{props.skinCorrection.intro}</p>
                  <div className="ar-care-list">
                    {props.skinCorrection.items.map((item, i) => (
                      <motion.div
                        key={`${item.hex}-${i}`}
                        className="ar-care-item"
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: i * 0.055,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        whileHover={{ y: -2 }}
                      >
                        <div
                          className="ar-care-item__dot"
                          style={{ background: item.hex }}
                        />
                        <div className="ar-care-item__copy">
                          <div className="ar-care-item__head">
                            <p className="ar-care-item__name">{item.label}</p>
                            <span className="ar-care-item__hex">
                              {item.hex}
                            </span>
                            <span className="ar-care-item__role">
                              {ROLE_LABEL[item.role] || item.role}
                            </span>
                          </div>
                          <p className="ar-care-item__why">{item.why}</p>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                  {props.ethicalNote && (
                    <p className="ar-care-note">{props.ethicalNote}</p>
                  )}
                </section>
              </motion.div>
            )}

            {activeTab === "feedback" && props.isOwner && props.feedback && (
              <motion.div
                key="feedback"
                id="panel-feedback"
                role="tabpanel"
                aria-labelledby="tab-feedback"
                className="ar-window ar-body"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <section
                  id="feedback"
                  className="ar-section"
                  aria-labelledby="feedback-heading"
                >
                  <div className="ar-section__head">
                    <h2 id="feedback-heading" className="ar-section__title">
                      {isEn ? "Your feedback" : "Sua opinião"}
                    </h2>
                    <span className="ar-section__label">
                      Calibra as próximas leituras
                    </span>
                  </div>
                  <FeedbackPanel
                    analysisId={props.analysisId}
                    seasonName={props.feedback.seasonName}
                    clothing={props.feedback.clothing}
                    lipstick={props.feedback.lipstick}
                    eyeshadow={props.feedback.eyeshadow}
                    base={props.feedback.base}
                    corrections={props.feedback.corrections}
                    aiChanges={props.feedback.aiChanges}
                    initialVotes={props.feedback.initialVotes}
                    onOpenPocketCard={
                      pocketCardData ? () => setPocketOpen(true) : undefined
                    }
                    onOpenConsultant={
                      props.isOwner ? () => openTab("consultora") : undefined
                    }
                  />
                </section>
              </motion.div>
            )}

            {activeTab === "consultora" && props.isOwner && (
              <motion.div
                key="consultora"
                id="panel-consultora"
                role="tabpanel"
                aria-labelledby="tab-consultora"
                className="ar-window ar-body"
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <ConsultantCareCard
                  analysisId={props.analysisId}
                  active={activeTab === "consultora"}
                  seasonName={props.seasonName}
                  consultantName={props.consultantNote?.author}
                  consultantNote={props.consultantNote}
                  canRequestReview={props.canRequestReview}
                  alreadyInReview={props.statusKey === "NEEDS_REVIEW"}
                  reviewPriceLabel={props.reviewPriceLabel}
                  paymentsEnabled={props.paymentsEnabled}
                  initialSummary={careSummary}
                  onSummaryChange={setCareSummary}
                />
              </motion.div>
            )}
          </AnimatePresence>

          {tabs.length > 1 && (
            <div className="ar-pager" aria-label={isEn ? "Section navigation" : "Navegação entre seções"}>
              <div>
                {prevTab ? (
                  <button
                    type="button"
                    className="ar-pager__btn ar-pager__btn--ghost"
                    onClick={() => openTab(prevTab.id)}
                  >
                    <ArrowLeft size={16} aria-hidden />
                    <span>{prevTab.label}</span>
                  </button>
                ) : null}
              </div>

              <div className="ar-pager__dots" aria-hidden>
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    tabIndex={-1}
                    onClick={() => openTab(t.id)}
                    className={`ar-pager__dot${t.id === activeTab ? " ar-pager__dot--on" : ""}`}
                    title={t.label}
                  />
                ))}
              </div>

              <div>
                {nextTab ? (
                  <button
                    type="button"
                    className="ar-pager__btn ar-pager__btn--next"
                    onClick={() => openTab(nextTab.id)}
                  >
                    <span>{nextTab.label}</span>
                    <ArrowRight size={16} aria-hidden />
                  </button>
                ) : null}
              </div>
            </div>
          )}

          {props.isStaff && (props.staffTech || props.staffReview) && (
            <div className="ar-body ar-staff-panel">
              {props.staffTech && (
                <div className="ar-staff-note">
                  Contexto: {props.staffTech.context}
                  {props.staffTech.contrastScore != null
                    ? ` · Contraste ${props.staffTech.contrastScore.toFixed(0)}`
                    : ""}
                  {props.staffTech.contrastSource
                    ? ` (${props.staffTech.contrastSource})`
                    : ""}
                  {props.staffTech.detectorProvider
                    ? ` · Face ${props.staffTech.detectorProvider}`
                    : ""}
                  {props.staffTech.qualityBand
                    ? ` · Qualidade ${qualityBandLabel[props.staffTech.qualityBand] || props.staffTech.qualityBand}`
                    : ""}
                </div>
              )}

              {props.staffReview && props.statusKey !== "APPROVED" && (
                <ConsultantReviewForm
                  analysisId={props.analysisId}
                  seasons={props.staffReview.seasons}
                  currentSeasonId={props.staffReview.currentSeasonId}
                />
              )}
            </div>
          )}
        </div>
        <div className="ar-shell__rail ar-shell__rail--right" aria-hidden />
      </div>

      {pocketCardData ? (
        <PocketCardModal
          open={pocketOpen}
          onClose={() => {
            setPocketOpen(false);
            window.requestAnimationFrame(() => pocketTriggerRef.current?.focus());
          }}
          data={pocketCardData}
        />
      ) : null}

      <MatchCheckerModal
        open={matcherOpen}
        onClose={() => {
          setMatcherOpen(false);
          window.requestAnimationFrame(() => matcherTriggerRef.current?.focus());
        }}
        useColors={matcherUseColors}
        lipstickColors={props.looks.lipstick}
        avoidColors={props.avoidColors}
        onAskConsultant={
          props.isOwner ? () => openTab("consultora") : undefined
        }
      />
    </div>
  );
}
