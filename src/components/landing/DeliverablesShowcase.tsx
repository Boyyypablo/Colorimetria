"use client";

type DeliverableCopy = {
  title: string;
  desc: string;
};

type Props = {
  deliverables: DeliverableCopy[];
  isEn: boolean;
};

const DOSSIER_SWATCHES = [
  { hex: "#6E7B58", pt: "Verde musgo", en: "Moss green" },
  { hex: "#C67D63", pt: "Terracota", en: "Terracotta" },
  { hex: "#D8B899", pt: "Areia", en: "Warm sand" },
  { hex: "#9B5B50", pt: "Telha suave", en: "Muted clay" },
  { hex: "#B59461", pt: "Ouro fosco", en: "Brushed gold" },
];

const POCKET_USE = ["#0047AB", "#C41E3A", "#008B8B", "#1A1A1E"];
const POCKET_AVOID = ["#BA9263", "#C46D3B"];

function DossierPreview({ isEn }: { isEn: boolean }) {
  const axes = isEn
    ? [
        { label: "Temperature", value: "Soft warm", pct: 68 },
        { label: "Depth", value: "Medium", pct: 54 },
        { label: "Chroma", value: "Muted", pct: 36 },
        { label: "Contrast", value: "Low–med", pct: 40 },
      ]
    : [
        { label: "Temperatura", value: "Quente suave", pct: 68 },
        { label: "Profundidade", value: "Média", pct: 54 },
        { label: "Croma", value: "Suave", pct: 36 },
        { label: "Contraste", value: "Baixo–médio", pct: 40 },
      ];

  return (
    <div
      className="v3-dlv-preview v3-dlv-preview--dossier"
      aria-label={
        isEn
          ? "Sample season dossier for Soft Autumn"
          : "Exemplo de dossiê da estação Outono Suave"
      }
    >
      <div className="v3-dlv-preview__eyebrow">
        <span>{isEn ? "Sample · Dossier" : "Exemplo · Dossiê"}</span>
        <span className="v3-dlv-preview__pill">
          {isEn ? "12 seasons" : "12 estações"}
        </span>
      </div>

      <div className="v3-dlv-dossier__head">
        <span className="v3-dlv-dossier__season">
          {isEn ? "Soft Autumn" : "Outono Suave"}
        </span>
        <span className="v3-dlv-dossier__sister">
          {isEn ? "Sister: Soft Summer" : "Irmã: Verão Suave"}
        </span>
      </div>

      <div className="v3-dlv-dossier__axes">
        {axes.map((axis) => (
          <div key={axis.label} className="v3-dlv-axis">
            <div className="v3-dlv-axis__meta">
              <span>{axis.label}</span>
              <span>{axis.value}</span>
            </div>
            <div className="v3-dlv-axis__track" aria-hidden="true">
              <span
                className="v3-dlv-axis__fill"
                style={{ width: `${axis.pct}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="v3-dlv-dossier__swatches">
        <span className="v3-dlv-dossier__caption">
          {isEn ? "Best near the face" : "Perto do rosto"}
        </span>
        <div className="v3-dlv-swatch-row">
          {DOSSIER_SWATCHES.map((s) => (
            <span
              key={s.hex}
              className="v3-dlv-swatch"
              style={{ backgroundColor: s.hex }}
              title={isEn ? s.en : s.pt}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function PocketCardPreview({ isEn }: { isEn: boolean }) {
  return (
    <div
      className="v3-dlv-preview v3-dlv-preview--pocket"
      aria-label={
        isEn
          ? "Sample 9:16 pocket palette and Does it match tool"
          : "Exemplo da cartela de bolso 9:16 e verificador Combina comigo"
      }
    >
      <div className="v3-dlv-preview__eyebrow">
        <span>{isEn ? "Sample · Pocket card" : "Exemplo · Cartela de bolso"}</span>
        <span className="v3-dlv-preview__pill">9:16</span>
      </div>

      <div className="v3-dlv-pocket-stage">
        <div className="v3-dlv-phone">
          <div className="v3-dlv-phone__notch" aria-hidden="true" />
          <div className="v3-dlv-phone__brand">GLOWING</div>
          <div className="v3-dlv-phone__season">
            {isEn ? "Bright Winter" : "Inverno Brilhante"}
          </div>

          <div className="v3-dlv-phone__group">
            <span className="v3-dlv-phone__label">
              {isEn ? "Wear" : "Usar"}
            </span>
            <div className="v3-dlv-phone__dots">
              {POCKET_USE.map((hex) => (
                <span
                  key={hex}
                  className="v3-dlv-phone__dot"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          <div className="v3-dlv-phone__group">
            <span className="v3-dlv-phone__label">
              {isEn ? "Avoid" : "Evitar"}
            </span>
            <div className="v3-dlv-phone__dots">
              {POCKET_AVOID.map((hex) => (
                <span
                  key={hex}
                  className="v3-dlv-phone__dot v3-dlv-phone__dot--avoid"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="v3-dlv-matcher">
          <span className="v3-dlv-matcher__eyebrow">
            {isEn ? "Does it match?" : "Combina comigo?"}
          </span>
          <div className="v3-dlv-matcher__chip">
            <span
              className="v3-dlv-matcher__swatch"
              style={{ backgroundColor: "#0047AB" }}
            />
            <div>
              <span className="v3-dlv-matcher__name">
                {isEn ? "Cobalt Blue" : "Azul Cobalto"}
              </span>
              <span className="v3-dlv-matcher__verdict">
                {isEn ? "✓ In your palette" : "✓ Na sua cartela"}
              </span>
            </div>
          </div>
          <div className="v3-dlv-matcher__mirror">
            <span>{isEn ? "Mirror" : "Espelho"}</span>
            <span className="v3-dlv-matcher__split">
              <i style={{ backgroundColor: "#C41E3A" }} />
              <i style={{ backgroundColor: "#BA9263" }} />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatPreview({ isEn }: { isEn: boolean }) {
  return (
    <div
      className="v3-dlv-preview v3-dlv-preview--chat"
      aria-label={
        isEn
          ? "Sample conversation with your color consultant"
          : "Exemplo de conversa no chat com a consultora"
      }
    >
      <div className="v3-dlv-preview__eyebrow">
        <span className="v3-dlv-chat__who">
          <i className="v3-dlv-chat__dot" aria-hidden="true" />
          {isEn ? "Your consultant" : "Sua consultora"}
        </span>
        <span className="v3-dlv-preview__pill">
          {isEn ? "Replies within 12h" : "Resposta em até 12h"}
        </span>
      </div>

      <div className="v3-dlv-chat__thread">
        <div className="v3-dlv-chat__bubble v3-dlv-chat__bubble--client">
          {isEn
            ? "I love wearing black to work — do I have to stop?"
            : "Amo usar preto no trabalho, vou ter que parar?"}
        </div>
        <div className="v3-dlv-chat__bubble v3-dlv-chat__bubble--consultant">
          {isEn
            ? "Not at all. Keep black in trousers or bags and bring moss green or soft cream near your face — instant glow."
            : "Não precisa. Deixe o preto na calça ou bolsa e traga verde-musgo ou creme perto do rosto — ilumina na hora."}
        </div>
      </div>

      <div className="v3-dlv-chat__bar" aria-hidden="true">
        <span>
          {isEn
            ? "Ask about makeup, hair or outfits…"
            : "Pergunte sobre make, cabelo ou looks…"}
        </span>
        <span className="v3-dlv-chat__send">{isEn ? "Send" : "Enviar"}</span>
      </div>
    </div>
  );
}

export function DeliverablesShowcase({ deliverables, isEn }: Props) {
  const previews = [
    <DossierPreview key="dossier" isEn={isEn} />,
    <PocketCardPreview key="pocket" isEn={isEn} />,
    <ChatPreview key="chat" isEn={isEn} />,
  ];

  return (
    <div className="v3-deliverables">
      <div className="v3-deliverables__head">
        <h3 className="v3-h3">
          {isEn ? "What you get" : "O que você recebe"}
        </h3>
        <p className="v3-deliverables__lead">
          {isEn
            ? "A preview of the dossier, pocket tools, and private chat waiting inside your account."
            : "Uma amostra real do dossiê, da cartela de bolso e do chat que acompanham a sua análise."}
        </p>
      </div>

      <ul className="v3-deliverables__grid">
        {deliverables.map((item, idx) => (
          <li key={item.title} className="v3-deliverables__item">
            <div className="v3-deliverables__copy">
              <strong>{item.title}</strong>
              <p>{item.desc}</p>
            </div>
            {previews[idx] ?? null}
          </li>
        ))}
      </ul>
    </div>
  );
}
