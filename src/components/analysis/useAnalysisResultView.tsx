/**
 * Estado, dados derivados e helpers da tela da cartela (AnalysisResultView).
 * Devolve `vm`, que os capítulos (abas) recebem por props.
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  Ban,
  Briefcase,
  ClipboardList,
  Compass,
  Contrast,
  Droplets,
  Eye,
  Heart,
  MessageCircleHeart,
  MoonStar,
  Palette,
  Scissors,
  Shirt,
  Snowflake,
  Sparkles,
  Sun,
  SunMedium,
  Thermometer,
  Wand2,
} from "lucide-react";
import dynamic from "next/dynamic";
import type { CareLiveSummary } from "@/components/analysis/ConsultantCareCard";
import {
  favoritesStorageKey,
  getFavoritesServerSnapshot,
  getFavoritesSnapshot,
  subscribeFavorites,
  toggleStoredFavorite,
} from "@/lib/analysis/favorites";
import { buildPocketCardData } from "@/lib/color/pocket-card";
import { useI18n } from "@/components/i18n/I18nProvider";
import { formatChatWindow } from "@/lib/desk/chat-window";
import type { ConsultantPlan } from "@/lib/ai/consultant-plan-schema";
import {
  buildOutfits,
  occasionFromLabel,
  type Occasion,
} from "@/lib/wardrobe/outfits";

/*
 * Carregados sob demanda (next/dynamic): não entram no JS da primeira tela.
 * - Abas (Paleta, Feedback, Consultora): só baixam quando a aba é aberta.
 * - Modais: só baixam no primeiro clique (ou ao passar o ponteiro no botão).
 */
function TabChunkFallback() {
  return <div className="ar-tab-loading" aria-busy="true" />;
}
export const PaletteStudio = dynamic(
  () =>
    import("@/components/analysis/PaletteStudio").then((m) => m.PaletteStudio),
  { loading: TabChunkFallback },
);
export const FeedbackPanel = dynamic(
  () => import("@/components/FeedbackPanel").then((m) => m.FeedbackPanel),
  { loading: TabChunkFallback },
);
export const ConsultantCareCard = dynamic(
  () =>
    import("@/components/analysis/ConsultantCareCard").then(
      (m) => m.ConsultantCareCard,
    ),
  { loading: TabChunkFallback },
);
export const preloadMatchChecker = () => {
  void import("@/components/analysis/MatchCheckerModal");
};
export const preloadPocketCard = () => {
  void import("@/components/analysis/PocketCardModal");
};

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
    | "assessment"
    | "priorities"
    | "changes"
    | "seasonAlignment"
    | "needsHumanReview"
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
    aiChanges: Array<{
      id: string;
      label: string;
      target: string;
      hex?: string;
    }>;
    initialVotes: Array<{ target: string; kind: "HELPED" | "DID_NOT_HELP" }>;
  } | null;
};

export const ROLE_LABEL: Record<string, string> = {
  corretor: "Corretivo",
  base: "Base",
  iluminador: "Iluminador",
  evitar_local: "Evitar no teste de cores",
  foco_olhar: "Foco no olhar",
};

export const PRIORITY_ACTION_LABEL: Record<
  "suavizar" | "exaltar" | "manter",
  string
> = {
  suavizar: "Suavizar",
  exaltar: "Exaltar",
  manter: "Manter",
};

