-- CreateTable
CREATE TABLE "StoreConfiguration" (
    "id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StoreConfiguration_pkey" PRIMARY KEY ("id")
);

