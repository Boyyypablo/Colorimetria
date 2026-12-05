export type FaqItem = {
  id: string;
  q: string;
  a: string;
};

type FaqOptions = {
  isEn: boolean;
  renewalPriceLabel?: string;
};

export function buildLandingFaqs({
  isEn,
  renewalPriceLabel = "",
}: FaqOptions): FaqItem[] {
  const price = renewalPriceLabel.trim();
  const hasRenewalPrice = price.length > 0;

  const renewalAnswerEn = hasRenewalPrice
    ? `You can still read your conversation. If you’d like to continue, add 3 days (72 hours) for ${price} with a one-time payment. The new window starts when payment is confirmed.`
    : "You can still read your conversation. You can check the renewal price in your chat to add 3 days (72 hours), starting when payment is confirmed.";

  const renewalAnswerPt = hasRenewalPrice
    ? `O histórico fica disponível para leitura. Se quiser continuar, libere mais 3 dias (72 horas) por ${price}, em um pagamento avulso. O prazo começa quando o pagamento é confirmado.`
    : "O histórico fica disponível para leitura. Você confere o valor da renovação no chat para liberar mais 3 dias (72 horas), com o prazo começando assim que o pagamento for confirmado.";

  if (isEn) {
    return [
      {
        id: "photo",
        q: "How should I take my photo? Can I replace it?",
        a: "Send a front-facing photo in natural window light, with your face visible and no filters. Our live camera checks brightness and warm indoor bulbs, and if the lighting or framing isn’t good enough, you can send another photo at no cost before paying.",
      },
      {
        id: "accuracy-vs-apps",
        q: "Why won’t my season flip with every selfie like automated filter apps?",
        a: "Automated selfie apps often jump between seasons when taken under yellow indoor lamps or with makeup. Glowing checks lighting quality before charging, lets you flag makeup, dyed hair, or indoor light, and offers optional 3-day 1-on-1 chat with a real color specialist whenever you want extra guidance.",
      },
      {
        id: "skin-tones",
        q: "Does it work for all skin tones, including neutral and olive undertones?",
        a: "Yes. Automated tools often push deeper or olive skin tones into default Deep Winter or Deep Autumn buckets. Glowing evaluates temperature, depth, chroma, and contrast together — and if you add consultant chat, a real specialist helps refine nuances so your palette feels genuinely accurate.",
      },
      {
        id: "shopping-tools",
        q: "How do I actually use my palette when shopping for clothes or lipstick?",
        a: "Inside your palette you get a 9:16 pocket card to save on your phone, a side-by-side Wear × Avoid mirror on your own photo, and the “Does it match?” tool — just point your camera at a garment or lipstick in the store to compare it against your season.",
      },
      {
        id: "no-subscription",
        q: "Is there a subscription or recurring charge?",
        a: "No. You make a single one-time payment only after your photo passes our quality check. Nothing auto-renews — your palette stays open in My palettes, and consultant chat is an optional one-time add-on for 3 days (72 hours) whenever you want it.",
      },
      {
        id: "team",
        q: "Who provides the analysis and supports me?",
        a: "Glowing provides your personal color analysis and palette. Whenever you choose to add consultant chat, a color specialist from our team helps you understand your palette and try combinations in everyday life.",
      },
      {
        id: "palette",
        q: "What comes with my palette?",
        a: "Your palette among the 12 seasons, an explanation of its characteristics, shopping tools (pocket card and color matcher), and ideas for clothing and makeup. Find it in My palettes. One-on-one consultant chat is available separately as a 3-day add-on.",
      },
      {
        id: "window-start",
        q: "How does the 3-day consultant chat work?",
        a: hasRenewalPrice
          ? `Consultant chat is optional and unlocked separately for ${price} (one-time payment). Your 72 hours begin as soon as the chat payment is confirmed and run continuously from that moment.`
          : "Consultant chat is optional and unlocked separately with a one-time payment. Your 72 hours begin as soon as the chat payment is confirmed and run continuously from that moment.",
      },
      {
        id: "window-end",
        q: "What happens when the chat ends?",
        a: renewalAnswerEn,
      },
      {
        id: "payment",
        q: "How does payment work in Brazil and abroad?",
        a: "In Brazil, you’re charged in Brazilian reais. Outside Brazil, the amount is converted to US dollars. You’ll see the total and available payment methods before you pay.",
      },
      {
        id: "privacy",
        q: "How does Glowing handle my photo and personal data?",
        a: "Your photo stays in Glowing’s private area, accessible to your account and authorized team members. When you upload it, you’ll see the consent request for using your photo in the analysis under Brazil’s General Data Protection Law (LGPD).",
      },
    ];
  }

  return [
    {
      id: "photo",
      q: "Como devo tirar a foto? Posso trocar depois?",
      a: "Envie uma foto de frente, em luz natural perto de uma janela, com o rosto visível e sem filtro. Nossa câmera avisa se a luz estiver fraca ou amarelada, e se a iluminação dificultar a leitura, você pode enviar outra foto sem custo antes de pagar.",
    },
    {
      id: "accuracy-vs-apps",
      q: "Por que não muda de estação a cada foto como em apps automáticos?",
      a: "Apps 100% automáticos costumam oscilar muito sob lâmpada amarela ou maquiagem. No Glowing, conferimos a qualidade da luz antes da cobrança, você pode sinalizar maquiagem, cabelo tingido ou luz interna, e ainda pode contratar à parte 3 dias de chat com uma consultora real quando quiser validar detalhes.",
    },
    {
      id: "skin-tones",
      q: "Funciona para todos os tons de pele e subtons neutros ou oliva?",
      a: "Sim. Ferramentas automáticas costumam simplificar peles negras, morenas ou com subtom oliva em poucas estações padrão. Aqui avaliamos temperatura, profundidade, croma e contraste em conjunto — e, se você contratar o chat, uma consultora ajuda a ajustar nuances reais da sua pele.",
    },
    {
      id: "shopping-tools",
      q: "Como usar minha cartela na hora de comprar roupa ou batom?",
      a: "Dentro da sua análise você recebe a cartela de bolso 9:16 para salvar no celular, o espelho lado a lado (Usar × Evitar) na sua foto e o verificador “Combina comigo?” — basta apontar a câmera para uma roupa ou batom na loja para comparar com a sua paleta.",
    },
    {
      id: "no-subscription",
      q: "Tem assinatura ou cobrança recorrente?",
      a: "Não. É um pagamento único, feito só depois que sua foto passa pela conferência. Não existe renovação automática: sua cartela continua disponível em Minhas cartelas, e o chat de 3 dias com consultora é um adicional avulso e opcional.",
    },
    {
      id: "team",
      q: "Quem faz a avaliação e me acompanha?",
      a: "O Glowing oferece a avaliação de colorimetria e a cartela. Quando você optar por liberar o chat, uma consultora especialista da equipe ajuda você a entender a cartela e experimentar combinações no dia a dia.",
    },
    {
      id: "palette",
      q: "O que vem na minha cartela?",
      a: "Sua cartela entre as 12 estações, uma explicação sobre suas características, ferramentas práticas (cartela de bolso e verificador de cor) e ideias para roupas e maquiagem. Encontre tudo em Minhas cartelas. O chat com consultora (3 dias) pode ser adicionado separadamente quando quiser.",
    },
    {
      id: "window-start",
      q: "Como funciona o chat de 3 dias com a consultora?",
      a: hasRenewalPrice
        ? `O chat com consultora é opcional e contratado à parte por ${price} (pagamento avulso). As 72 horas começam assim que o pagamento do chat é confirmado e correm continuamente a partir desse momento.`
        : "O chat com consultora é opcional e contratado à parte em pagamento avulso. As 72 horas começam assim que o pagamento do chat é confirmado e correm continuamente a partir desse momento.",
    },
    {
      id: "window-end",
      q: "O que acontece quando o chat encerra?",
      a: renewalAnswerPt,
    },
    {
      id: "payment",
      q: "Como funciona o pagamento no Brasil e no exterior?",
      a: "No Brasil, a cobrança é em reais. No exterior, o valor é convertido em dólares americanos. Você confere o total e os meios de pagamento disponíveis antes de pagar.",
    },
    {
      id: "privacy",
      q: "Como o Glowing trata minha foto e meus dados?",
      a: "Sua foto fica na área privada do Glowing, com acesso restrito à sua conta e à equipe autorizada. No envio, você vê o pedido de consentimento para o uso da foto na avaliação, conforme a LGPD.",
    },
  ];
}
