-- PV-04: catálogo explícito de competencias exigibles por componente y grado.
-- No contiene cargas de datos; la configuración se realizará posteriormente.
CREATE TABLE "componente_grado_competencia" (
  "componente_curricular_id" UUID NOT NULL,
  "grado_id" UUID NOT NULL,
  "competencia_id" UUID NOT NULL,
  "ciclo_aplicable" VARCHAR(30) NOT NULL,

  CONSTRAINT "pk_componente_grado_competencia"
    PRIMARY KEY ("componente_curricular_id", "grado_id", "competencia_id"),
  CONSTRAINT "fk_componente_grado_competencia_oferta"
    FOREIGN KEY ("componente_curricular_id", "grado_id")
    REFERENCES "componente_grado"("componente_curricular_id", "grado_id")
    ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "fk_componente_grado_competencia_competencia"
    FOREIGN KEY ("competencia_id")
    REFERENCES "competencia"("id")
    ON DELETE RESTRICT ON UPDATE NO ACTION
);

CREATE INDEX "ix_componente_grado_competencia_competencia_id"
  ON "componente_grado_competencia"("competencia_id");
