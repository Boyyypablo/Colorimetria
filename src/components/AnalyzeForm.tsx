"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  ShieldCheck,
  Sparkles,
  Sun,
  Upload,
  X,
} from "lucide-react";
import {
  ANALYSIS_SENDING_STAGES_EN,
  ANALYSIS_SENDING_STAGES_PT,
  INTENTION_SUGGESTION_CHIPS,
  INTENTION_SUGGESTION_CHIPS_EN,
  applyIntentionChip,
  classifyCameraFrame,
  type CameraFrameStatus,
} from "@/lib/analysis/analyze-form-helpers";
import {
  ANALYSIS_GOAL_OPTIONS,
  DEFAULT_ANALYSIS_GOALS,
  type AnalysisGoalId,
} from "@/lib/color/goals";
import { PHOTO_QUALITY_TIPS } from "@/lib/color/photo-tips";
import { detectFaceInBrowser } from "@/lib/vision/face/browser";
import { useI18n } from "@/components/i18n/I18nProvider";
import { coverFocusPosition } from "@/lib/vision/face/frame";

const CONTEXTS_PT: Array<{
  id: "casual" | "trabalho" | "noite";
  label: string;
  sub: string;
}> = [
  { id: "casual", label: "Casual", sub: "Dia a dia, compras, passeios" },
  { id: "trabalho", label: "Trabalho", sub: "Reuniões, escritório, apresentações" },
  { id: "noite", label: "Noite", sub: "Eventos, jantares, celebrações" },
];

const CONTEXTS_EN: Array<{
  id: "casual" | "trabalho" | "noite";
  label: string;
  sub: string;
}> = [
  { id: "casual", label: "Casual", sub: "Everyday wear, shopping, outings" },
  { id: "trabalho", label: "Work", sub: "Meetings, office, presentations" },
  { id: "noite", label: "Evening", sub: "Events, dinners, celebrations" },
];

const QUICK_PREP_PILLS_PT = [
  "Frente para janela",
  "Sem filtro",
  "Sem make pesada",
  "Rosto centralizado",
] as const;

const QUICK_PREP_PILLS_EN = [
  "Face a window",
  "No filter",
  "No heavy makeup",
  "Centered face",
] as const;

const INTENTION_MIN = 8;
const INTENTION_MAX = 600;

type FormState = "idle" | "sending" | "error";
type FaceStatus = "idle" | "locating" | "found" | "miss";
type Step = 1 | 2;

