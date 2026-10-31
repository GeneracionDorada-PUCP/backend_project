-- Persists the completion state of a course assignment for an academic period.
CREATE TYPE "estado_asignacion_periodo_enum" AS ENUM ('EN_PROCESO', 'FINALIZADO');

CREATE TABLE "estado_asignacion_periodo" (
  "asignacion_curso_id" UUID NOT NULL,
  "periodo_academico_id" UUID NOT NULL,
  "estado" "estado_asignacion_periodo_enum" NOT NULL DEFAULT 'EN_PROCESO',
  "finalizado_por_id" UUID,
  "fecha_finalizacion" TIMESTAMPTZ(6),

  CONSTRAINT "pk_estado_asignacion_periodo" PRIMARY KEY ("asignacion_curso_id", "periodo_academico_id"),
  CONSTRAINT "fk_estado_asignacion_periodo_asignacion_curso"
    FOREIGN KEY ("asignacion_curso_id") REFERENCES "asignacion_curso"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_estado_asignacion_periodo_periodo_academico"
    FOREIGN KEY ("periodo_academico_id") REFERENCES "periodo_academico"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_estado_asignacion_periodo_finalizado_por"
    FOREIGN KEY ("finalizado_por_id") REFERENCES "cuenta_usuario"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE INDEX "ix_estado_asignacion_periodo_periodo_academico_id"
  ON "estado_asignacion_periodo"("periodo_academico_id");

CREATE INDEX "ix_estado_asignacion_periodo_finalizado_por_id"
  ON "estado_asignacion_periodo"("finalizado_por_id");
