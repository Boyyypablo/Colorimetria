"use client";

import Link from "next/link";
import {
  ArrowLeft,
  Camera,
  Check,
  CreditCard,
  Lock,
  Palette,
  ShieldCheck,
  Sparkles,
  User,
} from "lucide-react";
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
} from "motion/react";
import {
  type ChangeEvent,
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  PaymentHistorySection,
  type PaymentHistoryItem,
} from "@/components/payments/PaymentHistorySection";
import { Label } from "@/components/ui/label";
import type { AppLocale } from "@/lib/i18n/locale";
import { BR_UFS } from "@/lib/user-profile";

export type AccountProfileData = {
  email: string;
  name: string | null;
  avatarUrl: string | null;
  birthDate: string | null;
  age: number | null;
  city: string | null;
  state: string | null;
  about: string | null;
};

export type LatestSeasonSummary = {
  analysisId: string;
  namePt: string;
  nameEn: string;
  swatches: string[];
};

type SectionId = "dados" | "estilo" | "pagamentos" | "privacidade";

type Props = {
  initialProfile: AccountProfileData;
  orders: PaymentHistoryItem[];
  paymentsOn: boolean;
  analysisCount: number;
  latestSeason: LatestSeasonSummary | null;
  locale: AppLocale;
  initialSection?: string | null;
};

const VALID_SECTIONS = new Set<SectionId>([
  "dados",
  "estilo",
  "pagamentos",
  "privacidade",
]);

function normalizeSection(raw?: string | null): SectionId {
  const clean = (raw || "").trim().toLowerCase().replace(/^#/, "");
  if (clean === "personal" || clean === "profile") return "dados";
  if (clean === "style" || clean === "preferences") return "estilo";
  if (clean === "billing" || clean === "payments") return "pagamentos";
  if (clean === "privacy" || clean === "lgpd") return "privacidade";
  return VALID_SECTIONS.has(clean as SectionId)
    ? (clean as SectionId)
    : "dados";
}

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Failed to read photo"));
    reader.readAsDataURL(file);
  });
}

