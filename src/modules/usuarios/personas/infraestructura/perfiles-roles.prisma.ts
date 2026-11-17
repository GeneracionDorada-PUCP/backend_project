import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { estado_anio_escolar, Prisma } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { fechaEnLima } from '../../../../common/fechas/fecha-en-lima.js';
import type { CambioDeRoles } from '../dominio/puertos/repositorio-roles.js';
import {
  CODIGO_CAMBIO_ROLES_RECHAZADO,
  MENSAJE_CAMBIO_ROLES_RECHAZADO,
  MotivoRechazo,
  type PerfilGestionado,
  type Rechazo,
} from '../dominio/tipos/roles.types.js';

/** Año escolar que sigue vigente para los bloqueos: cualquiera que no esté cerrado. */
const ANIO_NO_CERRADO = { activo: { not: estado_anio_escolar.CERRADO } };

/** Lo que las consultas de bloqueo necesitan del cliente, sea el servicio o una transacción. */
export type ClienteDeBloqueos = Pick<
  Prisma.TransactionClient,
  'seccion_grado_anio' | 'asignacion_curso' | 'estudiante'
>;

const MENSAJE_CODIGO_DOCENTE_REPETIDO =
  'No se pudo asignar el código del docente porque otro registro lo tomó a la vez. Intente de nuevo.';
const MENSAJE_APODERADO_REPETIDO = 'La persona ya tiene un perfil de apoderado vigente.';

/** Indica si el docente es tutor de una sección de un año escolar no cerrado. */
export async function esTutorVigente(
  cliente: ClienteDeBloqueos,
  docenteId: string,
): Promise<boolean> {
  const secciones = await cliente.seccion_grado_anio.count({
    where: { tutor_docente_id: docenteId, anio_escolar: ANIO_NO_CERRADO },
  });
  return secciones > 0;
}

/** Cuenta las clases del docente en horarios de secciones de años escolares no cerrados. */
export function contarClasesVigentes(
  cliente: ClienteDeBloqueos,
  docenteId: string,
): Promise<number> {
  return cliente.asignacion_curso.count({
    where: {
      docente_id: docenteId,
      horario: { seccion_grado_anio: { anio_escolar: ANIO_NO_CERRADO } },
    },
  });
}

/** Cuenta los estudiantes (no eliminados) cuyo único apoderado vigente es la persona indicada. */
export function contarEstudiantesSoloConApoderado(
  cliente: ClienteDeBloqueos,
  personaId: string,
): Promise<number> {
  return cliente.estudiante.count({
    where: {
      fecha_eliminacion: null,
      estudiante_apoderado: {
        some: { apoderado: { persona_id: personaId, fecha_eliminacion: null } },
        none: { apoderado: { persona_id: { not: personaId }, fecha_eliminacion: null } },
      },
    },
  });
}

/** Bloqueo vigente para dar de baja el perfil de docente, o null; la tutoría pesa más que las clases. */
async function bloqueoDeDocente(
  tx: Prisma.TransactionClient,
  personaId: string,
): Promise<Rechazo | null> {
  const docente = await tx.docente.findUnique({
    where: { persona_id: personaId },
    select: { id: true, fecha_eliminacion: true },
  });
  if (docente === null || docente.fecha_eliminacion !== null) {
    return null;
  }
  if (await esTutorVigente(tx, docente.id)) {
    return { rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_ES_TUTOR };
  }
  const clases = await contarClasesVigentes(tx, docente.id);
  return clases > 0
    ? { rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS, cantidad: clases }
    : null;
}

/** Bloqueo vigente para dar de baja el perfil de apoderado, o null. */
async function bloqueoDeApoderado(
  tx: Prisma.TransactionClient,
  personaId: string,
): Promise<Rechazo | null> {
  const estudiantes = await contarEstudiantesSoloConApoderado(tx, personaId);
  return estudiantes > 0
    ? {
        rol: Rol.APODERADO,
        motivo: MotivoRechazo.APODERADO_UNICO_DE_ESTUDIANTES,
        cantidad: estudiantes,
      }
    : null;
}

/**
 * Vuelve a comprobar, ya dentro de la transacción, los bloqueos de las bajas pedidas: lo que se leyó
 * al armar la vista pudo cambiar (por ejemplo, una clase asignada después). Lanza 422 con el mismo
 * cuerpo que el rechazo del dominio si alguno se cumple.
 */
