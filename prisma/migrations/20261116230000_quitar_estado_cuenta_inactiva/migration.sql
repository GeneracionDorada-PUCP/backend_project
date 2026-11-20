-- Quita el estado INACTIVA de la cuenta de usuario.
--
-- Nadie lo escribía (la cuenta solo se crea PENDIENTE, pasa a ACTIVA al cambiar la contraseña y la administración
-- la bloquea con BLOQUEADA) y el inicio de sesión lo trataba igual que BLOQUEADA: no dejaba entrar. El estado
-- «activo o inactivo» de un docente vive en docente.activo.
--
-- PostgreSQL no permite quitar un valor de un tipo enumerado: se crea el tipo sin él, se pasa la columna (cada
-- fila se convierte por el texto de su valor) y se reemplaza el tipo. Si alguna base aún tuviera cuentas
-- INACTIVA, primero pasan a BLOQUEADA, que es lo que ya significaban en la práctica. Solo actúa si INACTIVA
-- todavía existe, así que se puede repetir sin efecto.

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'estado_cuenta' AND e.enumlabel = 'INACTIVA'
  ) THEN
    UPDATE "cuenta_usuario" SET "estado" = 'BLOQUEADA' WHERE "estado" = 'INACTIVA';

    CREATE TYPE "estado_cuenta_new" AS ENUM ('PENDIENTE', 'ACTIVA', 'BLOQUEADA');

    ALTER TABLE "cuenta_usuario" ALTER COLUMN "estado" DROP DEFAULT;
    ALTER TABLE "cuenta_usuario"
      ALTER COLUMN "estado" TYPE "estado_cuenta_new" USING ("estado"::text::"estado_cuenta_new");

    ALTER TYPE "estado_cuenta" RENAME TO "estado_cuenta_old";
    ALTER TYPE "estado_cuenta_new" RENAME TO "estado_cuenta";
    DROP TYPE "estado_cuenta_old";

    ALTER TABLE "cuenta_usuario" ALTER COLUMN "estado" SET DEFAULT 'PENDIENTE';
  END IF;
END
$$;
