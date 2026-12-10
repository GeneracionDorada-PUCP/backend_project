-- Un entregable puede evaluar varias competencias. `entregable.competencia_id` sigue siendo la
-- principal, así que las asociaciones existentes se conservan sin cambios; esta tabla guarda solo
-- las adicionales. La clave primaria compuesta impide duplicar una asociación.
CREATE TABLE "entregable_competencia" (
    "entregable_id" UUID NOT NULL,
    "competencia_id" UUID NOT NULL,
    CONSTRAINT "pk_entregable_competencia" PRIMARY KEY ("entregable_id", "competencia_id")
);

CREATE INDEX "ix_entregable_competencia_competencia_id" ON "entregable_competencia"("competencia_id");

ALTER TABLE "entregable_competencia"
    ADD CONSTRAINT "fk_entregable_competencia_entregable" FOREIGN KEY ("entregable_id")
    REFERENCES "entregable"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

ALTER TABLE "entregable_competencia"
    ADD CONSTRAINT "fk_entregable_competencia_competencia" FOREIGN KEY ("competencia_id")
    REFERENCES "competencia"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
