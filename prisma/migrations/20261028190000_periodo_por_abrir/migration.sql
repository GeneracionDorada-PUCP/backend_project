-- Adds the approved pre-opening state without rewriting historical rows.
ALTER TYPE "estado_periodo" ADD VALUE IF NOT EXISTS 'POR_ABRIR';
