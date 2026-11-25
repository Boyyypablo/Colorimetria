"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, ImageOff, RefreshCw, X } from "lucide-react";
import type { PublicDeskAttachment } from "@/lib/desk/attachments";
import { splitTextWithPublicLinks } from "@/lib/desk/pii-filter";

type Props = {
  body: string;
  attachments?: PublicDeskAttachment[];
};

function AttachmentThumb({
  attachment,
  index,
  total,
  onOpen,
  registerRef,
}: {
  attachment: PublicDeskAttachment;
  index: number;
  total: number;
  onOpen: (att: PublicDeskAttachment, idx: number) => void;
  registerRef: (id: string, el: HTMLButtonElement | null) => void;
}) {
  const [failed, setFailed] = useState(false);
  const [retryTick, setRetryTick] = useState(0);

  const src = retryTick > 0 ? `${attachment.url}?r=${retryTick}` : attachment.url;

  if (failed) {
    return (
      <div className="p2-att-thumb p2-att-thumb--broken">
        <ImageOff size={16} aria-hidden />
        <span className="p2-att-thumb__err">Imagem indisponível</span>
        <button
          type="button"
          className="p2-att-thumb__retry"
          onClick={() => {
            setFailed(false);
            setRetryTick((n) => n + 1);
          }}
        >
          <RefreshCw size={12} aria-hidden />
          <span>Tentar carregar</span>
        </button>
      </div>
    );
  }

  return (
    <button
      ref={(el) => registerRef(attachment.id, el)}
      type="button"
      className="p2-att-thumb"
      aria-label={`Abrir imagem ${index + 1} de ${total}`}
      onClick={() => onOpen(attachment, index)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={attachment.name || `Imagem ${index + 1} de ${total}`}
        className="p2-att-thumb__img"
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </button>
  );
}

export function SafeMessageContent({ body, attachments = [] }: Props) {
  const segments = useMemo(() => splitTextWithPublicLinks(body), [body]);
  const [pendingLink, setPendingLink] = useState<{
    href: string;
    hostname: string;
  } | null>(null);
  const [lightbox, setLightbox] = useState<{
    attachment: PublicDeskAttachment;
    index: number;
  } | null>(null);
  const [lightboxFailed, setLightboxFailed] = useState(false);

  const thumbRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const linkTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeLightboxBtnRef = useRef<HTMLButtonElement | null>(null);
  const cancelLinkBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!lightbox && !pendingLink) return;
    const raf = window.requestAnimationFrame(() => {
      if (lightbox) closeLightboxBtnRef.current?.focus({ preventScroll: true });
      else if (pendingLink)
        cancelLinkBtnRef.current?.focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (lightbox) {
        const id = lightbox.attachment.id;
        setLightbox(null);
        window.requestAnimationFrame(() =>
          thumbRefs.current.get(id)?.focus({ preventScroll: true }),
        );
      } else if (pendingLink) {
        setPendingLink(null);
        window.requestAnimationFrame(() =>
          linkTriggerRef.current?.focus({ preventScroll: true }),
        );
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKey);
    };
  }, [lightbox, pendingLink]);

  const hasText = body.trim().length > 0;

  return (
    <div className="p2-msg-content">
      {hasText ? (
        <p className="p2-care__bubble-body">
          {segments.map((seg, idx) =>
            seg.kind === "link" ? (
              <button
                key={`${seg.href}-${idx}`}
                type="button"
                className="p2-msg-link"
                onClick={(e) => {
                  linkTriggerRef.current = e.currentTarget;
                  setPendingLink({ href: seg.href, hostname: seg.hostname });
                }}
              >
                <span>{seg.value}</span>
                <ExternalLink size={12} aria-hidden />
              </button>
            ) : (
              <span key={idx}>{seg.value}</span>
            ),
          )}
        </p>
      ) : null}

      {attachments.length > 0 ? (
        <div
          className="p2-att-grid"
          role="group"
          aria-label={
            attachments.length === 1
              ? "1 imagem anexada"
              : `${attachments.length} imagens anexadas`
          }
        >
          {attachments.map((att, idx) => (
            <AttachmentThumb
              key={att.id}
              attachment={att}
              index={idx}
              total={attachments.length}
              onOpen={(a, i) => {
                setLightboxFailed(false);
                setLightbox({ attachment: a, index: i });
              }}
              registerRef={(id, el) => {
                if (el) thumbRefs.current.set(id, el);
                else thumbRefs.current.delete(id);
              }}
            />
          ))}
        </div>
      ) : null}

      {/* Diálogo de confirmação de link externo */}
      {pendingLink ? (
        <div
          className="p2-dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPendingLink(null);
              window.requestAnimationFrame(() =>
                linkTriggerRef.current?.focus({ preventScroll: true }),
              );
            }
          }}
        >
          <div
            className="p2-dialog p2-dialog--sm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ext-link-title"
          >
            <h3 id="ext-link-title" className="p2-dialog__title font-display">
              Abrir link externo?
            </h3>
            <p className="p2-dialog__text">
              Você vai sair do Glowing para abrir{" "}
              <strong>{pendingLink.hostname}</strong> em uma nova aba.
            </p>
            <div className="p2-dialog__actions">
              <button
                ref={cancelLinkBtnRef}
                type="button"
                className="p2-btn p2-btn--secondary"
                onClick={() => {
                  setPendingLink(null);
                  window.requestAnimationFrame(() =>
                    linkTriggerRef.current?.focus({ preventScroll: true }),
                  );
                }}
              >
                Cancelar
              </button>
              <a
                href={pendingLink.href}
                target="_blank"
                rel="noopener noreferrer"
                className="p2-btn p2-btn--primary"
                onClick={() => setPendingLink(null)}
              >
                <ExternalLink size={15} aria-hidden />
                <span>Abrir link</span>
              </a>
            </div>
          </div>
        </div>
      ) : null}

      {/* Lightbox acessível de anexo */}
      {lightbox ? (
        <div
          className="p2-dialog-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              const id = lightbox.attachment.id;
              setLightbox(null);
              window.requestAnimationFrame(() =>
                thumbRefs.current.get(id)?.focus({ preventScroll: true }),
              );
            }
          }}
        >
          <div
            className="p2-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label={`Imagem ${lightbox.index + 1} de ${attachments.length}`}
          >
            <div className="p2-lightbox__head">
              <span className="p2-lightbox__caption">
                {lightbox.attachment.name ||
                  `Imagem ${lightbox.index + 1} de ${attachments.length}`}
              </span>
              <button
                ref={closeLightboxBtnRef}
                type="button"
                className="p2-modal__close"
                onClick={() => {
                  const id = lightbox.attachment.id;
                  setLightbox(null);
                  window.requestAnimationFrame(() =>
                    thumbRefs.current.get(id)?.focus({ preventScroll: true }),
                  );
                }}
              >
                <X size={16} aria-hidden />
                <span>Fechar imagem</span>
              </button>
            </div>
            <div className="p2-lightbox__stage">
              {lightboxFailed ? (
                <div className="p2-lightbox__err">
                  <ImageOff size={24} aria-hidden />
                  <p>Imagem indisponível</p>
                </div>
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={lightbox.attachment.url}
                  alt={
                    lightbox.attachment.name ||
                    `Imagem ${lightbox.index + 1} de ${attachments.length}`
                  }
                  className="p2-lightbox__img"
                  onError={() => setLightboxFailed(true)}
                />
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
