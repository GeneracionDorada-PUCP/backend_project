-- Rango de fechas en que las familias pueden iniciar y enviar la matrícula del año escolar
ALTER TABLE "anio_escolar" ADD COLUMN "fecha_inicio_matricula" DATE;
ALTER TABLE "anio_escolar" ADD COLUMN "fecha_fin_matricula" DATE;

-- La sección la confirma el encargado antes de emitir la orden de pago; una sección provisional
-- (registrada solo para guardar el grado) no basta para generar la orden
ALTER TABLE "matricula" ADD COLUMN "seccion_confirmada" BOOLEAN NOT NULL DEFAULT false;
UPDATE "matricula" m SET "seccion_confirmada" = true
WHERE m."seccion_grado_anio_id" IS NOT NULL
  AND EXISTS (SELECT 1 FROM "obligacion_pago" o WHERE o."matricula_id" = m."id");