export function AnalyzeForm() {
  const router = useRouter();
  const { isEn } = useI18n();
  const searchParams = useSearchParams();
  const orderIdFromUrl = searchParams.get("orderId");
  const fileRef = useRef<HTMLInputElement>(null);
  const dropzoneRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const frameGen = useRef(0);
  const photoUrlRef = useRef<string | null>(null);

  const [step, setStep] = useState<Step>(1);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [objectPosition, setObjectPosition] = useState("50% 40%");
  const [faceStatus, setFaceStatus] = useState<FaceStatus>("idle");
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraOpening, setCameraOpening] = useState(false);
  const [lighting, setLighting] = useState<CameraFrameStatus | null>(null);
  const [warmLightAutoFlagged, setWarmLightAutoFlagged] = useState(false);

  const [intention, setIntention] = useState("");
  const [goals, setGoals] = useState<AnalysisGoalId[]>([...DEFAULT_ANALYSIS_GOALS]);
  const [context, setContext] = useState<"casual" | "trabalho" | "noite" | "">("");
  const [lgpd, setLgpd] = useState(false);
  const [triedStep1Continue, setTriedStep1Continue] = useState(false);
  const [makeupOnPhoto, setMakeupOnPhoto] = useState(false);
  const [dyedHair, setDyedHair] = useState(false);
  const [artificialLight, setArtificialLight] = useState(false);
  const [formState, setFormState] = useState<FormState>("idle");
  const [sendingStage, setSendingStage] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentsOn, setPaymentsOn] = useState(false);
  const [paidOrderId, setPaidOrderId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cfgRes = await fetch("/api/payments/config");
        const cfg = await cfgRes.json();
        if (cancelled) return;
        const enabled = Boolean(cfg.enabled);
        setPaymentsOn(enabled);
        if (!enabled) return;

        if (orderIdFromUrl) {
          const res = await fetch(`/api/payments/${orderIdFromUrl}?sync=1`);
          const data = await res.json();
          if (
            !cancelled &&
            res.ok &&
            (data.order?.sku === "ANALYSIS" || data.order?.sku === "PREMIUM") &&
            data.order?.status === "PAID" &&
            !data.order?.analysisId
          ) {
            setPaidOrderId(data.order.id);
            return;
          }
        }

        const listRes = await fetch("/api/payments");
        const list = await listRes.json();
        const orphan = Array.isArray(list.orders) ? list.orders[0] : null;
        if (!cancelled && orphan?.status === "PAID" && !orphan.analysisId) {
          setPaidOrderId(orphan.id);
        }
      } catch {
        if (!cancelled) setPaymentsOn(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orderIdFromUrl]);

  useEffect(() => {
    return () => {
      if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    };
  }, []);

  // Vincula stream de câmera ao <video> e mede luminosidade + dominante amarelada em tempo real.
  useEffect(() => {
    if (!cameraStream) return;
    const video = videoRef.current;
    if (video) {
      video.srcObject = cameraStream;
      void video.play().catch(() => {});
    }

    const sampleCanvas = document.createElement("canvas");
    sampleCanvas.width = 64;
    sampleCanvas.height = 48;
    const ctx = sampleCanvas.getContext("2d", { willReadFrequently: true });

    const sampleLight = () => {
      const currentVideo = videoRef.current;
      if (!ctx || !currentVideo || currentVideo.readyState < 2) return;
      ctx.drawImage(currentVideo, 0, 0, 64, 48);
      // Amostra a região central onde o rosto fica dentro do guia oval.
      const { data } = ctx.getImageData(16, 8, 32, 32);
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      const pixels = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        sumR += data[i]!;
        sumG += data[i + 1]!;
        sumB += data[i + 2]!;
      }
      const avg =
        pixels > 0
          ? { r: sumR / pixels, g: sumG / pixels, b: sumB / pixels }
          : { r: 128, g: 128, b: 128 };
      setLighting(classifyCameraFrame(avg, isEn ? "en" : "pt"));
    };

    const timer = window.setInterval(sampleLight, 450);

    return () => {
      window.clearInterval(timer);
      for (const track of cameraStream.getTracks()) {
        track.stop();
      }
      if (video) {
        video.srcObject = null;
      }
    };
  }, [cameraStream, isEn]);

  // Avança os marcos visuais enquanto a análise está sendo preparada no servidor.
  useEffect(() => {
    if (formState !== "sending") return;
    const t1 = window.setTimeout(() => setSendingStage(1), 950);
    const t2 = window.setTimeout(() => setSendingStage(2), 2100);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [formState]);

  const trimmedIntention = intention.trim();
  const hasPhotoReady = Boolean(photoFile) && faceStatus !== "locating";
  const canContinueStep1 = hasPhotoReady && lgpd;
  const canSubmit =
    canContinueStep1 &&
    trimmedIntention.length >= INTENTION_MIN &&
    goals.length > 0 &&
    Boolean(context);

  const contexts = isEn ? CONTEXTS_EN : CONTEXTS_PT;
  const suggestionChips = isEn
    ? INTENTION_SUGGESTION_CHIPS_EN
    : INTENTION_SUGGESTION_CHIPS;
  const quickPrepPills = isEn ? QUICK_PREP_PILLS_EN : QUICK_PREP_PILLS_PT;
  const sendingStages = isEn
    ? ANALYSIS_SENDING_STAGES_EN
    : ANALYSIS_SENDING_STAGES_PT;

  async function processSelectedFile(file: File) {
    if (photoUrlRef.current) URL.revokeObjectURL(photoUrlRef.current);
    const url = URL.createObjectURL(file);
    photoUrlRef.current = url;
    setPhotoFile(file);
    setPhotoUrl(url);
    setObjectPosition("50% 40%");
    setFaceStatus("locating");

    const gen = ++frameGen.current;
    try {
      const result = await detectFaceInBrowser(file);
      if (gen !== frameGen.current) return;
      const frame = dropzoneRef.current;
      const pos = coverFocusPosition(
        result.box.x + result.box.width / 2,
        result.box.y + result.box.height * 0.42,
        result.imageWidth,
        result.imageHeight,
        frame?.clientWidth ?? 640,
        frame?.clientHeight ?? 320,
      );
      setObjectPosition(`${pos.x}% ${pos.y}%`);
      setFaceStatus(result.found ? "found" : "miss");
    } catch {
      if (gen !== frameGen.current) return;
      setObjectPosition("50% 40%");
      setFaceStatus("miss");
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setCameraStream(null);
    setLighting(null);
    setCameraError(null);
    await processSelectedFile(file);
  }

  async function openCamera() {
    setCameraError(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== "function"
    ) {
      setCameraError(
        "Câmera ao vivo não está disponível neste navegador. Use o envio de foto abaixo.",
      );
      return;
    }

    setCameraOpening(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      setLighting(null);
      setCameraStream(stream);
    } catch {
      setCameraError(
        "Não foi possível acessar a câmera (permissão negada ou dispositivo indisponível). Você pode enviar uma foto normalmente abaixo.",
      );
    } finally {
      setCameraOpening(false);
    }
  }

  function closeCamera() {
    setCameraStream(null);
    setLighting(null);
  }

  async function captureCameraPhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;

    const capturedWarmCast = Boolean(lighting?.isWarmCast);
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.92),
    );
    closeCamera();
    if (!blob) return;

    if (capturedWarmCast) {
      setArtificialLight(true);
      setWarmLightAutoFlagged(true);
    } else {
      setWarmLightAutoFlagged(false);
    }

    const file = new File([blob], "selfie-camera.jpg", {
      type: "image/jpeg",
    });
    await processSelectedFile(file);
  }

  function goToStep(nextStep: Step) {
    if (nextStep === 2) {
      if (!hasPhotoReady) return;
      if (!lgpd) {
        setTriedStep1Continue(true);
        consentRef.current?.focus();
        consentRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
    }
    setTriedStep1Continue(false);
    closeCamera();
    setStep(nextStep);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  function toggleGoal(id: AnalysisGoalId) {
    setGoals((prev) =>
      prev.includes(id) ? prev.filter((g) => g !== id) : [...prev, id],
    );
  }

  function handleSuggestionChip(chip: string) {
    setIntention((prev) => applyIntentionChip(prev, chip, INTENTION_MAX));
  }

  async function handleSubmit() {
    if (!canSubmit || !photoFile || !context) return;
    setSendingStage(0);
    setFormState("sending");
    setErrorMessage(null);

    const fd = new FormData();
    fd.set("image", photoFile);
    fd.set("biometricConsent", "true");
    fd.set("intention", trimmedIntention);
    fd.set("makeupOnPhoto", makeupOnPhoto ? "true" : "false");
    fd.set("dyedHair", dyedHair ? "true" : "false");
    fd.set("artificialLight", artificialLight ? "true" : "false");
    for (const g of goals) fd.append("goals", g);
    fd.set("context", context);
    if (paidOrderId) fd.set("paymentOrderId", paidOrderId);

    try {
      const res = await fetch("/api/analyses", { method: "POST", body: fd });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        code?: string;
        analysis?: { id: string };
      } | null;
      if (!res.ok || !data?.analysis?.id) {
        setErrorMessage(
          data?.error ||
            `Não foi possível concluir a análise (erro ${res.status}).`,
        );
        setFormState("error");
        if (data?.code === "PAYMENT_REQUIRED") setPaidOrderId(null);
        return;
      }
      router.push(`/analyses/${data.analysis.id}`);
    } catch {
      setErrorMessage("Falha de conexão. Verifique sua internet e tente novamente.");
      setFormState("error");
    }
  }

  if (formState === "sending") {
    return (
      <div className="af-fullscreen" role="status" aria-live="polite">
        <div className="af-spinner" aria-hidden />
        <p className="af-fullscreen__title">
          {isEn ? "Preparing your color reading…" : "Preparando sua leitura de cor…"}
        </p>
        <p className="af-fullscreen__text">
          {isEn
            ? "Your photo stays private and is checked before any charge."
            : "Sua foto fica privada e passa pela conferência antes de qualquer cobrança."}
        </p>
        <ol className="af-sending-stages">
          {sendingStages.map((stage, idx) => {
            const state =
              idx < sendingStage
                ? "done"
                : idx === sendingStage
                  ? "active"
                  : "pending";
            return (
              <li
                key={stage}
                className={`af-sending-stages__item af-sending-stages__item--${state}`}
              >
                <span className="af-sending-stages__dot" aria-hidden>
                  {state === "done" ? <Check size={12} /> : idx + 1}
                </span>
                <span>{stage}</span>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  if (formState === "error") {
    return (
      <div className="af-fullscreen">
        <p className="af-fullscreen__title">{isEn ? "Something went wrong." : "Algo deu errado."}</p>
        <p className="af-fullscreen__text">
          {errorMessage ||
            "Não foi possível enviar sua análise. Verifique sua conexão e tente novamente."}
        </p>
        <button
          type="button"
          className="af-fullscreen__btn"
          onClick={() => setFormState("idle")}
        >
          {isEn ? "Try again" : "Tentar novamente"}
        </button>
      </div>
    );
  }

  return (
    <div className="af-shell">
      <div className="af-intro">
        <p className="af-eyebrow">{isEn ? "Personal color reading" : "Análise de cor pessoal"}</p>
        <h1 className="af-title">
          {isEn ? "Let’s discover" : "Vamos descobrir"}
          <br />
          <em>{isEn ? "your palette." : "sua paleta."}</em>
        </h1>
        <p className="af-lede">
          {isEn ? "Send your photo at no charge and tell us what you want to work on. We check photo quality first — you only unlock your palette afterward." : "Envie sua foto gratuitamente e conte o que quer trabalhar. Conferimos a qualidade da foto primeiro — você só decide liberar a cartela depois."}
        </p>
      </div>

      {/* Indicador de progresso em 2 etapas */}
      <nav className="af-stepper" aria-label="Etapas da análise">
        <button
          type="button"
          className={`af-stepper__item${step === 1 ? " af-stepper__item--active" : ""}${step > 1 ? " af-stepper__item--done" : ""}`}
          onClick={() => goToStep(1)}
          aria-current={step === 1 ? "step" : undefined}
        >
          <span className="af-stepper__num">
            {step > 1 ? <Check size={13} aria-hidden /> : "01"}
          </span>
          <span className="af-stepper__copy">
            <span className="af-stepper__title">{isEn ? "Photo & consent" : "Foto e consentimento"}</span>
            <span className="af-stepper__sub">{isEn ? "Upload or guided camera" : "Upload ou câmera guiada"}</span>
          </span>
        </button>

        <span className="af-stepper__line" aria-hidden />

        <button
          type="button"
          className={`af-stepper__item${step === 2 ? " af-stepper__item--active" : ""}`}
          disabled={!canContinueStep1}
          onClick={() => goToStep(2)}
          aria-current={step === 2 ? "step" : undefined}
        >
          <span className="af-stepper__num">02</span>
          <span className="af-stepper__copy">
            <span className="af-stepper__title">{isEn ? "Goals & context" : "Objetivos e contexto"}</span>
            <span className="af-stepper__sub">{isEn ? "Intention, focus & occasion" : "Intenção, áreas e ocasião"}</span>
          </span>
        </button>
      </nav>

      {paymentsOn && paidOrderId ? (
        <div className="pay-box pay-box--ok" role="status">
          <p className="pay-box__eyebrow">Crédito disponível</p>
          <p className="pay-box__title">Análise já paga — envie a foto</p>
          <p className="pay-box__hint">
            Este pagamento ainda não foi usado. Se a foto for aprovada, o
            crédito é aplicado na hora.
          </p>
        </div>
      ) : null}

      {step === 1 ? (
        <>
          <AfSection
            number="01"
            title={isEn ? "Your photo" : "Sua foto"}
            subtitle={isEn ? "Natural light from the front makes all the difference" : "Luz natural de frente faz toda a diferença"}
          >
            <ul
              className="af-prep-pills"
              aria-label={isEn ? "Quick photo checklist" : "Checklist rápido da foto"}
            >
              {quickPrepPills.map((pill) => (
                <li key={pill} className="af-prep-pills__item">
                  <Check size={12} aria-hidden />
                  <span>{pill}</span>
                </li>
              ))}
            </ul>

            <details className="af-photo-guide af-photo-guide--collapsible">
              <summary className="af-photo-guide__summary">
                <span>
                  <strong className="af-photo-guide__label">{isEn ? "Why lighting matters" : "Por que a luz importa"}</strong>
                  <span className="af-photo-guide__summary-hint">
                    {isEn ? "4 quick notes so yellow bulbs don’t skew your undertone" : "4 cuidados para a luz amarela não enganar o seu subtom"}
                  </span>
                </span>
                <ChevronDown size={16} className="af-photo-guide__chev" aria-hidden />
              </summary>
              <ul className="af-photo-guide__list">
                {PHOTO_QUALITY_TIPS.map((tip) => (
                  <li key={tip.id}>
                    <strong>{tip.label}</strong>
                    <span>{tip.detail}</span>
                  </li>
                ))}
              </ul>
            </details>

            <div className="af-capture-modes" role="group" aria-label={isEn ? "Photo upload mode" : "Modo de envio da foto"}>
              <button
                type="button"
                className={`af-capture-modes__btn${!cameraStream ? " af-capture-modes__btn--on" : ""}`}
                onClick={() => {
                  closeCamera();
                  fileRef.current?.click();
                }}
              >
                <Upload size={15} aria-hidden />
                <span>{photoUrl ? (isEn ? "Change file" : "Trocar arquivo") : isEn ? "Choose file" : "Escolher arquivo"}</span>
              </button>
              <button
                type="button"
                className={`af-capture-modes__btn${cameraStream ? " af-capture-modes__btn--on" : ""}`}
                disabled={cameraOpening}
                onClick={() => {
                  if (cameraStream) {
                    closeCamera();
                  } else {
                    void openCamera();
                  }
                }}
              >
                <Camera size={15} aria-hidden />
                <span>
                  {cameraOpening
                    ? isEn
                      ? "Opening camera…"
                      : "Abrindo câmera…"
                    : cameraStream
                      ? isEn
                        ? "Close camera"
                        : "Fechar câmera"
                      : isEn
                        ? "Take photo with camera"
                        : "Tirar foto com câmera"}
                </span>
              </button>
            </div>

            {cameraError ? (
              <p className="af-camera-note" role="status">
                {cameraError}
              </p>
            ) : null}

            {cameraStream ? (
              <div className="af-camera" aria-label={isEn ? "Live camera with face guide" : "Câmera ao vivo com guia de rosto"}>
                <div className="af-camera__viewport">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="af-camera__video"
                  />
                  <div className="af-camera__overlay" aria-hidden>
                    <div
                      className={`af-camera__oval${
                        lighting?.level === "ok"
                          ? " af-camera__oval--ok"
                          : lighting
                            ? " af-camera__oval--warn"
                            : ""
                      }`}
                    />
                  </div>
                  <div
                    className={`af-camera__light af-camera__light--${lighting?.level ?? "ok"}`}
                    role="status"
                  >
                    <Sun size={14} aria-hidden />
                    <span>
                      {lighting?.label ||
                        (isEn ? "Checking lighting…" : "Medindo iluminação…")}
                    </span>
                  </div>
                </div>
                <p className="af-camera__guide-text">
                  {isEn
                    ? "Center your face inside the oval facing a window with indirect daylight."
                    : "Centralize o rosto dentro da moldura oval olhando de frente para uma janela."}
                </p>
                <div className="af-camera__actions">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void captureCameraPhoto()}
                  >
                    <Camera size={15} aria-hidden />
                    {isEn ? "Capture photo" : "Capturar foto"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={closeCamera}
                  >
                    <X size={15} aria-hidden />
                    {isEn ? "Cancel" : "Cancelar"}
                  </button>
                </div>
              </div>
            ) : (
              <div
                ref={dropzoneRef}
                className={`af-dropzone ${photoUrl ? "af-dropzone--filled" : ""}`}
                role="button"
                tabIndex={0}
                onClick={() => fileRef.current?.click()}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    fileRef.current?.click();
                  }
                }}
              >
                {photoUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={photoUrl}
                      alt={isEn ? "Preview of uploaded photo" : "Prévia da foto enviada"}
                      className="af-dropzone__preview"
                      style={{ objectPosition }}
                    />
                    <div className="af-dropzone__swap">{isEn ? "Change photo" : "Trocar foto"}</div>
                  </>
                ) : (
                  <div className="af-dropzone__placeholder">
                    <div className="af-dropzone__icon">◎</div>
                    <p className="af-dropzone__placeholder-title">{isEn ? "Upload photo" : "Enviar foto"}</p>
                    <p className="af-dropzone__placeholder-hint">
                      {isEn ? "Click to choose · JPG or PNG · up to 8 MB" : "Clique para escolher · JPG ou PNG · até 8 MB"}
                    </p>
                  </div>
                )}
              </div>
            )}

            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="af-dropzone__input"
              onChange={handleFile}
              aria-label={isEn ? "Face photo" : "Foto do rosto"}
            />

            {faceStatus === "locating" ? (
              <p className="af-auto-check af-auto-check--pending" role="status">
                {isEn
                  ? "Checking framing and face alignment…"
                  : "Conferindo a luz e o enquadramento da foto…"}
              </p>
            ) : null}
            {faceStatus === "found" ? (
              <p className="af-auto-check af-auto-check--ok" role="status">
                {isEn
                  ? "Photo looks ready — face centered. We’ll verify light and sharpness before any charge."
                  : "Foto ok para seguir — localizamos o rosto. A luz e a nitidez serão conferidas antes de liberar sua cartela."}
              </p>
            ) : null}
            {faceStatus === "miss" ? (
              <p className="af-auto-check af-auto-check--warn" role="status">
                {isEn
                  ? "Heads up: we couldn’t clearly locate your face. A front-facing selfie in daylight gives a much cleaner reading."
                  : "Atenção: não localizamos bem o rosto. Prefira uma selfie frontal com boa luz — a leitura pode ficar provisória."}
              </p>
            ) : null}

            <div className="af-bias">
              <div className="af-bias__head">
                <p className="af-bias__label">
                  {isEn
                    ? "Quick photo context (optional)"
                    : "Anamnese rápida da foto (opcional)"}
                </p>
                <p className="af-bias__hint">
                  {isEn
                    ? "Telling us about makeup, dyed hair, or indoor bulbs helps prevent false seasons and briefs your specialist."
                    : "Sinalizar maquiagem, cabelo tingido ou lâmpada interna evita leituras distorcidas e orienta sua consultora."}
                </p>
              </div>
              {warmLightAutoFlagged ? (
                <p className="af-bias__auto-note" role="status">
                  {isEn
                    ? "We noticed warm indoor light during capture and pre-checked artificial lighting below (you can adjust it)."
                    : "Detectamos luz interna amarelada na captura e pré-marcamos luz artificial abaixo (você pode ajustar)."}
                </p>
              ) : null}
              <div className="af-bias__grid">
                <label className={`af-bias__card${makeupOnPhoto ? " af-bias__card--on" : ""}`}>
                  <input
                    type="checkbox"
                    className="af-native-checkbox"
                    checked={makeupOnPhoto}
                    onChange={(e) => setMakeupOnPhoto(e.target.checked)}
                  />
                  <span>
                    <strong>{isEn ? "Wearing makeup" : "Estou maquiada"}</strong>
                    <small>
                      {isEn
                        ? "Foundation, blush, or lipstick in this photo"
                        : "Base, blush ou batom nesta foto"}
                    </small>
                  </span>
                </label>
                <label className={`af-bias__card${dyedHair ? " af-bias__card--on" : ""}`}>
                  <input
                    type="checkbox"
                    className="af-native-checkbox"
                    checked={dyedHair}
                    onChange={(e) => setDyedHair(e.target.checked)}
                  />
                  <span>
                    <strong>{isEn ? "Dyed hair" : "Cabelo tingido"}</strong>
                    <small>
                      {isEn
                        ? "Color differs from my natural root"
                        : "Tom diferente da cor natural da raiz"}
                    </small>
                  </span>
                </label>
                <label className={`af-bias__card${artificialLight ? " af-bias__card--on" : ""}`}>
                  <input
                    type="checkbox"
                    className="af-native-checkbox"
                    checked={artificialLight}
                    onChange={(e) => {
                      setArtificialLight(e.target.checked);
                      if (!e.target.checked) setWarmLightAutoFlagged(false);
                    }}
                  />
                  <span>
                    <strong>{isEn ? "Indoor / artificial light" : "Luz artificial"}</strong>
                    <small>
                      {isEn
                        ? "Lamp or overhead light instead of window light"
                        : "Lâmpada ou teto em vez de luz de janela"}
                    </small>
                  </span>
                </label>
              </div>
            </div>

            <div
              className={`af-consent af-consent--inline${triedStep1Continue && !lgpd ? " af-consent--invalid" : ""}${lgpd ? " af-consent--checked" : ""}`}
              aria-invalid={triedStep1Continue && !lgpd}
            >
              <div className="af-consent__badges" aria-hidden>
                <span>
                  <ShieldCheck size={13} />
                  {isEn ? "Private photo" : "Foto privada"}
                </span>
                <span>{isEn ? "Never published" : "Nunca publicada"}</span>
                <span>{isEn ? "Delete anytime" : "Exclua quando quiser"}</span>
              </div>
              <label className="af-consent__row">
                <input
                  ref={consentRef}
                  type="checkbox"
                  className="af-native-checkbox"
                  checked={lgpd}
                  required
                  aria-required="true"
                  aria-describedby="af-lgpd-alert"
                  onChange={(e) => {
                    setLgpd(e.target.checked);
                    if (e.target.checked) setTriedStep1Continue(false);
                  }}
                />
                <div>
                  <p className="af-consent__title">
                    {isEn ? "I consent to the private use of my photo for my personal color analysis." : "Consinto com o uso privado da minha foto para análise de colorimetria pessoal (LGPD)."}{" "}
                    <span className="af-consent__required" aria-hidden>
                      *
                    </span>
                  </p>
                  <p className="af-consent__hint">
                    {isEn ? "Used exclusively for this color analysis, restricted to our specialist team. You can request deletion at any time." : "Uso exclusivo desta análise, acesso restrito à equipe de validação, conforme a Lei nº 13.709/2018. Você pode pedir exclusão a qualquer momento."}
                  </p>
                </div>
              </label>
              {triedStep1Continue && !lgpd ? (
                <p id="af-lgpd-alert" className="af-consent__alert" role="alert">
                  {isEn
                    ? "Please check the privacy consent box above to continue."
                    : "Marque o consentimento de privacidade acima para avançar."}
                </p>
              ) : (
                <p id="af-lgpd-alert" className="sr-only">
                  {lgpd
                    ? isEn
                      ? "Privacy consent accepted."
                      : "Consentimento LGPD aceito."
                    : isEn
                      ? "Privacy consent required before continuing."
                      : "Consentimento LGPD necessário para avançar."}
                </p>
              )}
            </div>
          </AfSection>

          <div className="af-submit af-step-actions">
            <button
              type="button"
              className="af-submit__btn"
              disabled={!hasPhotoReady}
              onClick={() => goToStep(2)}
            >
              <span>{isEn ? "Continue to goals" : "Continuar para objetivos"}</span>
              <ArrowRight size={16} aria-hidden />
            </button>
            {!canContinueStep1 && (
              <p className="af-submit__hint">
                {!photoFile
                  ? isEn
                    ? "Upload or capture your photo to continue."
                    : "Envie ou capture sua foto para avançar."
                  : isEn
                    ? "Check the private photo consent above to continue."
                    : "Confirme o consentimento privado acima para avançar."}
              </p>
            )}
          </div>
        </>
      ) : (
        <>
          {photoUrl ? (
            <div className="af-photo-summary">
              <div className="af-photo-summary__left">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photoUrl}
                  alt="Foto selecionada"
                  className="af-photo-summary__thumb"
                  style={{ objectPosition }}
                />
                <div>
                  <p className="af-photo-summary__title">{isEn ? "Photo ready from step 01" : "Foto pronta no passo 01"}</p>
                  <p className="af-photo-summary__sub">
                    {isEn
                      ? "Private consent confirmed · go back anytime to swap your photo."
                      : "Consentimento LGPD confirmado · você pode voltar se quiser trocar."}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="af-photo-summary__back"
                onClick={() => goToStep(1)}
              >
                <ArrowLeft size={14} aria-hidden />
                {isEn ? "Change photo" : "Alterar foto"}
              </button>
            </div>
          ) : null}

          <AfSection
            number="02"
            title={isEn ? "What would you like to work on?" : "O que você quer trabalhar?"}
            subtitle={isEn ? "Pick a quick suggestion or write in your own words" : "Escolha uma sugestão rápida ou escreva em suas palavras"}
          >
            <div className="af-suggestions" aria-label={isEn ? "Quick intention suggestions" : "Sugestões rápidas de intenção"}>
              <p className="af-suggestions__label">
                <Sparkles size={13} aria-hidden />
                {isEn ? "Tap to fill or combine:" : "Toque para preencher ou complementar:"}
              </p>
              <div className="af-chips">
                {suggestionChips.map((chip) => {
                  const included = trimmedIntention
                    .toLowerCase()
                    .includes(chip.toLowerCase());
                  return (
                    <button
                      key={chip}
                      type="button"
                      className={`af-chip af-chip--suggestion${included ? " af-chip--active" : ""}`}
                      aria-pressed={included}
                      onClick={() => handleSuggestionChip(chip)}
                    >
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            <textarea
              className="af-textarea"
              value={intention}
              onChange={(e) =>
                setIntention(e.target.value.slice(0, INTENTION_MAX))
              }
              minLength={INTENTION_MIN}
              maxLength={INTENTION_MAX}
              placeholder={
                isEn
                  ? "E.g. I want to understand why some shades wash me out and how to wear more color day to day…"
                  : "Ex: Quero entender por que certas cores me deixam apagada e como usar mais cor no meu dia a dia sem parecer exagerada..."
              }
            />
            <p className="af-textarea__counter">
              {intention.length} / {INTENTION_MAX}
            </p>
          </AfSection>

          <AfSection
            number="03"
            title={isEn ? "Focus areas" : "Áreas de foco"}
            subtitle={isEn ? "Select one or more" : "Selecione uma ou mais"}
          >
            <div className="af-chips">
              {ANALYSIS_GOAL_OPTIONS.map((opt) => {
                const active = goals.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    title={opt.hint}
                    onClick={() => toggleGoal(opt.id)}
                    className={`af-chip ${active ? "af-chip--active" : ""}`}
                    aria-pressed={active}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </AfSection>

          <AfSection
            number="04"
            title={isEn ? "Main occasion" : "Contexto principal"}
            subtitle={isEn ? "What context to prioritize" : "Para qual ocasião analisar"}
          >
            <div className="af-context-grid">
              {contexts.map((ctx) => {
                const active = context === ctx.id;
                return (
                  <button
                    key={ctx.id}
                    type="button"
                    onClick={() => setContext(ctx.id)}
                    className={`af-context-card ${active ? "af-context-card--active" : ""}`}
                    aria-pressed={active}
                  >
                    <p className="af-context-card__label">{ctx.label}</p>
                    <p className="af-context-card__sub">{ctx.sub}</p>
                  </button>
                );
              })}
            </div>
          </AfSection>

          {errorMessage && <p className="af-error-banner">{errorMessage}</p>}

          <div className="af-submit af-step-actions">
            <div className="af-step-actions__row">
              <button
                type="button"
                className="af-step-back"
                onClick={() => goToStep(1)}
              >
                <ArrowLeft size={15} aria-hidden />
                <span>{isEn ? "Back" : "Voltar"}</span>
              </button>
              <button
                type="button"
                className="af-submit__btn"
                disabled={!canSubmit}
                onClick={handleSubmit}
              >
                {isEn ? "Check photo & generate reading" : "Validar foto e gerar leitura"}
              </button>
            </div>
            {!canSubmit && (
              <p className="af-submit__hint">
                {isEn
                  ? "Share your intention (or tap a suggestion), pick at least one focus area, and choose an occasion."
                  : "Informe sua intenção (ou toque em uma sugestão), escolha ao menos uma área e o contexto principal."}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AfSection({
  number,
  title,
  subtitle,
  children,
}: {
  number: string;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="af-section">
      <div className="af-section__head">
        <span className="af-section__number">{number}</span>
        <div>
          <h2 className="af-section__title">{title}</h2>
          <p className="af-section__subtitle">{subtitle}</p>
        </div>
      </div>
      {children}
    </section>
  );
}