function getInitials(name: string | null, email: string): string {
  const source = name?.trim() || email.split("@")[0] || "G";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function ProfileShell({
  initialProfile,
  orders,
  paymentsOn,
  analysisCount,
  latestSeason,
  locale,
  initialSection,
}: Props) {
  const isEn = locale === "en";
  const reduceMotion = useReducedMotion();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeSection, setActiveSection] = useState<SectionId>(() =>
    normalizeSection(initialSection),
  );
  const [savedProfile, setSavedProfile] =
    useState<AccountProfileData>(initialProfile);

  // Estado unificado do formulário entre "Dados pessoais" e "Sobre você & estilo"
  const [name, setName] = useState(initialProfile.name || "");
  const [birthDate, setBirthDate] = useState(initialProfile.birthDate || "");
  const [city, setCity] = useState(initialProfile.city || "");
  const [uf, setUf] = useState(initialProfile.state || "");
  const [about, setAbout] = useState(initialProfile.about || "");
  const [avatarPreview, setAvatarPreview] = useState<string | null>(
    initialProfile.avatarUrl,
  );
  const [pendingAvatarDataUrl, setPendingAvatarDataUrl] = useState("");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState("");

  // Sincroniza se o usuário chegar ou navegar via hash (#pagamentos, #privacidade, etc.)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncFromHash = () => {
      if (window.location.hash) {
        setActiveSection(normalizeSection(window.location.hash));
      }
    };
    const raf = window.requestAnimationFrame(syncFromHash);
    window.addEventListener("hashchange", syncFromHash);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, []);

  const hasUnsavedChanges = useMemo(() => {
    return (
      name.trim() !== (savedProfile.name || "").trim() ||
      birthDate !== (savedProfile.birthDate || "") ||
      city.trim() !== (savedProfile.city || "").trim() ||
      uf.trim() !== (savedProfile.state || "").trim() ||
      about.trim() !== (savedProfile.about || "").trim() ||
      pendingAvatarDataUrl.length > 0
    );
  }, [name, birthDate, city, uf, about, pendingAvatarDataUrl, savedProfile]);

  function selectSection(id: SectionId) {
    setActiveSection(id);
    setError("");
    setSavedNotice("");
    if (typeof window !== "undefined") {
      try {
        window.history.replaceState(null, "", `#${id}`);
      } catch {
        // ignora restrição de history
      }
    }
  }

  async function onPickAvatar(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setSavedNotice("");
    if (file.size > 1.5 * 1024 * 1024) {
      setError(
        isEn
          ? "Photo must be 1.5 MB or smaller."
          : "A foto deve ter no máximo 1,5 MB.",
      );
      e.target.value = "";
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setAvatarPreview(dataUrl);
      setPendingAvatarDataUrl(dataUrl);
    } catch {
      setError(
        isEn
          ? "Could not read this image. Try JPEG, PNG, or WebP."
          : "Não conseguimos ler esta imagem. Use JPEG, PNG ou WebP.",
      );
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;

    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError(
        isEn
          ? "Please enter your name (at least 2 characters)."
          : "Informe seu nome com pelo menos 2 caracteres.",
      );
      return;
    }

    setSaving(true);
    setError("");
    setSavedNotice("");

    try {
      const res = await fetch("/api/account/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          city: city.trim(),
          state: uf.trim(),
          birthDate,
          about: about.trim(),
          avatarDataUrl: pendingAvatarDataUrl,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        profile?: AccountProfileData;
      };
      if (!res.ok || !data.profile) {
        setError(data.error || (isEn ? "Failed to save." : "Falha ao salvar."));
        return;
      }

      setSavedProfile(data.profile);
      setName(data.profile.name || "");
      setBirthDate(data.profile.birthDate || "");
      setCity(data.profile.city || "");
      setUf(data.profile.state || "");
      setAbout(data.profile.about || "");
      setAvatarPreview(data.profile.avatarUrl);
      setPendingAvatarDataUrl("");
      if (fileInputRef.current) fileInputRef.current.value = "";
      setSavedNotice(isEn ? "Changes saved." : "Alterações salvas.");
    } catch {
      setError(
        isEn
          ? "Connection error while saving. Please try again."
          : "Erro de conexão ao salvar. Tente novamente.",
      );
    } finally {
      setSaving(false);
    }
  }

  function appendPromptSuggestion(snippet: string) {
    setSavedNotice("");
    setAbout((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return snippet;
      if (trimmed.toLowerCase().includes(snippet.toLowerCase())) return prev;
      const joined = `${trimmed} ${snippet}`;
      return joined.slice(0, 500);
    });
  }

  const navItems: Array<{
    id: SectionId;
    label: string;
    hint: string;
    icon: typeof User;
    count?: number;
  }> = [
    {
      id: "dados",
      label: isEn ? "Personal details" : "Dados pessoais",
      hint: isEn ? "Photo, name & location" : "Foto, nome e cidade",
      icon: User,
    },
    {
      id: "estilo",
      label: isEn ? "Style & goals" : "Sobre você & estilo",
      hint: isEn ? "Notes for your consultant" : "O que a consultora vê",
      icon: Sparkles,
    },
    {
      id: "pagamentos",
      label: isEn ? "Billing & receipts" : "Pagamentos & recibos",
      hint: isEn ? "One-time orders" : "Cobranças e acessos",
      icon: CreditCard,
      count: orders.length > 0 ? orders.length : undefined,
    },
    {
      id: "privacidade",
      label: isEn ? "Privacy & photos" : "Privacidade & LGPD",
      hint: isEn ? "Your data & storage" : "Controle das suas fotos",
      icon: ShieldCheck,
    },
  ];

  const locationSummary = [city.trim(), !isEn ? uf.trim() : ""]
    .filter(Boolean)
    .join(", ");
  const metaSummary = [
    locationSummary,
    savedProfile.age != null
      ? isEn
        ? `${savedProfile.age} yrs`
        : `${savedProfile.age} anos`
      : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const photoSummary = isEn
    ? analysisCount === 0
      ? "No analysis portrait photos stored on your account yet."
      : analysisCount === 1
        ? "1 private analysis portrait stored in restricted access."
        : `${analysisCount} private analysis portraits stored in restricted access.`
    : analysisCount === 0
      ? "Nenhuma foto de análise armazenada na sua conta ainda."
      : analysisCount === 1
        ? "1 foto privada de análise armazenada em área restrita."
        : `${analysisCount} fotos privadas de análise armazenadas em área restrita.`;

  const stylePrompts = isEn
    ? [
        "Looking for workwear palette ideas.",
        "My hair is currently dyed.",
        "I prefer natural, everyday makeup.",
      ]
    : [
        "Quero montar looks práticos para o trabalho.",
        "Estou com cabelo tingido atualmente.",
        "Prefiro maquiagem leve no dia a dia.",
      ];

  return (
    <div className="v3-profile-wrap">
      <div className="v3-profile-shell">
        {/* MENU LATERAL DO PERFIL */}
        <aside className="v3-profile-rail" aria-label={isEn ? "Profile sections" : "Seções do perfil"}>
          <div className="v3-profile-identity">
            <div className="v3-profile-avatar">
              {avatarPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarPreview}
                  alt={name || savedProfile.email}
                  className="v3-profile-avatar__img"
                />
              ) : (
                <span className="v3-profile-avatar__initials" aria-hidden>
                  {getInitials(name || savedProfile.name, savedProfile.email)}
                </span>
              )}
            </div>

            <div className="v3-profile-identity__copy">
              <p className="v3-profile-identity__eyebrow">
                {isEn ? "Member dossier" : "Sua conta"}
              </p>
              <h1 className="v3-profile-identity__name">
                {name.trim() ||
                  savedProfile.name ||
                  (isEn ? "My profile" : "Meu perfil")}
              </h1>
              <p className="v3-profile-identity__meta">
                {metaSummary || savedProfile.email}
              </p>
            </div>
          </div>

          {latestSeason ? (
            <Link
              href={`/analyses/${latestSeason.analysisId}`}
              className="v3-profile-palette-chip"
            >
              <div className="v3-profile-palette-chip__copy">
                <span className="v3-profile-palette-chip__label">
                  <Palette size={13} aria-hidden />
                  {isEn ? "Latest palette" : "Última cartela"}
                </span>
                <strong>
                  {isEn ? latestSeason.nameEn : latestSeason.namePt}
                </strong>
              </div>
              {latestSeason.swatches.length > 0 ? (
                <span className="v3-profile-palette-chip__dots" aria-hidden>
                  {latestSeason.swatches.slice(0, 5).map((hex) => (
                    <i key={hex} style={{ backgroundColor: hex }} />
                  ))}
                </span>
              ) : null}
            </Link>
          ) : null}

          <LayoutGroup id="v3-profile-nav">
            <nav
              className="v3-profile-nav"
              role="tablist"
              aria-orientation="vertical"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    id={`profile-tab-${item.id}`}
                    aria-selected={isActive}
                    aria-controls={`profile-panel-${item.id}`}
                    className={`v3-profile-nav__item${
                      isActive ? " is-active" : ""
                    }`}
                    onClick={() => selectSection(item.id)}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="v3-profile-active-pill"
                        className="v3-profile-nav__pill"
                        aria-hidden
                        transition={
                          reduceMotion
                            ? { duration: 0.01 }
                            : {
                                type: "spring",
                                stiffness: 360,
                                damping: 34,
                                mass: 0.85,
                              }
                        }
                      />
                    ) : null}
                    <span className="v3-profile-nav__icon" aria-hidden>
                      <Icon size={17} strokeWidth={1.75} />
                    </span>
                    <span className="v3-profile-nav__text">
                      <span className="v3-profile-nav__label">{item.label}</span>
                      <span className="v3-profile-nav__hint">{item.hint}</span>
                    </span>
                    {item.count != null ? (
                      <span className="v3-profile-nav__count">{item.count}</span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </LayoutGroup>

          <div className="v3-profile-rail__foot">
            <Link href="/dashboard" className="v3-profile-back">
              <ArrowLeft size={15} aria-hidden />
              <span>
                {isEn ? "Back to my palettes" : "Voltar para minhas cartelas"}
              </span>
            </Link>
          </div>
        </aside>

        {/* PAINEL ATIVO À DIREITA */}
        <div className="v3-profile-stage">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeSection}
              initial={reduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
              transition={
                reduceMotion
                  ? { duration: 0.01 }
                  : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }
              }
            >
              {activeSection === "dados" ? (
            <section
              id="profile-panel-dados"
              role="tabpanel"
              aria-labelledby="profile-tab-dados"
              className="v3-profile-panel"
            >
              <header className="v3-profile-panel__head">
                <p className="v3-profile-panel__eyebrow">
                  {isEn ? "01 · Personal details" : "01 · Dados pessoais"}
                </p>
                <h2 className="v3-profile-panel__title">
                  {isEn ? "Identity & contact" : "Identidade e contato"}
                </h2>
                <p className="v3-profile-panel__desc">
                  {isEn
                    ? "Keep your name, portrait, and city up to date. Your specialist sees this context — never your password."
                    : "Mantenha sua foto, nome e cidade atualizados. A consultora usa apenas essas referências no atendimento — nunca sua senha."}
                </p>
              </header>

              <form onSubmit={(e) => void handleSave(e)} className="v3-profile-form">
                {/* Bloco de foto */}
                <div className="v3-profile-photo-row">
                  <div className="v3-profile-photo-thumb">
                    {avatarPreview ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={avatarPreview}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="v3-profile-avatar__initials" aria-hidden>
                        {getInitials(name || savedProfile.name, savedProfile.email)}
                      </span>
                    )}
                  </div>

                  <div className="v3-profile-photo-meta">
                    <strong className="v3-profile-photo-title">
                      {isEn ? "Profile portrait" : "Foto de perfil"}
                    </strong>
                    <p className="v3-profile-photo-hint">
                      {isEn
                        ? "JPEG, PNG or WebP up to 1.5 MB. Shown only inside your account and consultant chat."
                        : "JPEG, PNG ou WebP até 1,5 MB. Visível apenas na sua conta e no atendimento."}
                    </p>
                    <div className="v3-profile-photo-actions">
                      <input
                        ref={fileInputRef}
                        id="avatar"
                        name="avatar"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="sr-only"
                        onChange={(ev) => void onPickAvatar(ev)}
                      />
                      <button
                        type="button"
                        className="btn btn-ghost"
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Camera size={15} aria-hidden />
                        <span>
                          {avatarPreview
                            ? isEn
                              ? "Change photo"
                              : "Trocar foto"
                            : isEn
                              ? "Upload photo"
                              : "Enviar foto"}
                        </span>
                      </button>
                      {pendingAvatarDataUrl ? (
                        <span className="v3-profile-unsaved-tag">
                          {isEn
                            ? "Ready to save"
                            : "Pronta para salvar"}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <hr className="v3-profile-rule" />

                <div className="v3-profile-fields">
                  <div className="v3-profile-field">
                    <Label htmlFor="name" className="label mb-2">
                      {isEn ? "Full name" : "Nome completo"}
                    </Label>
                    <input
                      id="name"
                      name="name"
                      required
                      minLength={2}
                      maxLength={80}
                      className="input"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setSavedNotice("");
                      }}
                    />
                  </div>

                  <div className="v3-profile-field">
                    <Label htmlFor="account-email" className="label mb-2">
                      {isEn ? "Account email" : "E-mail da conta"}
                    </Label>
                    <input
                      id="account-email"
                      className="input v3-profile-input--locked"
                      value={savedProfile.email}
                      disabled
                      readOnly
                    />
                  </div>

                  <div className="v3-profile-field-grid">
                    <div className="v3-profile-field">
                      <Label htmlFor="birthDate" className="label mb-2">
                        {isEn ? "Birth date" : "Data de nascimento"}
                        {savedProfile.age != null
                          ? isEn
                            ? ` · ${savedProfile.age} yrs`
                            : ` · ${savedProfile.age} anos`
                          : ""}
                      </Label>
                      <input
                        id="birthDate"
                        name="birthDate"
                        type="date"
                        className="input"
                        value={birthDate}
                        onChange={(e) => {
                          setBirthDate(e.target.value);
                          setSavedNotice("");
                        }}
                      />
                    </div>

                    {!isEn ? (
                      <div className="v3-profile-field">
                        <Label htmlFor="state" className="label mb-2">
                          Estado (UF)
                        </Label>
                        <select
                          id="state"
                          name="state"
                          className="input"
                          value={uf}
                          onChange={(e) => {
                            setUf(e.target.value);
                            setSavedNotice("");
                          }}
                        >
                          <option value="">Selecione</option>
                          {BR_UFS.map((itemUf) => (
                            <option key={itemUf} value={itemUf}>
                              {itemUf}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="v3-profile-field">
                        <Label htmlFor="city" className="label mb-2">
                          City
                        </Label>
                        <input
                          id="city"
                          name="city"
                          className="input"
                          value={city}
                          onChange={(e) => {
                            setCity(e.target.value);
                            setSavedNotice("");
                          }}
                        />
                      </div>
                    )}
                  </div>

                  {!isEn ? (
                    <div className="v3-profile-field">
                      <Label htmlFor="city" className="label mb-2">
                        Cidade
                      </Label>
                      <input
                        id="city"
                        name="city"
                        className="input"
                        placeholder="Ex.: São Paulo"
                        value={city}
                        onChange={(e) => {
                          setCity(e.target.value);
                          setSavedNotice("");
                        }}
                      />
                    </div>
                  ) : null}
                </div>

                {error ? (
                  <p className="v3-profile-feedback v3-profile-feedback--error" role="alert">
                    {error}
                  </p>
                ) : null}
                {savedNotice ? (
                  <p className="v3-profile-feedback v3-profile-feedback--ok" role="status">
                    <Check size={15} aria-hidden />
                    <span>{savedNotice}</span>
                  </p>
                ) : null}

                <div className="v3-profile-form__foot">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving || !hasUnsavedChanges}
                  >
                    {saving
                      ? isEn
                        ? "Saving…"
                        : "Salvando…"
                      : isEn
                        ? "Save changes"
                        : "Salvar alterações"}
                  </button>
                  {hasUnsavedChanges ? (
                    <span className="v3-profile-dirty-note">
                      {isEn ? "You have unsaved changes" : "Você tem alterações não salvas"}
                    </span>
                  ) : null}
                </div>
              </form>
            </section>
          ) : null}

          {activeSection === "estilo" ? (
            <section
              id="profile-panel-estilo"
              role="tabpanel"
              aria-labelledby="profile-tab-estilo"
              className="v3-profile-panel"
            >
              <header className="v3-profile-panel__head">
                <p className="v3-profile-panel__eyebrow">
                  {isEn ? "02 · Style & goals" : "02 · Sobre você & estilo"}
                </p>
                <h2 className="v3-profile-panel__title">
                  {isEn ? "What you’d like to explore" : "O que você busca na colorimetria"}
                </h2>
                <p className="v3-profile-panel__desc">
                  {isEn
                    ? "Share context about your routine, wardrobe, makeup habits, or hair color. Your consultant reads this note to personalize replies in the chat."
                    : "Conte um pouco da sua rotina, estilo, maquiagem ou cabelo atual. Sua consultora lê essa nota para personalizar as dicas no chat."}
                </p>
              </header>

              <form onSubmit={(e) => void handleSave(e)} className="v3-profile-form">
                <div className="v3-profile-field">
                  <div className="v3-profile-label-row">
                    <Label htmlFor="about" className="label">
                      {isEn ? "Your note to the consultant" : "Sua nota para a consultora"}
                    </Label>
                    <span className="v3-profile-counter">
                      {about.length} / 500
                    </span>
                  </div>
                  <textarea
                    id="about"
                    name="about"
                    rows={5}
                    maxLength={500}
                    className="input min-h-[132px] resize-y"
                    placeholder={
                      isEn
                        ? "E.g., I work in a formal office, love neutral tones, and want to pick lipsticks that brighten my face…"
                        : "Ex.: Trabalho em ambiente formal, gosto de peças neutras e quero acertar nos batons e no tom das mechas…"
                    }
                    value={about}
                    onChange={(e) => {
                      setAbout(e.target.value);
                      setSavedNotice("");
                    }}
                  />
                </div>

                <div className="v3-profile-prompts">
                  <span className="v3-profile-prompts__label">
                    {isEn ? "Quick ideas to add:" : "Ideias rápidas para adicionar:"}
                  </span>
                  <div className="v3-profile-prompts__list">
                    {stylePrompts.map((snippet) => (
                      <button
                        key={snippet}
                        type="button"
                        className="v3-profile-prompt-chip"
                        onClick={() => appendPromptSuggestion(snippet)}
                      >
                        + {snippet}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="v3-profile-callout">
                  <strong>
                    {isEn ? "Visible in your private dossier" : "Visível no seu dossiê de atendimento"}
                  </strong>
                  <p>
                    {isEn
                      ? "Your consultant sees your first name, age, city, palette, and this note — never your password or payment details."
                      : "No atendimento individual, a consultora vê seu nome, idade, cidade, cartela e esta nota — nunca sua senha nem dados de pagamento."}
                  </p>
                </div>

                {error ? (
                  <p className="v3-profile-feedback v3-profile-feedback--error" role="alert">
                    {error}
                  </p>
                ) : null}
                {savedNotice ? (
                  <p className="v3-profile-feedback v3-profile-feedback--ok" role="status">
                    <Check size={15} aria-hidden />
                    <span>{savedNotice}</span>
                  </p>
                ) : null}

                <div className="v3-profile-form__foot">
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving || !hasUnsavedChanges}
                  >
                    {saving
                      ? isEn
                        ? "Saving…"
                        : "Salvando…"
                      : isEn
                        ? "Save preferences"
                        : "Salvar preferências"}
                  </button>
                  {hasUnsavedChanges ? (
                    <span className="v3-profile-dirty-note">
                      {isEn ? "You have unsaved changes" : "Você tem alterações não salvas"}
                    </span>
                  ) : null}
                </div>
              </form>
            </section>
          ) : null}

          {activeSection === "pagamentos" ? (
            <section
              id="profile-panel-pagamentos"
              role="tabpanel"
              aria-labelledby="profile-tab-pagamentos"
              className="v3-profile-panel"
            >
              <header className="v3-profile-panel__head">
                <p className="v3-profile-panel__eyebrow">
                  {isEn ? "03 · Billing & receipts" : "03 · Pagamentos & recibos"}
                </p>
                <h2 className="v3-profile-panel__title">
                  {isEn ? "My payments" : "Meus pagamentos"}
                </h2>
                <p className="v3-profile-panel__desc">
                  {isEn
                    ? "Track your one-time orders, resume open checkouts, or jump straight to your unlocked palette."
                    : "Acompanhe seus pagamentos únicos via Stripe, retome cobranças abertas ou abra sua cartela liberada."}
                </p>
              </header>

              <PaymentHistorySection
                orders={orders}
                paymentsOn={paymentsOn}
                locale={locale}
                embedded
              />
            </section>
          ) : null}

          {activeSection === "privacidade" ? (
            <section
              id="profile-panel-privacidade"
              role="tabpanel"
              aria-labelledby="profile-tab-privacidade"
              className="v3-profile-panel"
            >
              <header className="v3-profile-panel__head">
                <p className="v3-profile-panel__eyebrow">
                  {isEn ? "04 · Privacy & photos (LGPD)" : "04 · Privacidade & fotos (LGPD)"}
                </p>
                <h2 className="v3-profile-panel__title">
                  {isEn ? "Your data stays private" : "Seus dados sob seu controle"}
                </h2>
                <p className="v3-profile-panel__desc">
                  {isEn
                    ? "How Glowing stores your portrait photos, protects your identity, and honors deletion requests."
                    : "Como o Glowing armazena suas fotos de análise, protege sua privacidade e atende pedidos de exclusão."}
                </p>
              </header>

              <div className="space-y-5">
                <div className="conta-privacy__count">
                  <Lock size={15} aria-hidden />
                  <span>{photoSummary}</span>
                </div>

                <ul className="v3-profile-privacy-list">
                  <li>
                    <strong>
                      {isEn ? "Private storage only" : "Armazenamento estritamente privado"}
                    </strong>
                    <p>
                      {isEn
                        ? "Portrait photos stay in Glowing’s restricted storage — never published, indexed, or shared publicly."
                        : "Suas fotos ficam em área restrita do Glowing — nunca são publicadas, indexadas nem exibidas a terceiros."}
                    </p>
                  </li>
                  <li>
                    <strong>
                      {isEn ? "Limited access" : "Acesso limitado ao seu atendimento"}
                    </strong>
                    <p>
                      {isEn
                        ? "Only your account and the specialist team assisting your palette reading can view your analysis."
                        : "Apenas a sua conta e a equipe autorizada responsável pela sua avaliação têm acesso ao dossiê."}
                    </p>
                  </li>
                  <li>
                    <strong>
                      {isEn ? "Right to deletion (LGPD)" : "Exclusão garantida (LGPD)"}
                    </strong>
                    <p>
                      {isEn
                        ? "Under Brazil’s LGPD (Law 13.709/2018), you can request full removal of your photos and personal data at any time."
                        : "Conforme a Lei nº 13.709/2018 (LGPD), você pode solicitar a exclusão definitiva das suas fotos e dados pessoais quando quiser."}
                    </p>
                  </li>
                </ul>

                <div className="conta-privacy__actions">
                  <Link href="/dashboard" className="btn btn-primary">
                    {isEn ? "View my palettes" : "Ver minhas cartelas"}
                  </Link>
                  <Link href="/duvidas" className="btn btn-ghost">
                    {isEn ? "Privacy FAQ" : "Dúvidas sobre privacidade"}
                  </Link>
                </div>
              </div>
            </section>
          ) : null}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
