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
    ? `You can still read your conversation. If you’d like to continue, add 7 more days for ${price} with a one-time payment. If your chat is still open, the days are added to the end.`
    : "You can still read your conversation. You can check the price in your chat to add 7 more days, starting when payment is confirmed.";

  const renewalAnswerPt = hasRenewalPrice
    ? `O histórico fica disponível para leitura. Se quiser continuar, some mais 7 dias por ${price}, em um pagamento avulso. Se o chat ainda estiver aberto, os dias entram no fim do prazo atual.`
    : "O histórico fica disponível para leitura. Você confere o valor no chat para somar mais 7 dias, com o prazo começando assim que o pagamento for confirmado.";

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
        a: "Automated selfie apps often jump between seasons when taken under yellow indoor lamps or with makeup. Glowing checks lighting quality before charging, lets you flag makeup, dyed hair, or indoor light, and every palette comes with 7 days of 1-on-1 chat with a real color specialist.",
      },
      {
        id: "skin-tones",
        q: "Does it work for all skin tones, including neutral and olive undertones?",
        a: "Yes. Automated tools often push deeper or olive skin tones into default Deep Winter or Deep Autumn buckets. Glowing evaluates temperature, depth, chroma, and contrast together — and in the chat, a real specialist helps refine nuances so your palette feels genuinely accurate.",
      },
      {
        id: "shopping-tools",
        q: "How do I actually use my palette when shopping for clothes or lipstick?",
        a: "Inside your palette you get a 9:16 pocket card to save on your phone, a side-by-side Wear × Avoid mirror on your own photo, and the “Does it match?” tool — just point your camera at a garment or lipstick in the store to compare it against your season.",
      },
      {
        id: "no-subscription",
        q: "Is there a subscription or recurring charge?",
        a: "No. You make a single one-time payment only after your photo passes our quality check. Nothing auto-renews — your palette stays open in My palettes, it already includes 7 days of consultant chat, and you can add 7 more days with a one-time payment whenever you want.",
      },
      {
        id: "team",
        q: "Who provides the analysis and supports me?",
        a: "Glowing provides your personal color analysis and palette. A color specialist from our team answers your chat (within 12h) and helps you understand your palette and try combinations in everyday life.",
      },
      {
        id: "palette",
        q: "What comes with my palette?",
        a: "Your palette among the 12 seasons, an explanation of its characteristics, shopping tools (pocket card and color matcher), and ideas for clothing and makeup. Find it in My palettes. It comes with 7 days of one-on-one chat with your consultant.",
      },
      {
        id: "window-start",
        q: "How does the consultant chat work?",
        a: "Your 7 days of chat begin as soon as your palette payment is confirmed and run continuously. A human consultant replies within 12 hours — no bots. Premium comes with 30 days.",
      },
      {
        id: "premium",
        q: "What’s the difference between Essential and Premium?",
        a: "Essential includes your full palette, tools and 7 days of chat. Premium adds a 30-minute video call with your consultant, 30 days of chat and a re-analysis guarantee: if your season doesn’t convince you, we redo it. Already have Essential? Upgrade and pay only the difference.",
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
      a: "Apps 100% automáticos costumam oscilar muito sob lâmpada amarela ou maquiagem. No Glowing, conferimos a qualidade da luz antes da cobrança, você pode sinalizar maquiagem, cabelo tingido ou luz interna, e toda cartela vem com 7 dias de chat com uma consultora de verdade para validar detalhes.",
    },
    {
      id: "skin-tones",
      q: "Funciona para todos os tons de pele e subtons neutros ou oliva?",
      a: "Sim. Ferramentas automáticas costumam simplificar peles negras, morenas ou com subtom oliva em poucas estações padrão. Aqui avaliamos temperatura, profundidade, croma e contraste em conjunto — e, no chat, uma consultora ajuda a ajustar nuances reais da sua pele.",
    },
    {
      id: "shopping-tools",
      q: "Como usar minha cartela na hora de comprar roupa ou batom?",
      a: "Dentro da sua análise você recebe a cartela de bolso 9:16 para salvar no celular, o espelho lado a lado (Usar × Evitar) na sua foto e o verificador “Combina comigo?” — basta apontar a câmera para uma roupa ou batom na loja para comparar com a sua paleta.",
    },
    {
      id: "no-subscription",
      q: "Tem assinatura ou cobrança recorrente?",
      a: "Não. É um pagamento único, feito só depois que sua foto passa pela conferência. Não existe renovação automática: sua cartela continua disponível em Minhas cartelas, já vem com 7 dias de chat com consultora, e você pode somar mais 7 dias em pagamento avulso quando quiser.",
    },
    {
      id: "team",
      q: "Quem faz a avaliação e me acompanha?",
      a: "O Glowing oferece a avaliação de colorimetria e a cartela. Uma consultora especialista da equipe responde o seu chat (em até 12h) e ajuda você a entender a cartela e experimentar combinações no dia a dia.",
    },
    {
      id: "palette",
      q: "O que vem na minha cartela?",
      a: "Sua cartela entre as 12 estações, uma explicação sobre suas características, ferramentas práticas (cartela de bolso e verificador de cor) e ideias para roupas e maquiagem. Encontre tudo em Minhas cartelas. Ela vem com 7 dias de chat individual com a consultora.",
    },
    {
      id: "window-start",
      q: "Como funciona o chat com a consultora?",
      a: "Os 7 dias de chat começam assim que o pagamento da cartela é confirmado e correm sem pausa. Quem responde é uma consultora humana, em até 12 horas, sem robô. No Premium, são 30 dias.",
    },
    {
      id: "premium",
      q: "Qual a diferença entre o Essencial e o Premium?",
      a: "O Essencial traz a cartela completa, as ferramentas e 7 dias de chat. O Premium soma uma videochamada de 30 min com a consultora, 30 dias de chat e garantia de reanálise: se a estação não te convencer, refazemos. Já tem o Essencial? Faça upgrade pagando só a diferença.",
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
