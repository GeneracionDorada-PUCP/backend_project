-- AlterEnum
BEGIN;
CREATE TYPE "estado_matricula_new" AS ENUM ('PENDIENTE', 'CONFIRMADA', 'ANULADA');
ALTER TABLE "public"."matricula" ALTER COLUMN "estado" DROP DEFAULT;
ALTER TABLE "matricula" ALTER COLUMN "estado" TYPE "estado_matricula_new" USING ("estado"::text::"estado_matricula_new");
ALTER TYPE "estado_matricula" RENAME TO "estado_matricula_old";
ALTER TYPE "estado_matricula_new" RENAME TO "estado_matricula";
DROP TYPE IF EXISTS "public"."estado_matricula_old";
ALTER TABLE "matricula" ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "estado_resultado_competencia_new" AS ENUM ('CALIFICADO', 'PENDIENTE', 'EXONERADO_SIN_NOTA', 'NO_VERIFICABLE');
ALTER TABLE "public"."nota_competencia_periodo" ALTER COLUMN "estado" DROP DEFAULT;
ALTER TABLE "nota_competencia_periodo" ALTER COLUMN "estado" TYPE "estado_resultado_competencia_new" USING ("estado"::text::"estado_resultado_competencia_new");
ALTER TYPE "estado_resultado_competencia" RENAME TO "estado_resultado_competencia_old";
ALTER TYPE "estado_resultado_competencia_new" RENAME TO "estado_resultado_competencia";
DROP TYPE IF EXISTS "public"."estado_resultado_competencia_old";
ALTER TABLE "nota_competencia_periodo" ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE';
COMMIT;

-- DropForeignKey
ALTER TABLE "nota_competencia_anual" DROP CONSTRAINT IF EXISTS "fk_nota_competencia_anual_registrado_por";

-- DropForeignKey
ALTER TABLE "resultado_promocion" DROP CONSTRAINT IF EXISTS "fk_resultado_promocion_politica_promocion";

-- DropIndex
DROP INDEX IF EXISTS "ix_nota_competencia_anual_registrado_por_id";

-- DropIndex
DROP INDEX IF EXISTS "ix_obligacion_pago_anio_tipo_estado";

-- AlterTable
ALTER TABLE "cobro_extracurricular" DROP COLUMN IF EXISTS "fecha_creacion";

-- AlterTable
ALTER TABLE "docente" DROP COLUMN IF EXISTS "fecha_eliminacion";

-- AlterTable
ALTER TABLE "matricula" DROP COLUMN IF EXISTS "fecha_retiro",
DROP COLUMN IF EXISTS "motivo_retiro";

-- AlterTable
ALTER TABLE "nota_competencia_anual" DROP COLUMN IF EXISTS "registrado_por_id";

-- AddForeignKey
ALTER TABLE "resultado_promocion" ADD CONSTRAINT "fk_resultado_promocion_politica_promocion" FOREIGN KEY ("politica_promocion_id") REFERENCES "politica_promocion"("id") ON DELETE SET NULL ON UPDATE NO ACTION;