export async function exigirBajasSinBloqueo(
  tx: Prisma.TransactionClient,
  personaId: string,
  perfiles: readonly PerfilGestionado[],
): Promise<void> {
  const rechazos: Rechazo[] = [];
  if (perfiles.includes(Rol.DOCENTE)) {
    rechazos.push(...[await bloqueoDeDocente(tx, personaId)].filter((r) => r !== null));
  }
  if (perfiles.includes(Rol.APODERADO)) {
    rechazos.push(...[await bloqueoDeApoderado(tx, personaId)].filter((r) => r !== null));
  }
  if (rechazos.length > 0) {
    throw new UnprocessableEntityException({
      message: MENSAJE_CAMBIO_ROLES_RECHAZADO,
      codigo: CODIGO_CAMBIO_ROLES_RECHAZADO,
      detalle: rechazos,
    });
  }
}

/** Ejecuta una creación y convierte la violación de una restricción única en un 409 con el mensaje dado. */
async function crearOConflicto<T>(creacion: Promise<T>, mensaje: string): Promise<T> {
  try {
    return await creacion;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(mensaje);
    }
    throw error;
  }
}

/**
 * Los cursos elegidos deben existir (404) y no pertenecer a un área curricular no vigente (400). Sirve
 * tanto dentro de la transacción de roles como para la validación previa del alta de personas.
 */
export async function validarCursos(
  tx: Pick<Prisma.TransactionClient, 'componente_curricular'>,
  cursosIds: readonly string[],
): Promise<void> {
  if (cursosIds.length === 0) {
    return;
  }
  const cursos = await tx.componente_curricular.findMany({
    where: { id: { in: [...cursosIds] }, fecha_eliminacion: null },
    select: { id: true, area_curricular: { select: { vigencia: true } } },
  });
  const encontrados = new Set(cursos.map((curso) => curso.id));
  const faltantes = cursosIds.filter((id) => !encontrados.has(id));
  if (faltantes.length > 0) {
    throw new NotFoundException(`Los siguientes cursos no existen: ${faltantes.join(', ')}`);
  }
  const noVigentes = cursos.filter((curso) => curso.area_curricular?.vigencia === false);
  if (noVigentes.length > 0) {
    const ids = noVigentes.map((curso) => curso.id).join(', ');
    throw new BadRequestException(`Los siguientes cursos pertenecen a áreas no vigentes: ${ids}`);
  }
}

/**
 * Código del docente nuevo: `DOC-AAAA-NNN` con el año actual y la secuencia siguiente a la mayor ya
 * usada ese año. El bloqueo de la transacción serializa los cambios de roles, pero no el alta de
 * docentes de otro módulo: si dos toman el mismo número, la restricción única lo rechaza (409).
 */
async function siguienteCodigoDeDocente(
  tx: Prisma.TransactionClient,
  anio: string,
): Promise<string> {
  const prefijo = `DOC-${anio}-`;
  const existentes = await tx.docente.findMany({
    where: { codigo_docente: { startsWith: prefijo } },
    select: { codigo_docente: true },
  });
  const secuencias = existentes
    .map(({ codigo_docente }) => Number(codigo_docente.slice(prefijo.length)))
    .filter(Number.isInteger);
  return `${prefijo}${String(Math.max(0, ...secuencias) + 1).padStart(3, '0')}`;
}

/** Deja como cursos que puede enseñar los elegidos; conserva los que tienen clases históricas. */
async function reemplazarCursos(
  tx: Prisma.TransactionClient,
  docenteId: string,
  cursosIds: readonly string[],
  reactivado: boolean,
): Promise<void> {
  if (reactivado) {
    // Un curso con asignaciones (aunque sean de años cerrados) no se puede borrar sin romper su historial.
    await tx.docente_componente.deleteMany({
      where: {
        docente_id: docenteId,
        componente_curricular_id: { notIn: [...cursosIds] },
        asignacion_curso: { none: {} },
      },
    });
  }
  if (cursosIds.length > 0) {
    await tx.docente_componente.createMany({
      data: cursosIds.map((cursoId) => ({
        docente_id: docenteId,
        componente_curricular_id: cursoId,
      })),
      skipDuplicates: true,
    });
  }
}

