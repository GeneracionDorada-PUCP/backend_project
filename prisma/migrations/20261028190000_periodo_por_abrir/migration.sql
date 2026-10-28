-- Adds the approved pre-opening state without rewriting historical rows.
ALTER TYPE "estado_periodo" ADD VALUE IF NOT EXISTS 'POR_ABRIR';

ALTER TABLE "periodo_academico"
  ALTER COLUMN "estado" SET DEFAULT 'POR_ABRIR';
