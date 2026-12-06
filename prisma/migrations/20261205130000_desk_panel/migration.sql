-- Painel da consultora (glowing-desk): idempotência/leitura em colunas próprias,
-- respostas rápidas editáveis, notas e etiquetas por cliente, desativação de equipe.

-- AlterTable
ALTER TABLE "User" ADD COLUMN "deactivatedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "DeskThread" ADD COLUMN "clientLastReadAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "DeskMessage" ADD COLUMN "idempotencyKey" TEXT;

-- CreateTable
CREATE TABLE "DeskQuickReply" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "ownerId" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DeskQuickReply_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientNote" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "authorId" TEXT,
    "body" TEXT NOT NULL,
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ClientTag" (
    "id" TEXT NOT NULL,
    "clientId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClientTag_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DeskQuickReply_ownerId_sortOrder_idx" ON "DeskQuickReply"("ownerId", "sortOrder");

-- CreateIndex
CREATE INDEX "ClientNote_clientId_createdAt_idx" ON "ClientNote"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "ClientTag_label_idx" ON "ClientTag"("label");

-- CreateIndex
CREATE UNIQUE INDEX "ClientTag_clientId_label_key" ON "ClientTag"("clientId", "label");

-- CreateIndex (NULLs não colidem: mensagens antigas sem chave seguem válidas)
CREATE UNIQUE INDEX "DeskMessage_threadId_idempotencyKey_key" ON "DeskMessage"("threadId", "idempotencyKey");

-- AddForeignKey
ALTER TABLE "DeskQuickReply" ADD CONSTRAINT "DeskQuickReply_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientNote" ADD CONSTRAINT "ClientNote_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientNote" ADD CONSTRAINT "ClientNote_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientTag" ADD CONSTRAINT "ClientTag_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientTag" ADD CONSTRAINT "ClientTag_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Data: os 5 modelos que eram fixos no código viram respostas da equipe (ownerId nulo).
-- Marcadores: {saudacao} → "Olá, Ana!" | {nome} | {cartela} → "cartela Inverno Frio" / "sua cartela" | {estacao}
INSERT INTO "DeskQuickReply" ("id", "title", "body", "ownerId", "sortOrder", "updatedAt") VALUES
  ('qr_team_welcome', 'Boas-vindas', '{saudacao} Que bom ter você por aqui. Podemos começar pela {cartela}. O que você gostaria de explorar primeiro: roupas, maquiagem ou cabelo?', NULL, 10, CURRENT_TIMESTAMP),
  ('qr_team_makeup', 'Maquiagem/batom', '{saudacao} Vamos olhar a {cartela} junto com o efeito que você quer no batom. Você prefere um tom discreto para o dia a dia ou um destaque?', NULL, 20, CURRENT_TIMESTAMP),
  ('qr_team_work', 'Trabalho/neutros', '{saudacao} Para usar a {cartela} no trabalho, podemos começar por um neutro e escolher uma cor para usar perto do rosto. Qual peça você usa mais?', NULL, 30, CURRENT_TIMESTAMP),
  ('qr_team_hair', 'Cabelo/tom', '{saudacao} Podemos usar a {cartela} como referência para conversar sobre o cabelo. Qual é seu tom atual e que tipo de mudança você imagina?', NULL, 40, CURRENT_TIMESTAMP),
  ('qr_team_closing', 'Fechamento gentil', '{saudacao} Espero que essas orientações ajudem você a aproveitar a {cartela}. Vale experimentar uma cor de cada vez com as peças que você já tem.', NULL, 50, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
