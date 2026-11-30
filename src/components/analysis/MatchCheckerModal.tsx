"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Camera,
  CheckCircle2,
  MessageCircleHeart,
  RefreshCw,
  Sparkles,
  Upload,
  X,
} from "lucide-react";
import { useI18n } from "@/components/i18n/I18nProvider";
import {
  computeSampleRadius,
  detectExtremeLighting,
  evaluateColorMatch,
  sampleDiskFromRgba,
  type DiskSampleResult,
  type MatchCategory,
  type MatchEvaluationResult,
  type PaletteCandidate,
} from "@/lib/color/match-checker";

type Props = {
  open: boolean;
  onClose: () => void;
  useColors: PaletteCandidate[];
  lipstickColors: PaletteCandidate[];
  avoidColors: string[];
  onAskConsultant?: () => void;
};

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_WORK_SIDE = 1600;
const ACCEPTED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

type WorkImage = {
  previewUrl: string;
  width: number;
  height: number;
  rgba: Uint8ClampedArray;
  poorLighting: boolean;
};

type Point = { x: number; y: number };

async function decodeToWorkImage(file: File): Promise<WorkImage> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error("FILE_TOO_LARGE");
  }
  if (file.type && !ACCEPTED_TYPES.has(file.type.toLowerCase())) {
    throw new Error("UNSUPPORTED_TYPE");
  }

  const objectUrl = URL.createObjectURL(file);
  let sourceWidth = 0;
  let sourceHeight = 0;
  let drawSource: CanvasImageSource | null = null;
  let bitmapToClose: ImageBitmap | null = null;

  try {
    if (typeof createImageBitmap === "function") {
      try {
        const bitmap = await createImageBitmap(file, {
          imageOrientation: "from-image",
        });
        bitmapToClose = bitmap;
        drawSource = bitmap;
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
      } catch {
        drawSource = null;
      }
    }

    if (!drawSource) {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("DECODE_ERROR"));
        el.src = objectUrl;
      });
      drawSource = img;
      sourceWidth = img.naturalWidth;
      sourceHeight = img.naturalHeight;
    }

    if (sourceWidth < 16 || sourceHeight < 16) {
      throw new Error("TOO_SMALL");
    }

    const scale = Math.min(1, MAX_WORK_SIDE / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(16, Math.round(sourceWidth * scale));
    const height = Math.max(16, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", {
      willReadFrequently: true,
      colorSpace: "srgb",
    });
    if (!ctx) {
      throw new Error("NO_CANVAS");
    }
    ctx.drawImage(drawSource, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const { poorLighting } = detectExtremeLighting({
      data: imageData.data,
      width,
      height,
    });

    const previewBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("BLOB_FAIL"))),
        "image/jpeg",
        0.92,
      );
    });
    const previewUrl = URL.createObjectURL(previewBlob);

    return {
      previewUrl,
      width,
      height,
      rgba: imageData.data,
      poorLighting,
    };
  } finally {
    if (bitmapToClose) bitmapToClose.close();
    URL.revokeObjectURL(objectUrl);
  }
}

/** Calcula o retângulo real ocupado pela imagem dentro de um elemento `object-fit: contain`. */
function getContainedRect(
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number,
) {
  const containerRatio = containerWidth / containerHeight;
  const imageRatio = imageWidth / imageHeight;
  if (imageRatio > containerRatio) {
    const renderedW = containerWidth;
    const renderedH = containerWidth / imageRatio;
    return {
      left: 0,
      top: (containerHeight - renderedH) / 2,
      width: renderedW,
      height: renderedH,
    };
  }
  const renderedH = containerHeight;
  const renderedW = containerHeight * imageRatio;
  return {
    left: (containerWidth - renderedW) / 2,
    top: 0,
    width: renderedW,
    height: renderedH,
  };
}

