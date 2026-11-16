-- AC-H27: conserva la decisión calculada y la política normativa aplicada.
ALTER TYPE "tipo_resultado_promocion" RENAME TO "tipo_resultado_promocion_old";
CREATE TYPE "tipo_resultado_promocion" AS ENUM (
  'PROMOVIDO',
  'REQUIERE_RECUPERACION',
  'PERMANECE',
  'PENDIENTE_VALIDACION',
  'NO_PROMOVIDO'
);

ALTER TABLE "resultado_promocion"
  ALTER COLUMN "resultado" TYPE "tipo_resultado_promocion"
  USING "resultado"::text::"tipo_resultado_promocion";
DROP TYPE "tipo_resultado_promocion_old";

ALTER TABLE "resultado_promocion"
  ADD COLUMN "politica_promocion_id" UUID,
  ADD COLUMN "detalle" JSONB;

UPDATE "resultado_promocion" resultado
SET "politica_promocion_id" = anio_escolar.politica_promocion_id,
    "detalle" = '{}'::jsonb
FROM "matricula" matricula
JOIN "anio_escolar" anio_escolar ON anio_escolar.id = matricula.anio_escolar_id
WHERE matricula.id = resultado.matricula_id;

ALTER TABLE "resultado_promocion"
  ADD CONSTRAINT "fk_resultado_promocion_politica_promocion"
  FOREIGN KEY ("politica_promocion_id") REFERENCES "politica_promocion"("id")
  ON DELETE RESTRICT ON UPDATE NO ACTION;

CREATE INDEX "ix_resultado_promocion_politica_promocion_id"
  ON "resultado_promocion"("politica_promocion_id");
