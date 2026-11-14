-- Fecha y hora del último cambio de contraseña. La estrategia JWT rechaza los tokens emitidos antes de
-- esa fecha, así que cambiar o recuperar la contraseña cierra las demás sesiones de la cuenta.
-- Es opcional: una cuenta que nunca cambió su contraseña queda en NULL y no se le rechaza ningún token.
ALTER TABLE "cuenta_usuario"
  ADD COLUMN "contrasena_cambiada_en" TIMESTAMPTZ(6);
