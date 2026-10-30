CREATE TYPE "estado_exoneracion" AS ENUM ('PENDIENTE', 'AUTORIZADA', 'RECHAZADA', 'REVOCADA');
CREATE TYPE "alcance_exoneracion" AS ENUM ('AREA', 'COMPETENCIA', 'ENTREGABLE');

CREATE TABLE "exoneracion" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "matricula_id" UUID NOT NULL,
  "area_curricular_id" UUID NOT NULL,
  "alcance" "alcance_exoneracion" NOT NULL,
  "clave_alcance" VARCHAR(120) NOT NULL,
  "competencia_id" UUID,
  "entregable_id" UUID,
  "estado" "estado_exoneracion" NOT NULL DEFAULT 'PENDIENTE',
  "fecha_inicio" DATE NOT NULL,
  "fecha_fin" DATE,
  "motivo" TEXT,
  "solicitada_por_id" UUID NOT NULL,
  "autorizada_por_id" UUID,
  "fecha_autorizacion" TIMESTAMPTZ(6),
  "revocada_por_id" UUID,
  "fecha_revocacion" TIMESTAMPTZ(6),
  "fecha_creacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fecha_modificacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "pk_exoneracion" PRIMARY KEY ("id"),
  CONSTRAINT "ck_exoneracion_fechas" CHECK ("fecha_fin" IS NULL OR "fecha_fin" >= "fecha_inicio"),
  CONSTRAINT "ck_exoneracion_alcance" CHECK (
    ("alcance" = 'AREA' AND "competencia_id" IS NULL AND "entregable_id" IS NULL)
    OR ("alcance" = 'COMPETENCIA' AND "competencia_id" IS NOT NULL AND "entregable_id" IS NULL)
    OR ("alcance" = 'ENTREGABLE' AND "entregable_id" IS NOT NULL)
  ),
  CONSTRAINT "ck_exoneracion_autorizacion_trazable" CHECK (
    ("estado" = 'AUTORIZADA' AND "autorizada_por_id" IS NOT NULL AND "fecha_autorizacion" IS NOT NULL)
    OR ("estado" <> 'AUTORIZADA' AND "autorizada_por_id" IS NULL AND "fecha_autorizacion" IS NULL)
  ),
  CONSTRAINT "ck_exoneracion_revocacion_trazable" CHECK (
    ("estado" = 'REVOCADA' AND "revocada_por_id" IS NOT NULL AND "fecha_revocacion" IS NOT NULL)
    OR ("estado" <> 'REVOCADA' AND "revocada_por_id" IS NULL AND "fecha_revocacion" IS NULL)
  ),
  CONSTRAINT "fk_exoneracion_matricula"
    FOREIGN KEY ("matricula_id") REFERENCES "matricula"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_exoneracion_area_curricular"
    FOREIGN KEY ("area_curricular_id") REFERENCES "area_curricular"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_exoneracion_competencia"
    FOREIGN KEY ("competencia_id") REFERENCES "competencia"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_exoneracion_entregable"
    FOREIGN KEY ("entregable_id") REFERENCES "entregable"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_exoneracion_solicitada_por"
    FOREIGN KEY ("solicitada_por_id") REFERENCES "cuenta_usuario"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_exoneracion_autorizada_por"
    FOREIGN KEY ("autorizada_por_id") REFERENCES "cuenta_usuario"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
  CONSTRAINT "fk_exoneracion_revocada_por"
    FOREIGN KEY ("revocada_por_id") REFERENCES "cuenta_usuario"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "uq_exoneracion_matricula_clave_inicio"
  ON "exoneracion" ("matricula_id", "clave_alcance", "fecha_inicio");
CREATE INDEX "ix_exoneracion_matricula_estado" ON "exoneracion" ("matricula_id", "estado");
CREATE INDEX "ix_exoneracion_area_curricular_id" ON "exoneracion" ("area_curricular_id");
CREATE INDEX "ix_exoneracion_competencia_id" ON "exoneracion" ("competencia_id");
CREATE INDEX "ix_exoneracion_entregable_id" ON "exoneracion" ("entregable_id");
