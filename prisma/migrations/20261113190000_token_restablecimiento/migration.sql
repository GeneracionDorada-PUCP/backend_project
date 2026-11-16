-- Enlaces de restablecimiento de contraseña. Solo se guarda el hash (SHA-256) del token aleatorio que viaja
-- en el correo, nunca el token. Un enlace sirve una vez (fecha_uso), vence a los pocos minutos
-- (fecha_expiracion) y se anula (fecha_anulacion) cuando otro lo reemplaza o la contraseña cambia por otro camino.
CREATE TABLE "token_restablecimiento" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "cuenta_usuario_id" UUID NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "fecha_creacion" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "fecha_expiracion" TIMESTAMPTZ(6) NOT NULL,
  "fecha_uso" TIMESTAMPTZ(6),
  "fecha_anulacion" TIMESTAMPTZ(6),

  CONSTRAINT "pk_token_restablecimiento" PRIMARY KEY ("id"),
  CONSTRAINT "fk_token_restablecimiento_cuenta_usuario"
    FOREIGN KEY ("cuenta_usuario_id") REFERENCES "cuenta_usuario"("id") ON DELETE CASCADE ON UPDATE NO ACTION
);

CREATE UNIQUE INDEX "uq_token_restablecimiento_token_hash" ON "token_restablecimiento"("token_hash");

-- Sirve a la consulta de los enlaces de una cuenta y al conteo de los emitidos en la última hora.
CREATE INDEX "ix_token_restablecimiento_cuenta_usuario_id_fecha_creacion"
  ON "token_restablecimiento"("cuenta_usuario_id", "fecha_creacion");
