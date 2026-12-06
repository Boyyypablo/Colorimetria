/**
 * Dados de demonstração SÓ para o Postgres local (docker compose --profile legacy-local).
 * Recusa rodar contra qualquer host que não seja 127.0.0.1/localhost.
 *
 *   DATABASE_URL=postgresql://…@127.0.0.1:5433/colometria npx tsx scripts/local-desk-demo-seed.ts
 */
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const url = process.env.DATABASE_URL ?? "";
let host = "";
try {
  host = new URL(url).hostname;
} catch {
  /* ignore */
}
if (host !== "127.0.0.1" && host !== "localhost") {
  console.error("Recusado: este seed só roda contra um Postgres local.");
  process.exit(1);
}

const prisma = new PrismaClient();
const H = 60 * 60 * 1000;
const now = Date.now();
const ago = (ms: number) => new Date(now - ms);

type ChatPlan = "open" | "expired" | "unpaid";

const CLIENTS: Array<{
  name: string;
  email: string;
  city: string;
  state: string;
  chat: ChatPlan;
  unread: number;
  status: "OPEN" | "WAITING" | "CLOSED";
  messages: Array<["CLIENT" | "CONSULTANT", string, number]>;
}> = [
  {
    name: "Ana Ribeiro",
    email: "ana.demo@local.test",
    city: "São Paulo",
    state: "SP",
    chat: "open",
    unread: 2,
    status: "WAITING",
    messages: [
      ["CLIENT", "Oi! Recebi a cartela, fiquei com dúvida sobre o dourado.", 20 * H],
      ["CONSULTANT", "Oi, Ana! O dourado suave funciona bem para você, evite só o amarelado.", 19 * H],
      ["CLIENT", "E batom? Posso usar vermelho?", 2 * H],
      ["CLIENT", "Pensei em um vermelho mais fechado.", 1.5 * H],
    ],
  },
  {
    name: "Beatriz Souza",
    email: "beatriz.demo@local.test",
    city: "Rio de Janeiro",
    state: "RJ",
    chat: "expired",
    unread: 1,
    status: "WAITING",
    messages: [
      ["CLIENT", "Bom dia! Comprei uma blusa verde-oliva, combina?", 120 * H],
      ["CONSULTANT", "Combina sim, é um dos seus tons-chave.", 118 * H],
      ["CLIENT", "Obrigada! Mais uma pergunta sobre o cabelo…", 10 * H],
    ],
  },
  {
    name: "Carla Mendes",
    email: "carla.demo@local.test",
    city: "Belo Horizonte",
    state: "MG",
    chat: "unpaid",
    unread: 0,
    status: "OPEN",
    messages: [["CLIENT", "Olá, gostaria de entender a minha estação.", 30 * H]],
  },
  {
    name: "Daniela Costa",
    email: "daniela.demo@local.test",
    city: "Curitiba",
    state: "PR",
    chat: "open",
    unread: 0,
    status: "OPEN",
    messages: [
      ["CLIENT", "Adorei a análise!", 6 * H],
      ["CONSULTANT", "Que bom! Qualquer dúvida estou por aqui.", 5 * H],
    ],
  },
  {
    name: "Elisa Martins",
    email: "elisa.demo@local.test",
    city: "Recife",
    state: "PE",
    chat: "open",
    unread: 3,
    status: "WAITING",
    messages: [
      ["CLIENT", "Oi, tudo bem?", 3 * H],
      ["CLIENT", "Queria saber sobre acessórios prateados.", 2.9 * H],
      ["CLIENT", "E se posso usar preto.", 2.8 * H],
    ],
  },
];

async function main() {
  const password = (process.env.DEMO_PASSWORD || "teste123@@").trim();
  const passwordHash = await bcrypt.hash(password, 12);

  const consultant = await prisma.user.upsert({
    where: { email: "consultora.glowing@desk.test" },
    create: {
      email: "consultora.glowing@desk.test",
      name: "Consultora Glowing",
      passwordHash,
      role: "ADMIN",
      emailVerifiedAt: new Date(),
    },
    update: { passwordHash, role: "ADMIN" },
  });

  const seasons = await prisma.seasonPalette.findMany({ select: { id: true, namePt: true } });
  if (seasons.length === 0) throw new Error("Rode o seed principal antes (paletas).");

  for (const [i, c] of CLIENTS.entries()) {
    const user = await prisma.user.upsert({
      where: { email: c.email },
      create: {
        email: c.email,
        name: c.name,
        passwordHash,
        role: "USER",
        city: c.city,
        state: c.state,
        about: "Busco entender quais cores valorizam meu rosto.",
        emailVerifiedAt: new Date(),
        lgpdConsentAt: new Date(),
      },
      update: {},
    });

    const existing = await prisma.analysis.findFirst({ where: { userId: user.id } });
    if (existing) continue;

    const season = seasons[i % seasons.length];
    const analysis = await prisma.analysis.create({
      data: {
        userId: user.id,
        imagePath: `${user.id}/demo.jpg`,
        status: "READY",
        seasonId: season.id,
        confidence: 0.82 - i * 0.04,
        undertoneLabel: i % 2 ? "frio" : "quente",
        goals: ["harmonia", "roupas"],
        intention: "Quero valorizar o olhar.",
        createdAt: ago(200 * H),
      },
    });

    await prisma.paymentOrder.create({
      data: {
        userId: user.id,
        sku: "ANALYSIS",
        amountCents: 15000,
        status: "PAID",
        analysisId: analysis.id,
        paidAt: ago(190 * H),
      },
    });
    if (c.chat !== "unpaid") {
      await prisma.paymentOrder.create({
        data: {
          userId: user.id,
          sku: "CHAT_EXTENSION",
          amountCents: 7000,
          status: "PAID",
          analysisId: analysis.id,
          paidAt: c.chat === "open" ? ago(24 * H) : ago(130 * H),
        },
      });
    }

    const review = await prisma.deskReview.create({
      data: {
        analysisId: analysis.id,
        clientLabel: c.name,
        seasonName: season.namePt,
        status: i === 2 ? "PENDING" : "REPORT_SENT",
        assignedConsultantId: consultant.id,
        reportSentAt: i === 2 ? null : ago(150 * H),
        autoReport: {
          summary: `Cliente abriu conversa sobre a cartela ${season.namePt}.`,
          seasonName: season.namePt,
          tips: ["Prefira tons médios perto do rosto.", "Metais dourados suaves."],
        },
      },
    });

    const last = c.messages[c.messages.length - 1];
    const thread = await prisma.deskThread.create({
      data: {
        analysisId: analysis.id,
        reviewId: review.id,
        clientLabel: c.name,
        status: c.status,
        assignedConsultantId: consultant.id,
        unreadForConsultant: c.unread,
        lastMessageAt: ago(last[2]),
        clientLastReadAt: ago(last[2] + H),
        createdAt: ago(c.messages[0][2]),
      },
    });

    for (const [role, body, at] of c.messages) {
      await prisma.deskMessage.create({
        data: {
          threadId: thread.id,
          role,
          body,
          authorId: role === "CONSULTANT" ? consultant.id : user.id,
          createdAt: ago(at),
        },
      });
    }
  }

  console.log(`Demo local OK: ${CLIENTS.length} clientes, consultora.glowing@desk.test (ADMIN local).`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