export const CHANGE_AREA_LABEL: Record<string, string> = {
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

export const TAB_META: Record<
  string,
  {
    subtitlePt: string;
    subtitleEn: string;
    icon: (active: boolean) => ReactNode;
  }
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

export function guidanceTone(title: string): "default" | "soft" | "avoid" {
  if (/^evitar$/i.test(title) || /fora da paleta/i.test(title)) return "avoid";
  if (/^suavizar/i.test(title)) return "soft";
  return "default";
}

export function guidanceIcon(title: string): ReactNode {
  if (/roupa|estilo/i.test(title)) return <Shirt size={16} aria-hidden />;
  if (/maquiagem/i.test(title)) return <Sparkles size={16} aria-hidden />;
  if (/cabelo|fio/i.test(title)) return <Scissors size={16} aria-hidden />;
  if (/suavizar/i.test(title)) return <Eye size={16} aria-hidden />;
  if (/evitar/i.test(title)) return <Ban size={16} aria-hidden />;
  return <Wand2 size={16} aria-hidden />;
}

export function axisIcon(axisId: string): ReactNode {
  const key = axisId.toLowerCase();
  if (key.includes("temp")) return <Thermometer size={15} aria-hidden />;
  if (key.includes("val")) return <SunMedium size={15} aria-hidden />;
  if (key.includes("chrom") || key.includes("crom")) {
    return <Sparkles size={15} aria-hidden />;
  }
  if (key.includes("contr")) return <Contrast size={15} aria-hidden />;
  return <Palette size={15} aria-hidden />;
}

export function axisMeterPercent(axisId: string, rawValue: string): number {
  const v = rawValue.toLowerCase();
  if (/alto|high|profund|deep|brilh|bright|quente|warm/.test(v)) return 84;
  if (/m[eé]di|medium|neutr/.test(v)) return 56;
  if (/baixo|low|claro|light|suave|soft|frio|cool/.test(v)) return 34;
  return axisId.includes("temp") ? 64 : 58;
}

export function undertoneIcon(label: string): ReactNode {
  if (/quente|dourad|warm/i.test(label))
    return <SunMedium size={15} aria-hidden />;
  if (/frio|rosad|cool/i.test(label))
    return <Snowflake size={15} aria-hidden />;
  return <Droplets size={15} aria-hidden />;
}

export function contextIcon(label: string): ReactNode {
  if (/trabalh|work|office/i.test(label))
    return <Briefcase size={15} aria-hidden />;
  if (/noite|festa|evening|night/i.test(label))
    return <MoonStar size={15} aria-hidden />;
  return <Sun size={15} aria-hidden />;
}

export function goalChipIcon(label: string): ReactNode {
  if (/roupa|look|cloth/i.test(label)) return <Shirt size={13} aria-hidden />;
  if (/cabelo|hair/i.test(label)) return <Scissors size={13} aria-hidden />;
  if (/olheir|olhar|eye/i.test(label)) return <Eye size={13} aria-hidden />;
  if (/make|maquiag|batom|makeup/i.test(label))
    return <Sparkles size={13} aria-hidden />;
  if (/mancha|base|vermelh|pele|skin|tone/i.test(label)) {
    return <Droplets size={13} aria-hidden />;
  }
  return <Palette size={13} aria-hidden />;
}

export function useAnalysisResultView(props: AnalysisResultViewProps) {
  const { locale, isEn } = useI18n();
  const tabs = props.navItems.map((item) => ({
    id: item.href.replace("#", ""),
    label: item.label,
  }));
  const firstTab = tabs[0]?.id ?? "leitura";
  const [activeTab, setActiveTab] = useState(firstTab);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [topicFilter, setTopicFilter] = useState<string>("all");
  const [looksFilter, setLooksFilter] = useState<Occasion | "favorites">(() =>
    occasionFromLabel(props.contextLabel),
  );
  const [pocketOpen, setPocketOpen] = useState(false);
  const [matcherOpen, setMatcherOpen] = useState(false);
  // Modais lazy: só montam (e baixam o JS) a partir da primeira abertura.
  const [pocketMounted, setPocketMounted] = useState(false);
  const [matcherMounted, setMatcherMounted] = useState(false);
  if (pocketOpen && !pocketMounted) setPocketMounted(true);
  if (matcherOpen && !matcherMounted) setMatcherMounted(true);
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
  const favoriteLookSet = useMemo(
    () => new Set(favoriteLookIds),
    [favoriteLookIds],
  );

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
        now: careSummary?.serverNow
          ? new Date(careSummary.serverNow)
          : undefined,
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
        const nextHash =
          window.location.hash || (validIds.has("paleta") ? "#paleta" : "");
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

  const outfits = useMemo(
    () =>
      buildOutfits({
        seasonId: props.seasonId,
        locale: isEn ? "en" : "pt",
        paletteUse,
        clothing: props.looks.clothing,
        avoidColors: props.avoidColors,
        axes: props.evaluation?.axes ?? null,
        lipstick: props.looks.lipstick,
        eyeshadow: props.looks.eyeshadow,
        base: props.looks.base,
        planChanges: props.consultantPlan?.changes ?? null,
        contextLabel: props.contextLabel,
      }),
    [
      isEn,
      paletteUse,
      props.seasonId,
      props.looks,
      props.avoidColors,
      props.evaluation,
      props.consultantPlan,
      props.contextLabel,
    ],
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
  const hasLooks = outfits.looks.length > 0;

  const visibleCoachingBlocks =
    topicFilter === "all"
      ? props.coachingBlocks
      : props.coachingBlocks.filter((b) => b.title === topicFilter);

  const showClientPhotoTips = props.qualityFailedTips.length > 0;

  return {
    activeTab,
    careSummary,
    careWindow,
    currentIndex,
    direction,
    favoriteLookSet,
    hasLooks,
    isEn,
    locale,
    looksFilter,
    outfits,
    matcherMounted,
    matcherOpen,
    matcherTriggerRef,
    matcherUseColors,
    nextTab,
    openTab,
    paletteUse,
    pocketCardData,
    pocketMounted,
    pocketOpen,
    pocketTriggerRef,
    prevTab,
    previewSwatches,
    progressPercent,
    props,
    setCareSummary,
    setLooksFilter,
    setMatcherOpen,
    setPocketOpen,
    setTopicFilter,
    showClientPhotoTips,
    showConsultoraUnreadBadge,
    showLeituraCareStrip,
    tabButtonRefs,
    tabs,
    toggleLookFavorite,
    topicFilter,
    visibleCoachingBlocks,
  };
}

export type AnalysisResultVM = ReturnType<typeof useAnalysisResultView>;