/** Crea el perfil de un docente que la persona nunca tuvo, con su código y los cursos elegidos. */
async function crearDocente(
  tx: Prisma.TransactionClient,
  personaId: string,
  cursosIds: readonly string[],
  hoy: string,
): Promise<void> {
  const creado = await crearOConflicto(
    tx.docente.create({
      data: {
        persona_id: personaId,
        codigo_docente: await siguienteCodigoDeDocente(tx, hoy.slice(0, 4)),
        fecha_ingreso: new Date(`${hoy}T00:00:00.000Z`),
        activo: true,
      },
      select: { id: true },
    }),
    MENSAJE_CODIGO_DOCENTE_REPETIDO,
  );
  await reemplazarCursos(tx, creado.id, cursosIds, false);
}

/** Reactiva el perfil dado de baja: conserva el código, la fecha de ingreso pasa a hoy y los cursos se reemplazan. */
async function reactivarDocente(
  tx: Prisma.TransactionClient,
  docenteId: string,
  cursosIds: readonly string[],
  hoy: string,
  ahora: Date,
): Promise<void> {
  await tx.docente.update({
    where: { id: docenteId },
    data: {
      activo: true,
      fecha_eliminacion: null,
      fecha_ingreso: new Date(`${hoy}T00:00:00.000Z`),
      fecha_modificacion: ahora,
    },
  });
  await reemplazarCursos(tx, docenteId, cursosIds, true);
}

/** Crea el perfil de docente si la persona nunca lo tuvo o lo reactiva si fue dado de baja; uno vigente no se toca. */
async function activarDocente(
  tx: Prisma.TransactionClient,
  personaId: string,
  cursosIds: readonly string[],
  ahora: Date,
): Promise<void> {
  const docente = await tx.docente.findUnique({
    where: { persona_id: personaId },
    select: { id: true, fecha_eliminacion: true },
  });
  if (docente !== null && docente.fecha_eliminacion === null) {
    return;
  }
  await validarCursos(tx, cursosIds);
  const hoy = fechaEnLima(ahora);
  if (docente === null) {
    await crearDocente(tx, personaId, cursosIds, hoy);
  } else {
    await reactivarDocente(tx, docente.id, cursosIds, hoy, ahora);
  }
}

/** Crea el perfil de apoderado si la persona nunca lo tuvo o reactiva el más reciente si fue dado de baja. */
async function activarApoderado(
  tx: Prisma.TransactionClient,
  personaId: string,
  ahora: Date,
): Promise<void> {
  const apoderado = await tx.apoderado.findFirst({
    where: { persona_id: personaId },
    orderBy: [{ fecha_eliminacion: { sort: 'desc', nulls: 'first' } }, { fecha_creacion: 'desc' }],
    select: { id: true, fecha_eliminacion: true },
  });
  if (apoderado === null) {
    await crearOConflicto(
      tx.apoderado.create({ data: { persona_id: personaId } }),
      MENSAJE_APODERADO_REPETIDO,
    );
  } else if (apoderado.fecha_eliminacion !== null) {
    await tx.apoderado.update({
      where: { id: apoderado.id },
      data: { fecha_eliminacion: null, fecha_modificacion: ahora },
    });
  }
}

/** Crea o reactiva los perfiles pedidos; los datos de la persona no se tocan. */
export async function activarPerfiles(
  tx: Prisma.TransactionClient,
  personaId: string,
  cambio: Pick<CambioDeRoles, 'perfilesAActivar' | 'cursosIds'>,
  ahora: Date,
): Promise<void> {
  if (cambio.perfilesAActivar.includes(Rol.DOCENTE)) {
    await activarDocente(tx, personaId, cambio.cursosIds, ahora);
  }
  if (cambio.perfilesAActivar.includes(Rol.APODERADO)) {
    await activarApoderado(tx, personaId, ahora);
  }
}

/**
 * Baja lógica de los perfiles pedidos: no se borra ninguna fila, así el historial de clases, tutorías
 * y justificaciones se conserva. El docente queda además inactivo y sus cursos no se tocan.
 */
export async function darDeBajaPerfiles(
  tx: Prisma.TransactionClient,
  personaId: string,
  perfiles: readonly PerfilGestionado[],
  ahora: Date,
): Promise<void> {
  const vigente = { persona_id: personaId, fecha_eliminacion: null };
  if (perfiles.includes(Rol.DOCENTE)) {
    await tx.docente.updateMany({
      where: vigente,
      data: { activo: false, fecha_eliminacion: ahora, fecha_modificacion: ahora },
    });
  }
  if (perfiles.includes(Rol.APODERADO)) {
    await tx.apoderado.updateMany({
      where: vigente,
      data: { fecha_eliminacion: ahora, fecha_modificacion: ahora },
    });
  }
}
