-- Espacios del colegio: aulas y salas con nombre, tipo, capacidad y uso.
--
-- Hasta ahora la capacidad vivía suelta como `aforo` en la sección y no existía el aula. Se agrega:
--   * `espacio`: aula o sala física (aula, laboratorio, sala de música…). «Desactivar» no la borra (`activo`).
--   * `seccion_grado_anio.espacio_id`: el aula base de la sección. Un aula base no la comparten dos secciones el
--     mismo año.
--   * `bloque_horario.espacio_id`: el espacio donde se da esa clase (por ejemplo, la sala de música). Si queda
--     vacío, la clase se da en el aula base de la sección. Un espacio no puede estar en dos clases a la misma
--     hora (las franjas son las del año y las comparten todas las secciones).
--
-- Solo agrega: no cambia ni borra datos y `aforo` queda como está (tope de matrícula de la sección).

-- CreateEnum
CREATE TYPE "tipo_espacio" AS ENUM (
  'AULA',
  'LABORATORIO',
  'SALA_DE_COMPUTO',
  'SALA_DE_MUSICA',
  'TALLER',
  'AUDITORIO',
  'CANCHA',
  'OTRO'
);

-- CreateTable
CREATE TABLE "espacio" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "nombre" VARCHAR(100) NOT NULL,
  "tipo" "tipo_espacio" NOT NULL,
  "descripcion" TEXT,
  "capacidad" INTEGER NOT NULL,
  "activo" BOOLEAN NOT NULL DEFAULT true,
  "fecha_creacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fecha_modificacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "pk_espacio" PRIMARY KEY ("id"),
  CONSTRAINT "ck_espacio_capacidad" CHECK ("capacidad" > 0)
);

-- CreateIndex
CREATE UNIQUE INDEX "uq_espacio_nombre" ON "espacio"("nombre");

-- AlterTable
ALTER TABLE "bloque_horario" ADD COLUMN "espacio_id" UUID;

-- AlterTable
ALTER TABLE "seccion_grado_anio" ADD COLUMN "espacio_id" UUID;

-- CreateIndex
CREATE INDEX "ix_bloque_horario_espacio_id" ON "bloque_horario"("espacio_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_bloque_horario_espacio_dia_franja"
  ON "bloque_horario"("espacio_id", "dia_semana", "franja_horaria_id");

-- CreateIndex
CREATE INDEX "ix_seccion_grado_anio_espacio_id" ON "seccion_grado_anio"("espacio_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_seccion_grado_anio_anio_escolar_id_espacio_id"
  ON "seccion_grado_anio"("anio_escolar_id", "espacio_id");

-- AddForeignKey
ALTER TABLE "bloque_horario"
  ADD CONSTRAINT "fk_bloque_horario_espacio"
  FOREIGN KEY ("espacio_id") REFERENCES "espacio"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "seccion_grado_anio"
  ADD CONSTRAINT "fk_seccion_grado_anio_espacio"
  FOREIGN KEY ("espacio_id") REFERENCES "espacio"("id") ON DELETE RESTRICT ON UPDATE NO ACTION;
