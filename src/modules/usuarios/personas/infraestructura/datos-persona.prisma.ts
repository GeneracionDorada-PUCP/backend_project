import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { PrismaService } from '../../../../prisma/prisma.service.js';
import type { CambiosPersona } from '../dominio/reglas/cambios-persona.js';

/** Rechaza con conflicto un DNI que ya tiene una persona registrada. */
export async function validarDniLibre(
  prisma: Pick<PrismaService, 'persona'>,
  dni: string,
): Promise<void> {
  const personaDuplicada = await prisma.persona.findFirst({ where: { dni } });
  if (personaDuplicada) {
    throw new ConflictException(`Ya existe una persona registrada con el DNI '${dni}'`);
  }
}

/** Nombres de columna de la base para cada dato personal que se edita. */
function datosDeColumnas(cambios: CambiosPersona): Prisma.personaUpdateInput {
  const datos: Prisma.personaUpdateInput = {};
  if (cambios.nombres !== undefined) {
    datos.nombres = cambios.nombres;
  }
  if (cambios.apellidoPaterno !== undefined) {
    datos.apellido_paterno = cambios.apellidoPaterno;
  }
  if (cambios.apellidoMaterno !== undefined) {
    datos.apellido_materno = cambios.apellidoMaterno;
  }
  if (cambios.dni !== undefined) {
    datos.dni = cambios.dni;
  }
  if (cambios.fechaNacimiento !== undefined) {
    datos.fecha_nacimiento = cambios.fechaNacimiento;
  }
  if (cambios.genero !== undefined) {
    datos.genero = cambios.genero;
  }
  if (cambios.direccion !== undefined) {
    datos.direccion = cambios.direccion;
  }
  if (cambios.telefono !== undefined) {
    datos.telefono = cambios.telefono;
  }
  if (cambios.correo !== undefined) {
    datos.correo = cambios.correo;
  }
  return datos;
}

/**
 * Comprueba que un correo nuevo no lo tenga otra persona ni sea el acceso de otra cuenta, y cambia el acceso de la
 * cuenta de esta persona si la tiene (un estudiante no tiene).
 */
async function sincronizarCorreo(
  tx: Prisma.TransactionClient,
  personaId: string,
  correo: string,
): Promise<void> {
  const personaConCorreo = await tx.persona.findFirst({
    where: { correo, id: { not: personaId } },
  });
  if (personaConCorreo) {
    throw new ConflictException(
      `El correo '${correo}' ya se encuentra registrado para otra persona`,
    );
  }

  const cuenta = await tx.cuenta_usuario.findUnique({ where: { persona_id: personaId } });
  const cuentaExistente = await tx.cuenta_usuario.findFirst({
    where: { correo_acceso: correo, ...(cuenta ? { id: { not: cuenta.id } } : {}) },
  });
  if (cuentaExistente) {
    throw new ConflictException(`El correo '${correo}' ya pertenece a otra cuenta de usuario`);
  }

  if (cuenta && cuenta.correo_acceso !== correo) {
    await tx.cuenta_usuario.update({
      where: { id: cuenta.id },
      data: { correo_acceso: correo, fecha_modificacion: new Date() },
    });
  }
}

/**
 * Escribe los cambios de datos personales de una persona dentro de la transacción de quien edita su perfil. Lo
 * comparten docentes, estudiantes y apoderados.
 */
export async function escribirDatosDePersona(
  tx: Prisma.TransactionClient,
  personaId: string,
  cambios: CambiosPersona,
): Promise<void> {
  if (cambios.correo) {
    await sincronizarCorreo(tx, personaId, cambios.correo);
  }

  const datos = datosDeColumnas(cambios);
  if (Object.keys(datos).length > 0) {
    await tx.persona.update({ where: { id: personaId }, data: datos });
  }
}
