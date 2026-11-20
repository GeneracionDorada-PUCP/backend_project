-- AD-H01 / AD-H14: el estudiante retirado no continúa automáticamente al año siguiente.
-- ADD VALUE no puede usarse dentro de la misma transacción que lo consume; aquí solo se declara.
ALTER TYPE "estado_matricula" ADD VALUE IF NOT EXISTS 'RETIRADO';

ALTER TABLE "matricula"
  ADD COLUMN "fecha_retiro" DATE,
  ADD COLUMN "motivo_retiro" VARCHAR(250);

-- AD-H11: fecha de publicación del cobro adicional, para ordenar el listado del administrador.
ALTER TABLE "cobro_extracurricular"
  ADD COLUMN "fecha_creacion" TIMESTAMPTZ(6) NOT NULL DEFAULT now();

-- AD-H12: el reporte de pagos filtra por tipo y estado de la obligación dentro del año.
CREATE INDEX IF NOT EXISTS "ix_obligacion_pago_anio_tipo_estado"
  ON "obligacion_pago"("anio_escolar_id", "tipo_pago", "estado_obligacion");
