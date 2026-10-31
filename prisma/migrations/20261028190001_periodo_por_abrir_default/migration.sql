-- The enum value must be committed before it can be used as a column default in PostgreSQL.
ALTER TABLE "periodo_academico"
  ALTER COLUMN "estado" SET DEFAULT 'POR_ABRIR';
