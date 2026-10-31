-- PV-01/PV-06: una única fuente oficial por matrícula, competencia y período.
CREATE TYPE "estado_resultado_competencia" AS ENUM ('CALIFICADO', 'PENDIENTE', 'EXONERADO_SIN_NOTA', 'NO_VERIFICABLE');

ALTER TABLE "nota_competencia_periodo"
  ALTER COLUMN "nivel_logro_id" DROP NOT NULL,
  ALTER COLUMN "promedio_ordinal" DROP NOT NULL,
  ALTER COLUMN "promedio_ordinal" TYPE DECIMAL(6,4),
  ADD COLUMN "valor_numerico" DECIMAL(6,4),
  ADD COLUMN "estado" "estado_resultado_competencia" NOT NULL DEFAULT 'PENDIENTE';

-- Filas históricas ya tenían nivel y ordinal; conservan su significado como calificadas.
UPDATE "nota_competencia_periodo"
SET "estado" = 'CALIFICADO'
WHERE "nivel_logro_id" IS NOT NULL;
