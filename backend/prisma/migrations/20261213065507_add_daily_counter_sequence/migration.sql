-- CreateTable
CREATE TABLE "DailyCounterSequence" (
    "id" TEXT NOT NULL,
    "counterId" TEXT NOT NULL,
    "queueDate" DATE NOT NULL,
    "lastNumber" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "DailyCounterSequence_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DailyCounterSequence_queueDate_idx" ON "DailyCounterSequence"("queueDate");

-- CreateIndex
CREATE UNIQUE INDEX "DailyCounterSequence_counterId_queueDate_key" ON "DailyCounterSequence"("counterId", "queueDate");

-- AddForeignKey
ALTER TABLE "DailyCounterSequence" ADD CONSTRAINT "DailyCounterSequence_counterId_fkey" FOREIGN KEY ("counterId") REFERENCES "Counter"("id") ON DELETE CASCADE ON UPDATE CASCADE;