export function MatchCheckerModal({
  open,
  onClose,
  useColors,
  lipstickColors,
  avoidColors,
  onAskConsultant,
}: Props) {
  const { isEn } = useI18n();
  const [category, setCategory] = useState<MatchCategory>("clothing");
  const [step, setStep] = useState<"start" | "camera" | "pick" | "result">(
    "start",
  );
  const [workImage, setWorkImage] = useState<WorkImage | null>(null);
  const [point, setPoint] = useState<Point | null>(null);
  const [sample, setSample] = useState<DiskSampleResult | null>(null);
  const [result, setResult] = useState<MatchEvaluationResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [stageSize, setStageSize] = useState<{
    width: number;
    height: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const resultHeadingRef = useRef<HTMLHeadingElement | null>(null);

  const hasPaletteColors = useMemo(() => {
    const avoidSet = new Set(avoidColors.map((c) => c.trim().toUpperCase()));
    return useColors.some(
      (c) => c.hex && !avoidSet.has(c.hex.trim().toUpperCase()),
    );
  }, [useColors, avoidColors]);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const resetSession = useCallback(() => {
    stopCamera();
    setWorkImage((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setPoint(null);
    setSample(null);
    setResult(null);
    setErrorMsg(null);
    setCameraError(null);
    setStep("start");
  }, [stopCamera]);

  const handleClose = useCallback(() => {
    resetSession();
    onClose();
  }, [resetSession, onClose]);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      titleRef.current?.focus();
    });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, handleClose]);

  useEffect(() => {
    if (step === "result") {
      const raf = window.requestAnimationFrame(() => {
        resultHeadingRef.current?.focus();
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [step]);

  useEffect(() => {
    if (step !== "pick") return;
    const node = stageRef.current;
    if (!node) return;
    const syncSize = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    syncSize();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", syncSize);
      return () => window.removeEventListener("resize", syncSize);
    }
    const observer = new ResizeObserver(syncSize);
    observer.observe(node);
    return () => observer.disconnect();
  }, [step, workImage]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const applySampleAt = useCallback(
    (img: WorkImage, nextPoint: Point) => {
      const clampedX = Math.max(0, Math.min(img.width - 1, Math.round(nextPoint.x)));
      const clampedY = Math.max(0, Math.min(img.height - 1, Math.round(nextPoint.y)));
      const p = { x: clampedX, y: clampedY };
      setPoint(p);
      const sampled = sampleDiskFromRgba({
        data: img.rgba,
        width: img.width,
        height: img.height,
        cx: p.x,
        cy: p.y,
      });
      setSample(sampled);
    },
    [],
  );

  // Atualiza lente ampliada 88×88 quando o ponto muda
  useEffect(() => {
    if (step !== "pick" || !workImage || !point || !loupeCanvasRef.current) {
      return;
    }
    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = 88;
    const radius = computeSampleRadius(workImage.width, workImage.height);
    const cropHalf = Math.max(12, Math.round(radius * 1.9));

    const patchW = cropHalf * 2 + 1;
    const patchH = cropHalf * 2 + 1;
    const tmp = document.createElement("canvas");
    tmp.width = patchW;
    tmp.height = patchH;
    const tmpCtx = tmp.getContext("2d");
    if (!tmpCtx) return;

    const patchData = tmpCtx.createImageData(patchW, patchH);
    for (let dy = -cropHalf; dy <= cropHalf; dy += 1) {
      const sy = point.y + dy;
      for (let dx = -cropHalf; dx <= cropHalf; dx += 1) {
        const sx = point.x + dx;
        const dstIdx = ((dy + cropHalf) * patchW + (dx + cropHalf)) * 4;
        if (sx >= 0 && sy >= 0 && sx < workImage.width && sy < workImage.height) {
          const srcIdx = (sy * workImage.width + sx) * 4;
          patchData.data[dstIdx] = workImage.rgba[srcIdx] ?? 245;
          patchData.data[dstIdx + 1] = workImage.rgba[srcIdx + 1] ?? 240;
          patchData.data[dstIdx + 2] = workImage.rgba[srcIdx + 2] ?? 232;
          patchData.data[dstIdx + 3] = workImage.rgba[srcIdx + 3] ?? 255;
        } else {
          patchData.data[dstIdx] = 237;
          patchData.data[dstIdx + 1] = 230;
          patchData.data[dstIdx + 2] = 216;
          patchData.data[dstIdx + 3] = 255;
        }
      }
    }
    tmpCtx.putImageData(patchData, 0, 0);

    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, 0, 0, size, size);

    // Retículo central na lupa
    const center = size / 2;
    const ringRadius = Math.max(6, Math.round((radius / cropHalf) * (size / 2)));
    ctx.beginPath();
    ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(center, center, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = "#1a1208";
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [step, workImage, point]);

  if (!open) return null;

  async function loadFile(file: File) {
    setLoadingPhoto(true);
    setErrorMsg(null);
    setCameraError(null);
    try {
      const decoded = await decodeToWorkImage(file);
      stopCamera();
      setWorkImage((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return decoded;
      });
      setResult(null);
      setPoint(null);
      setSample(null);
      setStep("pick");
    } catch {
      setErrorMsg(
        isEn
          ? "Could not open this photo. Choose a JPG, PNG, or WebP image up to 15 MB."
          : "Não conseguimos abrir essa foto. Escolha uma imagem JPG, PNG ou WebP de até 15 MB.",
      );
    } finally {
      setLoadingPhoto(false);
    }
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    void loadFile(file);
  }

  async function openCamera() {
    setCameraError(null);
    setErrorMsg(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        isEn
          ? "Camera did not open. You can pick a photo from your gallery."
          : "A câmera não abriu. Você pode escolher uma foto da galeria.",
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      streamRef.current = stream;
      setStep("camera");
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      stopCamera();
      setCameraError(
        isEn
          ? "Camera did not open. You can pick a photo from your gallery."
          : "A câmera não abriu. Você pode escolher uma foto da galeria.",
      );
    }
  }

  function captureFromCamera() {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const scale = Math.min(
      1,
      MAX_WORK_SIDE / Math.max(video.videoWidth, video.videoHeight),
    );
    const width = Math.max(16, Math.round(video.videoWidth * scale));
    const height = Math.max(16, Math.round(video.videoHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", {
      willReadFrequently: true,
      colorSpace: "srgb",
    });
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const { poorLighting } = detectExtremeLighting({
      data: imageData.data,
      width,
      height,
    });

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        stopCamera();
        setWorkImage((prev) => {
          if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
          return {
            previewUrl,
            width,
            height,
            rgba: imageData.data,
            poorLighting,
          };
        });
        setResult(null);
        setPoint(null);
        setSample(null);
        setStep("pick");
      },
      "image/jpeg",
      0.92,
    );
  }

  function pickAtClientCoords(clientX: number, clientY: number) {
    if (!workImage || !stageRef.current) return;
    const rect = stageRef.current.getBoundingClientRect();
    const contained = getContainedRect(
      rect.width,
      rect.height,
      workImage.width,
      workImage.height,
    );
    const relX = clientX - rect.left - contained.left;
    const relY = clientY - rect.top - contained.top;
    // Ignora toques fora da imagem real (barras laterais/horizontais)
    if (
      relX < 0 ||
      relY < 0 ||
      relX > contained.width ||
      relY > contained.height
    ) {
      return;
    }
    const imgX = (relX / contained.width) * workImage.width;
    const imgY = (relY / contained.height) * workImage.height;
    applySampleAt(workImage, { x: imgX, y: imgY });
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
    pickAtClientCoords(event.clientX, event.clientY);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    pickAtClientCoords(event.clientX, event.clientY);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (dragging) {
      setDragging(false);
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    }
  }

  function nudgePoint(dx: number, dy: number) {
    if (!workImage) return;
    const base = point ?? {
      x: Math.round(workImage.width / 2),
      y: Math.round(workImage.height / 2),
    };
    applySampleAt(workImage, { x: base.x + dx, y: base.y + dy });
  }

  function handleStageKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (!workImage) return;
    const delta = event.shiftKey ? 5 : 1;
    switch (event.key) {
      case "ArrowUp":
        event.preventDefault();
        nudgePoint(0, -delta);
        break;
      case "ArrowDown":
        event.preventDefault();
        nudgePoint(0, delta);
        break;
      case "ArrowLeft":
        event.preventDefault();
        nudgePoint(-delta, 0);
        break;
      case "ArrowRight":
        event.preventDefault();
        nudgePoint(delta, 0);
        break;
    }
  }

  function handleCompare() {
    if (!sample || !sample.ok) return;
    const evaluated = evaluateColorMatch({
      sampledLab: sample.lab,
      sampledHex: sample.hex,
      category,
      useColors,
      lipstickColors,
      avoidColors,
    });
    setResult(evaluated);
    setStep("result");
  }

  // Posição do retículo dentro da imagem contida (derivada de estado reativo, sem ler ref no render)
  const reticleOverlay = (() => {
    if (!workImage || !point || !stageSize) return null;
    if (!stageSize.width || !stageSize.height) return null;
    const contained = getContainedRect(
      stageSize.width,
      stageSize.height,
      workImage.width,
      workImage.height,
    );
    const leftPx = contained.left + (point.x / workImage.width) * contained.width;
    const topPx = contained.top + (point.y / workImage.height) * contained.height;
    const radiusImg = computeSampleRadius(workImage.width, workImage.height);
    const radiusPx = Math.max(
      8,
      (radiusImg / workImage.width) * contained.width,
    );
    const loupeCorner =
      point.x < workImage.width / 2
        ? point.y < workImage.height / 2
          ? "bottom-right"
          : "top-right"
        : point.y < workImage.height / 2
          ? "bottom-left"
          : "top-left";
    return { leftPx, topPx, radiusPx, loupeCorner };
  })();

  return (
    <div
      className="p2-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        className="p2-modal p2-modal--matcher"
        role="dialog"
        aria-modal="true"
        aria-labelledby="matcher-modal-title"
      >
        <header className="p2-modal__head">
          <div>
            <h2
              id="matcher-modal-title"
              ref={titleRef}
              tabIndex={-1}
              className="p2-modal__title font-display"
            >
              {isEn ? "Does it match my palette?" : "Combina comigo?"}
            </h2>
            <p className="p2-modal__sub">
              {isEn ? "Compare the tone of a garment or lipstick with your palette." : "Compare a cor de uma roupa ou de um batom com a sua cartela."}
            </p>
          </div>
          <button
            type="button"
            className="p2-modal__close"
            onClick={handleClose}
            aria-label={isEn ? "Close color checker" : "Fechar verificador de cor"}
          >
            <X size={18} aria-hidden />
            <span>{isEn ? "Close" : "Fechar"}</span>
          </button>
        </header>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          onChange={handleFileChange}
        />

        {!hasPaletteColors ? (
          <div className="p2-matcher__empty">
            <p>{isEn ? "Color matching becomes available once your palette tones are ready." : "A comparação fica disponível quando sua cartela tiver cores."}</p>
          </div>
        ) : step === "start" ? (
          <div className="p2-matcher__start">
            <div
              className="p2-matcher__categories"
              role="radiogroup"
              aria-label={isEn ? "What do you want to compare?" : "O que você quer comparar?"}
            >
              <button
                type="button"
                role="radio"
                aria-checked={category === "clothing"}
                className={`p2-matcher__cat-btn${category === "clothing" ? " p2-matcher__cat-btn--on" : ""}`}
                onClick={() => setCategory("clothing")}
              >
                {isEn ? "Garment" : "Roupa"}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={category === "lipstick"}
                className={`p2-matcher__cat-btn${category === "lipstick" ? " p2-matcher__cat-btn--on" : ""}`}
                onClick={() => setCategory("lipstick")}
              >
                {isEn ? "Lipstick" : "Batom"}
              </button>
            </div>

            <div className="p2-matcher__guide">
              <p>
                {isEn ? "Use indirect natural light and aim for an area without shadow or glare." : "Use luz natural indireta e procure uma área sem sombra ou brilho."}
              </p>
              <p>
                {category === "clothing"
                  ? isEn
                    ? "Smooth the fabric and point to the tone you want to compare."
                    : "Estique o tecido e aponte para a cor que quer comparar."
                  : isEn
                    ? "Photograph the lipstick tip or a swatch on matte white paper."
                    : "Fotografe a ponta do batom ou uma passada no papel branco fosco."}
              </p>
            </div>

            {cameraError ? (
              <p className="p2-matcher__notice" role="status">
                {cameraError}
              </p>
            ) : null}

            {errorMsg ? (
              <p className="p2-matcher__notice p2-matcher__notice--warn" role="alert">
                {errorMsg}
              </p>
            ) : null}

            <div className="p2-matcher__start-actions">
              <button
                type="button"
                className="p2-btn p2-btn--primary"
                disabled={loadingPhoto}
                onClick={() => void openCamera()}
              >
                <Camera size={16} aria-hidden />
                <span>{isEn ? "Take photo" : "Tirar foto"}</span>
              </button>
              <button
                type="button"
                className="p2-btn p2-btn--secondary"
                disabled={loadingPhoto}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} aria-hidden />
                <span>{loadingPhoto ? (isEn ? "Opening photo…" : "Abrindo foto…") : isEn ? "Choose photo" : "Escolher foto"}</span>
              </button>
            </div>

            <p className="p2-matcher__privacy">
              {isEn ? "The photo stays only on your device during the check and is discarded when you close." : "A foto fica apenas no seu dispositivo durante o teste e é descartada ao fechar."}
            </p>
          </div>
        ) : step === "camera" ? (
          <div className="p2-matcher__camera">
            <div className="p2-matcher__camera-frame">
              <video
                ref={videoRef}
                playsInline
                muted
                className="p2-matcher__video"
              />
            </div>
            <div className="p2-matcher__start-actions">
              <button
                type="button"
                className="p2-btn p2-btn--primary"
                onClick={captureFromCamera}
              >
                <Camera size={16} aria-hidden />
                <span>{isEn ? "Capture photo" : "Capturar foto"}</span>
              </button>
              <button
                type="button"
                className="p2-btn p2-btn--secondary"
                onClick={() => {
                  stopCamera();
                  setStep("start");
                }}
              >
                <span>{isEn ? "Back" : "Voltar"}</span>
              </button>
            </div>
          </div>
        ) : step === "pick" && workImage ? (
          <div className="p2-matcher__pick">
            <div className="p2-matcher__pick-media">
              <div
                ref={stageRef}
                className="p2-matcher__stage"
                tabIndex={0}
                role="application"
                aria-label="Área da foto para escolher a cor. Clique, toque ou use as setas do teclado para posicionar o ponto."
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onKeyDown={handleStageKeyDown}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={workImage.previewUrl}
                  alt="Foto enviada para comparar a cor"
                  className="p2-matcher__img"
                  draggable={false}
                />
                {reticleOverlay ? (
                  <>
                    <span
                      className="p2-matcher__reticle"
                      aria-hidden
                      style={{
                        left: `${reticleOverlay.leftPx}px`,
                        top: `${reticleOverlay.topPx}px`,
                        width: `${reticleOverlay.radiusPx * 2}px`,
                        height: `${reticleOverlay.radiusPx * 2}px`,
                      }}
                    />
                    <canvas
                      ref={loupeCanvasRef}
                      width={88}
                      height={88}
                      aria-hidden
                      className={`p2-matcher__loupe p2-matcher__loupe--${reticleOverlay.loupeCorner}`}
                    />
                  </>
                ) : null}
              </div>

              {workImage.poorLighting ? (
                <div className="p2-matcher__notice p2-matcher__notice--warn">
                  <AlertTriangle size={16} aria-hidden />
                  <span>
                    A luz pode estar mudando a cor. Tente outra foto perto de
                    uma janela, sem sol direto.
                  </span>
                </div>
              ) : null}
            </div>

            <div className="p2-matcher__pick-panel">
              <div className="p2-matcher__categories p2-matcher__categories--compact" role="radiogroup" aria-label={isEn ? "Check category" : "Categoria do teste"}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={category === "clothing"}
                  className={`p2-matcher__cat-btn${category === "clothing" ? " p2-matcher__cat-btn--on" : ""}`}
                  onClick={() => setCategory("clothing")}
                >
                  {isEn ? "Garment" : "Roupa"}
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={category === "lipstick"}
                  className={`p2-matcher__cat-btn${category === "lipstick" ? " p2-matcher__cat-btn--on" : ""}`}
                  onClick={() => setCategory("lipstick")}
                >
                  {isEn ? "Lipstick" : "Batom"}
                </button>
              </div>

              <h3 className="p2-matcher__panel-title font-display">
                {isEn ? "Tap the shade on the photo" : "Escolha a cor na foto"}
              </h3>
              <p className="p2-matcher__panel-lead">
                {isEn
                  ? "Tap the center of an even area, away from shadows, edges, and glare."
                  : "Toque no centro de uma área de cor uniforme, longe de bordas, sombras e brilhos."}
              </p>

              <div className="p2-matcher__preview-box">
                <span
                  className="p2-matcher__chosen-swatch"
                  style={{
                    background:
                      sample && sample.ok ? sample.hex : "var(--lp-linen, #ede6d8)",
                  }}
                  aria-hidden
                />
                <div className="p2-matcher__preview-copy">
                  <p className="p2-matcher__preview-label">
                    {isEn ? "Sampled shade" : "Cor escolhida"}
                  </p>
                  <p className="p2-matcher__preview-hint">
                    {sample && sample.ok
                      ? isEn
                        ? "Shade locked. You can nudge the point before comparing."
                        : "Cor escolhida. Você pode ajustar o ponto antes de comparar."
                      : !point
                        ? isEn
                          ? "Tap the photo or use the arrows to pick a point."
                          : "Toque na foto ou use as setas para marcar o ponto."
                        : isEn
                          ? "Move the point to a smoother area."
                          : "Ajuste o ponto para uma área mais lisa."}
                  </p>
                </div>
              </div>

              {sample && !sample.ok ? (
                <p
                  className="p2-matcher__notice p2-matcher__notice--warn"
                  role="status"
                >
                  {sample.message}
                </p>
              ) : null}

              <div className="p2-matcher__dpad" aria-label="Ajustar ponto da cor">
                <button
                  type="button"
                  className="p2-matcher__dpad-btn"
                  aria-label="Mover ponto para cima"
                  onClick={() => nudgePoint(0, -4)}
                >
                  <ArrowUp size={16} aria-hidden />
                </button>
                <div className="p2-matcher__dpad-mid">
                  <button
                    type="button"
                    className="p2-matcher__dpad-btn"
                    aria-label="Mover ponto para a esquerda"
                    onClick={() => nudgePoint(-4, 0)}
                  >
                    <ArrowLeft size={16} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="p2-matcher__dpad-btn"
                    aria-label="Mover ponto para a direita"
                    onClick={() => nudgePoint(4, 0)}
                  >
                    <ArrowRight size={16} aria-hidden />
                  </button>
                </div>
                <button
                  type="button"
                  className="p2-matcher__dpad-btn"
                  aria-label="Mover ponto para baixo"
                  onClick={() => nudgePoint(0, 4)}
                >
                  <ArrowDown size={16} aria-hidden />
                </button>
              </div>

              <div className="p2-matcher__pick-actions">
                <button
                  type="button"
                  className="p2-btn p2-btn--primary p2-btn--full"
                  disabled={!sample || !sample.ok}
                  onClick={handleCompare}
                >
                  Comparar com minha cartela
                </button>
                <button
                  type="button"
                  className="p2-btn p2-btn--secondary p2-btn--full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Trocar foto
                </button>
              </div>
            </div>
          </div>
        ) : step === "result" && result ? (
          <div className="p2-matcher__result-wrap">
            {!result.ok ? (
              <div className="p2-matcher__empty">
                <p>{result.message}</p>
              </div>
            ) : (
              <>
                <article
                  className={`p2-verdict p2-verdict--${result.verdict}`}
                >
                  <div className="p2-verdict__head">
                    <span className="p2-verdict__icon" aria-hidden>
                      {result.verdict === "excellent" ? (
                        <CheckCircle2 size={22} />
                      ) : result.verdict === "detail" ? (
                        <Sparkles size={22} />
                      ) : (
                        <RefreshCw size={22} />
                      )}
                    </span>
                    <h3
                      ref={resultHeadingRef}
                      tabIndex={-1}
                      className="p2-verdict__title font-display"
                    >
                      {result.title}
                    </h3>
                  </div>

                  <p className="p2-verdict__guidance">{result.guidance}</p>

                  <div className="p2-verdict__compare">
                    <div className="p2-verdict__swatch-col">
                      <span
                        className="p2-verdict__swatch"
                        style={{ background: result.sampledHex }}
                        aria-hidden
                      />
                      <span className="p2-verdict__swatch-kicker">
                        Cor da foto
                      </span>
                      <span className="p2-verdict__swatch-name">
                        {result.category === "lipstick"
                          ? "Batom fotografado"
                          : "Peça fotografada"}
                      </span>
                    </div>

                    <div className="p2-verdict__swatch-col">
                      <span
                        className="p2-verdict__swatch"
                        style={{ background: result.matchedHex }}
                        aria-hidden
                      />
                      <span className="p2-verdict__swatch-kicker">
                        {result.matchedSourceLabel}
                      </span>
                      <span className="p2-verdict__swatch-name">
                        {result.matchedName}
                      </span>
                    </div>
                  </div>
                </article>

                <p className="p2-matcher__disclaimer">
                  {result.lightDisclaimer}
                </p>

                <div className="p2-matcher__result-actions">
                  <button
                    type="button"
                    className="p2-btn p2-btn--primary"
                    onClick={() => setStep("pick")}
                  >
                    {isEn ? "Pick another spot" : "Escolher outro ponto"}
                  </button>
                  <button
                    type="button"
                    className="p2-btn p2-btn--secondary"
                    onClick={() => {
                      resetSession();
                    }}
                  >
                    {isEn ? "Test another item" : "Testar outra cor"}
                  </button>
                  {onAskConsultant ? (
                    <button
                      type="button"
                      className="p2-btn p2-btn--secondary"
                      onClick={() => {
                        handleClose();
                        onAskConsultant();
                      }}
                    >
                      <MessageCircleHeart size={15} aria-hidden />
                      <span>
                        {isEn ? "Ask my specialist" : "Perguntar à consultora"}
                      </span>
                    </button>
                  ) : null}
                </div>
              </>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
