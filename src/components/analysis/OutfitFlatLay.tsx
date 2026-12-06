import { useId } from "react";
import { OUTFIT_SHAPES } from "../../../data/wardrobe/outfit-shapes";
import type {
  Outfit,
  OutfitPiece,
  OutfitPieceKind,
} from "@/lib/wardrobe/outfits";

const VIEW_W = 240;
const VIEW_H = 260;

type Place = { x: number; y: number; s?: number; r?: number };
type Layout = Partial<Record<OutfitPieceKind | "earrings", Place>>;

const LAYOUT_DRESS: Layout = {
  vestido: { x: 22, y: 18, s: 1.4 },
  bolsa: { x: 166, y: 98, r: 6 },
  sapato: { x: 156, y: 204 },
  earrings: { x: 184, y: 34 },
};

const LAYOUT_LAYER: Layout = {
  blazer: { x: 120, y: 8, s: 0.92, r: 4 },
  blusa: { x: 8, y: 12, r: -3 },
  camisa: { x: 8, y: 12, r: -3 },
  calca: { x: 34, y: 112 },
  saia: { x: 22, y: 120 },
  bolsa: { x: 162, y: 128, r: 6 },
  sapato: { x: 150, y: 208 },
  earrings: { x: 122, y: 214 },
};

const LAYOUT_PLAIN: Layout = {
  blusa: { x: 20, y: 10, r: -2 },
  camisa: { x: 20, y: 10, r: -2 },
  calca: { x: 36, y: 104 },
  saia: { x: 28, y: 112 },
  bolsa: { x: 152, y: 112, r: 6 },
  sapato: { x: 148, y: 206 },
  earrings: { x: 170, y: 36 },
};

/** Ordem de pintura: o que fica "por baixo" primeiro. */
const PAINT_ORDER: OutfitPieceKind[] = [
  "calca",
  "saia",
  "vestido",
  "blusa",
  "camisa",
  "blazer",
  "bolsa",
  "sapato",
];

function transformFor(kind: OutfitPieceKind, place: Place): string {
  const shape = OUTFIT_SHAPES[kind];
  const s = place.s ?? 1;
  const cx = (shape.w * s) / 2;
  const cy = (shape.h * s) / 2;
  const rotate = place.r ? ` rotate(${place.r} ${cx} ${cy})` : "";
  return `translate(${place.x} ${place.y})${rotate} scale(${s})`;
}

function PieceShape({
  piece,
  place,
  sheenId,
  shadowId,
}: {
  piece: OutfitPiece;
  place: Place;
  sheenId: string;
  shadowId: string;
}) {
  const shape = OUTFIT_SHAPES[piece.kind];
  return (
    <g transform={transformFor(piece.kind, place)} filter={`url(#${shadowId})`}>
      {shape.strap ? (
        <path
          d={shape.strap}
          fill="none"
          stroke={piece.hex}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ) : null}
      <path
        d={shape.body}
        fill={piece.hex}
        stroke="rgb(36 24 28 / 26%)"
        strokeWidth={1.1}
        strokeLinejoin="round"
      />
      <path d={shape.body} fill={`url(#${sheenId})`} />
      {shape.details ? (
        <path
          d={shape.details}
          fill="none"
          stroke="rgb(36 24 28 / 22%)"
          strokeWidth={1}
          strokeLinecap="round"
          strokeDasharray={
            piece.kind === "calca" || piece.kind === "saia" ? undefined : "2 2"
          }
        />
      ) : null}
    </g>
  );
}

/** Flat-lay vetorial do look: peças pintadas nas cores da cartela + brinco no metal. */
export function OutfitFlatLay({
  look,
  label,
}: {
  look: Outfit;
  label: string;
}) {
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const sheenId = `sheen-${rawId}`;
  const shadowId = `shadow-${rawId}`;

  const kinds = new Set(look.pieces.map((p) => p.kind));
  const layout = kinds.has("vestido")
    ? LAYOUT_DRESS
    : kinds.has("blazer")
      ? LAYOUT_LAYER
      : LAYOUT_PLAIN;

  const pieces = [...look.pieces].sort(
    (a, b) => PAINT_ORDER.indexOf(a.kind) - PAINT_ORDER.indexOf(b.kind),
  );
  const earrings = layout.earrings;

  return (
    <svg
      className="ar-outfit__flatlay"
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={sheenId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.26" />
          <stop offset="0.45" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#24181c" stopOpacity="0.14" />
        </linearGradient>
        <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow
            dx="0"
            dy="3"
            stdDeviation="3"
            floodColor="#24181c"
            floodOpacity="0.14"
          />
        </filter>
      </defs>
      {pieces.map((piece, i) => {
        const place = layout[piece.kind];
        if (!place) return null;
        if (piece.kind === "sapato") {
          return (
            <g key={`${piece.kind}-${i}`}>
              <PieceShape
                piece={piece}
                place={place}
                sheenId={sheenId}
                shadowId={shadowId}
              />
              <PieceShape
                piece={piece}
                place={{ ...place, x: place.x + 16, y: place.y + 14 }}
                sheenId={sheenId}
                shadowId={shadowId}
              />
            </g>
          );
        }
        return (
          <PieceShape
            key={`${piece.kind}-${i}`}
            piece={piece}
            place={place}
            sheenId={sheenId}
            shadowId={shadowId}
          />
        );
      })}
      {look.metal && earrings ? (
        <g transform={`translate(${earrings.x} ${earrings.y})`} aria-hidden>
          {[0, 26].map((dx) => (
            <g key={dx} transform={`translate(${dx} 0)`}>
              <circle cx={8} cy={3} r={2.6} fill={look.metal!.hex} />
              <circle
                cx={8}
                cy={15}
                r={8}
                fill="none"
                stroke={look.metal!.hex}
                strokeWidth={3}
              />
              <circle
                cx={8}
                cy={15}
                r={8}
                fill="none"
                stroke="rgb(36 24 28 / 22%)"
                strokeWidth={0.6}
              />
            </g>
          ))}
        </g>
      ) : null}
    </svg>
  );
}
