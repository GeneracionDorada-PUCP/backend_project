-- CreateTable
CREATE TABLE "evaluacion_tutoria" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "matricula_id" UUID NOT NULL,
    "periodo_academico_id" UUID NOT NULL,
    "docente_tutor_id" UUID NOT NULL,
    "conducta" VARCHAR(2),
    "apreciacion" TEXT,
    "fecha_registro" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fecha_modificacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_evaluacion_tutoria" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_evaluacion_tutoria_matricula_periodo" ON "evaluacion_tutoria"("matricula_id", "periodo_academico_id");

-- CreateIndex
CREATE INDEX "ix_evaluacion_tutoria_matricula_id" ON "evaluacion_tutoria"("matricula_id");

-- CreateIndex
CREATE INDEX "ix_evaluacion_tutoria_periodo_academico_id" ON "evaluacion_tutoria"("periodo_academico_id");

-- CreateIndex
CREATE INDEX "ix_evaluacion_tutoria_docente_tutor_id" ON "evaluacion_tutoria"("docente_tutor_id");

-- AddForeignKey
ALTER TABLE "evaluacion_tutoria" ADD CONSTRAINT "fk_evaluacion_tutoria_docente" FOREIGN KEY ("docente_tutor_id") REFERENCES "docente"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "evaluacion_tutoria" ADD CONSTRAINT "fk_evaluacion_tutoria_matricula" FOREIGN KEY ("matricula_id") REFERENCES "matricula"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "evaluacion_tutoria" ADD CONSTRAINT "fk_evaluacion_tutoria_periodo_academico" FOREIGN KEY ("periodo_academico_id") REFERENCES "periodo_academico"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

