-- Baja lógica del docente: fecha en que se le retiró el perfil de docente. Es opcional (NULL = perfil vigente),
-- igual que en apoderado y estudiante, y ningún código existente la lee, así que es compatible hacia atrás.
ALTER TABLE "docente"
  ADD COLUMN "fecha_eliminacion" TIMESTAMPTZ(6);
