import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, type dia_semana } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { SeccionGradoAnioEntity } from '../dominio/seccion-grado-anio.entity.js';
import {
  DatosRegistroSeccionGradoAnio,
  DatosActualizacionSeccionGradoAnio,
  DatosAsignarTutor,
  FiltroSeccionGradoAnio,
  SeccionDisponibleTutoriaResponse,
} from '../dominio/seccion-grado-anio.types.js';

/**
 * @description Servicio para la configuración académica de secciones por grado y año escolar
 */
/** Qué se lee de la clase que reserva un espacio: el día y la sección a la que pertenece. */
const SECCION_DE_LA_CLASE = {
  dia_semana: true,
  asignacion_curso: {
    select: {
      horario: {
        select: {
          seccion_grado_anio: { select: { nombre: true, grado: { select: { nombre: true } } } },
        },
      },
    },
  },
} as const;

@Injectable()
export class SeccionesGradoAnioService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Registra una nueva sección para un grado y año escolar específico
   */
  async create(datos: DatosRegistroSeccionGradoAnio): Promise<SeccionGradoAnioEntity> {
    this.logger.log(
      `Creando sección '${datos.nombre}' para grado '${datos.gradoId}' y año escolar '${datos.anioEscolarId}'`,
    );

    // 1. Validar CHECK aforo > 0
    if (datos.aforo <= 0) {
      throw new BadRequestException('El aforo debe ser estrictamente mayor a 0');
    }

    // 2. Validar existencia y vigencia del grado
    const grado = await this.prisma.grado.findFirst({
      where: {
        id: datos.gradoId,
        fecha_eliminacion: null,
      },
    });
    if (!grado) {
      throw new NotFoundException(`Grado con id '${datos.gradoId}' no existe`);
    }
    if (!grado.vigente) {
      throw new BadRequestException('El grado seleccionado no se encuentra vigente');
    }

    // 3. Validar existencia del año escolar
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: datos.anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar con id '${datos.anioEscolarId}' no existe`);
    }

    // 4. Validar UNIQUE (anio_escolar_id, grado_id, nombre)
    const nombreNormalizado = datos.nombre.trim();
    const seccionExistente = await this.prisma.seccion_grado_anio.findFirst({
      where: {
        anio_escolar_id: datos.anioEscolarId,
        grado_id: datos.gradoId,
        nombre: {
          equals: nombreNormalizado,
          mode: 'insensitive',
        },
      },
    });
    if (seccionExistente) {
      throw new ConflictException(
        'Ya existe una sección con ese nombre para el grado y año escolar especificado',
      );
    }

    // 5. Si se asigna tutor, validar existencia, actividad y UNIQUE (anio_escolar_id, tutor_docente_id)
    const tutorId = datos.tutorDocenteId ?? datos.docenteTutorId;
    if (tutorId) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: tutorId },
      });
      if (!docente) {
        throw new NotFoundException(`Docente tutor con id '${tutorId}' no encontrado`);
      }
      if (!docente.activo) {
        throw new BadRequestException('El docente asignado como tutor está inactivo');
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: datos.anioEscolarId,
          tutor_docente_id: tutorId,
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }
    }

    // 6. Si se asigna aula base, validar el espacio (existe, activo, capacidad suficiente y libre en el año)
    if (datos.espacioId) {
      await this.validarAulaBase(datos.espacioId, datos.aforo, datos.anioEscolarId);
    }

    try {
      const record = await this.prisma.$transaction(async (tx) => {
        const creada = await tx.seccion_grado_anio.create({
          data: {
            nombre: nombreNormalizado,
            aforo: datos.aforo,
            grado_id: datos.gradoId,
            anio_escolar_id: datos.anioEscolarId,
            tutor_docente_id: tutorId ?? null,
            espacio_id: datos.espacioId ?? null,
          },
          include: {
            grado: true,
            anio_escolar: true,
            espacio: true,
            docente: {
              include: {
                persona: true,
              },
            },
          },
        });
        await this.sincronizarRolTutor(tx, null, tutorId ?? null, creada.id);
        return creada;
      });
      return SeccionGradoAnioEntity.fromPrisma(record);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'Violación de restricción única: combinación de año-grado-nombre o tutor duplicado',
        );
      }
      throw error;
    }
  }

  /**
   * Obtiene la lista de secciones de un año escolar determinado, opcionalmente filtrada por grado
   */
  async findAll(filtro: FiltroSeccionGradoAnio): Promise<SeccionGradoAnioEntity[]> {
    this.logger.log(
      `Listando secciones con filtro: anioEscolarId='${filtro.anioEscolarId}', gradoId='${filtro.gradoId ?? 'todos'}'`,
    );

    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: filtro.anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar con id '${filtro.anioEscolarId}' no encontrado`);
    }

    if (filtro.gradoId) {
      const grado = await this.prisma.grado.findFirst({
        where: {
          id: filtro.gradoId,
          fecha_eliminacion: null,
        },
      });
      if (!grado) {
        throw new NotFoundException(`Grado con id '${filtro.gradoId}' no encontrado`);
      }
    }

    const records = await this.prisma.seccion_grado_anio.findMany({
      where: {
        anio_escolar_id: filtro.anioEscolarId,
        ...(filtro.gradoId ? { grado_id: filtro.gradoId } : {}),
      },
      include: {
        grado: true,
        anio_escolar: true,
        espacio: true,
        docente: {
          include: {
            persona: true,
          },
        },
      },
      orderBy: [{ grado: { nombre: 'asc' } }, { nombre: 'asc' }],
    });

    return records.map((r) => SeccionGradoAnioEntity.fromPrisma(r));
  }

  /**
   * Obtiene las secciones de un año escolar que no cuentan con docente tutor asignado
   */
  async findDisponiblesTutoria(anioEscolarId: string): Promise<SeccionDisponibleTutoriaResponse[]> {
    this.logger.log(
      `Consultando secciones disponibles para tutoría en el año escolar: ${anioEscolarId}`,
    );

    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id: anioEscolarId },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar con id '${anioEscolarId}' no encontrado`);
    }

    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: {
        anio_escolar_id: anioEscolarId,
        tutor_docente_id: null,
      },
      include: {
        grado: true,
        anio_escolar: true,
      },
      orderBy: [{ grado: { nombre: 'asc' } }, { nombre: 'asc' }],
    });

    return secciones.map((seccion) => {
      const nombreGrado = seccion.grado.nombre;
      const lower = nombreGrado.toLowerCase();
      const nivel = lower.includes('secundaria')
        ? 'Secundaria'
        : lower.includes('primaria')
          ? 'Primaria'
          : lower.includes('inicial')
            ? 'Inicial'
            : null;

      return {
        id: seccion.id,
        nombre: seccion.nombre,
        aforo: seccion.aforo,
        anioEscolarId: seccion.anio_escolar_id,
        gradoId: seccion.grado_id,
        tutorDocenteId: seccion.tutor_docente_id,
        grado: {
          id: seccion.grado.id,
          nombre: seccion.grado.nombre,
          nivel,
        },
        anioEscolar: {
          id: seccion.anio_escolar.id,
          anio: seccion.anio_escolar.anio,
        },
      };
    });
  }

  /**
   * Asigna o remueve el docente tutor de una sección
   */
  async asignarTutor(seccionId: string, datos: DatosAsignarTutor): Promise<SeccionGradoAnioEntity> {
    this.logger.log(`Asignando tutor para sección '${seccionId}': ${JSON.stringify(datos)}`);

    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id: seccionId },
    });
    if (!seccion) {
      throw new NotFoundException(`Sección grado año con id '${seccionId}' no encontrada`);
    }

    if (datos.docenteId !== undefined && datos.docenteId !== null) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: datos.docenteId },
      });
      if (!docente) {
        throw new NotFoundException(`Docente con id '${datos.docenteId}' no encontrado`);
      }

      if (!docente.activo) {
        throw new BadRequestException(
          'El docente seleccionado se encuentra inactivo y no puede ser tutor',
        );
      }

      if (seccion.tutor_docente_id !== null) {
        throw new ConflictException(
          'La sección ya cuenta con un tutor asignado. Debe desasignarlo primero.',
        );
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: seccion.anio_escolar_id,
          tutor_docente_id: datos.docenteId,
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }

      const docenteId = datos.docenteId;
      try {
        // La sección y el rol del tutor cambian juntos: o se guardan los dos o ninguno.
        const record = await this.prisma.$transaction(async (tx) => {
          const actualizada = await tx.seccion_grado_anio.update({
            where: { id: seccionId },
            data: {
              tutor_docente_id: docenteId,
            },
            include: {
              grado: true,
              anio_escolar: true,
              docente: {
                include: {
                  persona: true,
                },
              },
            },
          });
          await this.sincronizarRolTutor(tx, null, docenteId, seccionId);
          return actualizada;
        });
        return SeccionGradoAnioEntity.fromPrisma(record);
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
          throw new ConflictException(
            'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
          );
        }
        throw error;
      }
    } else {
      const tutorAnterior = seccion.tutor_docente_id;
      const record = await this.prisma.$transaction(async (tx) => {
        const actualizada = await tx.seccion_grado_anio.update({
          where: { id: seccionId },
          data: {
            tutor_docente_id: null,
          },
          include: {
            grado: true,
            anio_escolar: true,
            docente: {
              include: {
                persona: true,
              },
            },
          },
        });
        await this.sincronizarRolTutor(tx, tutorAnterior, null, seccionId);
        return actualizada;
      });
      return SeccionGradoAnioEntity.fromPrisma(record);
    }
  }

  /**
   * Deja el rol Tutor de las cuentas de acuerdo con el cambio de tutor de una sección: se lo quita al tutor
   * anterior si lo reemplaza o lo deja sin tutor, y se lo otorga (o se lo asegura) al nuevo. Se llama
   * dentro de la misma transacción que guarda la sección.
   *
   * @param anterior tutor que tenía la sección antes del cambio, o null
   * @param nuevo tutor que queda, o null si la sección queda sin tutor
   */
  private async sincronizarRolTutor(
    tx: Prisma.TransactionClient,
    anterior: string | null,
    nuevo: string | null,
    seccionId: string,
  ): Promise<void> {
    if (anterior !== null && anterior !== nuevo) {
      await this.quitarRolTutor(tx, anterior, seccionId);
    }
    if (nuevo !== null) {
      await this.otorgarRolTutor(tx, nuevo);
    }
  }

  /**
   * Otorga el rol Tutor a la cuenta del docente. Sin ese rol la cuenta no puede entrar a las pantallas
   * del tutor, como la asistencia. Si el docente no tiene cuenta no hay a quién otorgárselo, y si el rol
   * no existe en la base se deja un aviso: en ambos casos la tutoría se asigna igual.
   */
  private async otorgarRolTutor(tx: Prisma.TransactionClient, docenteId: string): Promise<void> {
    const cuenta = await this.cuentaDelDocente(tx, docenteId);
    if (cuenta === null) {
      return;
    }
    const rolTutor = await this.buscarRolTutor(tx);
    if (rolTutor === null) {
      return;
    }
    await tx.cuenta_rol.upsert({
      where: {
        cuenta_usuario_id_rol_id: { cuenta_usuario_id: cuenta.id, rol_id: rolTutor.id },
      },
      create: { cuenta_usuario_id: cuenta.id, rol_id: rolTutor.id },
      update: {},
    });
  }

  /**
   * Quita el rol Tutor a la cuenta del docente que deja de tutorear la sección, salvo que siga siendo
   * tutor de otra sección de un año que no esté cerrado: ahí todavía lo necesita. Las tutorías de años
   * cerrados quedan como historial y no cuentan.
   */
  private async quitarRolTutor(
    tx: Prisma.TransactionClient,
    docenteId: string,
    seccionLiberadaId: string,
  ): Promise<void> {
    const cuenta = await this.cuentaDelDocente(tx, docenteId);
    if (cuenta === null) {
      return;
    }
    const rolTutor = await this.buscarRolTutor(tx);
    if (rolTutor === null) {
      return;
    }
    const otrasTutorias = await tx.seccion_grado_anio.count({
      where: {
        tutor_docente_id: docenteId,
        id: { not: seccionLiberadaId },
        anio_escolar: { activo: { not: 'CERRADO' } },
      },
    });
    if (otrasTutorias > 0) {
      return;
    }
    await tx.cuenta_rol.deleteMany({
      where: { cuenta_usuario_id: cuenta.id, rol_id: rolTutor.id },
    });
  }

  private cuentaDelDocente(tx: Prisma.TransactionClient, docenteId: string) {
    return tx.cuenta_usuario.findFirst({
      where: { persona: { docente: { id: docenteId } } },
      select: { id: true },
    });
  }

  private async buscarRolTutor(tx: Prisma.TransactionClient) {
    const rolTutor = await tx.rol.findFirst({
      where: { nombre: { equals: Rol.TUTOR, mode: 'insensitive' } },
      select: { id: true },
    });
    if (rolTutor === null) {
      this.logger.warn(
        `El rol '${Rol.TUTOR}' no existe en la base: no se pudo sincronizar con la tutoría`,
      );
    }
    return rolTutor;
  }

  /**
   * Busca una sección por su identificador UUID
   */
  async findOne(id: string): Promise<SeccionGradoAnioEntity> {
    const record = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
      include: {
        anio_escolar: true,
        grado: true,
        espacio: true,
        docente: {
          include: {
            persona: true,
          },
        },
      },
    });
    if (!record) {
      throw new NotFoundException(`Sección grado año con id '${id}' no encontrada`);
    }
    return SeccionGradoAnioEntity.fromPrisma(record);
  }

  /**
   * Comprueba que un espacio sirva de aula base de una sección: que exista, esté activo, alcance para el
   * aforo y no sea aula base de otra sección del mismo año.
   *
   * @param excluirSeccionId Sección que se está editando, para que no choque consigo misma.
   */
  private async validarAulaBase(
    espacioId: string,
    aforo: number,
    anioEscolarId: string,
    excluirSeccionId?: string,
  ): Promise<void> {
    const espacio = await this.prisma.espacio.findUnique({ where: { id: espacioId } });
    if (!espacio) {
      throw new NotFoundException(`Espacio con id '${espacioId}' no existe`);
    }
    if (!espacio.activo) {
      throw new BadRequestException(`El espacio '${espacio.nombre}' está inactivo`);
    }
    this.exigirCapacidad(espacio, aforo);

    const ocupado = await this.prisma.seccion_grado_anio.findFirst({
      where: {
        anio_escolar_id: anioEscolarId,
        espacio_id: espacioId,
        ...(excluirSeccionId ? { NOT: { id: excluirSeccionId } } : {}),
      },
    });
    if (ocupado) {
      throw new ConflictException(
        `El espacio '${espacio.nombre}' ya es el aula base de otra sección del mismo año escolar`,
      );
    }
  }

  /**
   * Las clases sin espacio propio usan el aula base, así que cambiarla mueve esas clases. Quitarla
   * deja sin aula a un horario aprobado; ponerla no puede chocar con una clase de otra sección que
   * ya reserva ese espacio a la misma hora.
   */
  private async validarCambioDeAulaBaseConHorario(
    seccionId: string,
    anioEscolarId: string,
    espacioNuevoId: string | null,
  ): Promise<void> {
    if (espacioNuevoId === null) {
      await this.exigirSinHorarioAprobado(seccionId);
    } else {
      await this.exigirSinChoqueDeAula(seccionId, anioEscolarId, espacioNuevoId);
    }
  }

  private async exigirSinHorarioAprobado(seccionId: string): Promise<void> {
    const aprobado = await this.prisma.horario.findFirst({
      where: {
        seccion_grado_anio_id: seccionId,
        estado: 'PUBLICADO',
        // Solo estorba si alguna clase usa el aula base por no tener espacio propio.
        asignacion_curso: { some: { bloque_horario: { some: { espacio_id: null } } } },
      },
      select: { id: true },
    });
    if (aprobado) {
      throw new ConflictException(
        'No se puede quitar el aula base: el horario aprobado tiene clases sin espacio propio que quedarían sin aula',
      );
    }
  }

  private async exigirSinChoqueDeAula(
    seccionId: string,
    anioEscolarId: string,
    espacioId: string,
  ): Promise<void> {
    const heredadas = await this.prisma.bloque_horario.findMany({
      where: {
        espacio_id: null,
        asignacion_curso: { horario: { seccion_grado_anio_id: seccionId } },
      },
      select: { dia_semana: true, franja_horaria_id: true },
    });
    if (heredadas.length === 0) {
      return;
    }
    const choque = await this.buscarClaseQueReserva(seccionId, anioEscolarId, espacioId, heredadas);
    if (choque) {
      const otra = choque.asignacion_curso.horario.seccion_grado_anio;
      throw new ConflictException(
        `No se puede asignar esa aula: la sección ${otra.grado.nombre} ${otra.nombre} la usa el ${choque.dia_semana.toLowerCase()} a la misma hora que una clase de esta sección`,
      );
    }
  }

  /** Clase de otra sección del año con ese espacio propio en alguna de las horas indicadas. */
  private buscarClaseQueReserva(
    seccionId: string,
    anioEscolarId: string,
    espacioId: string,
    horas: Array<{ dia_semana: dia_semana; franja_horaria_id: string }>,
  ) {
    return this.prisma.bloque_horario.findFirst({
      where: {
        espacio_id: espacioId,
        asignacion_curso: {
          horario: {
            seccion_grado_anio: { anio_escolar_id: anioEscolarId, NOT: { id: seccionId } },
          },
        },
        OR: horas,
      },
      select: SECCION_DE_LA_CLASE,
    });
  }

  /** El aforo de una sección que ya tiene aula base no puede superar la capacidad de esa aula. */
  private async exigirCapacidadDelAula(espacioId: string, aforo: number): Promise<void> {
    const espacio = await this.prisma.espacio.findUnique({ where: { id: espacioId } });
    if (espacio) {
      this.exigirCapacidad(espacio, aforo);
    }
  }

  /** Subir el aforo no puede dejar una clase en un espacio propio donde la sección ya no cabe. */
  private async exigirCapacidadDeEspaciosPropios(seccionId: string, aforo: number): Promise<void> {
    const clase = await this.prisma.bloque_horario.findFirst({
      where: {
        asignacion_curso: { horario: { seccion_grado_anio_id: seccionId } },
        espacio: { capacidad: { lt: aforo } },
      },
      select: { espacio: { select: { nombre: true, capacidad: true } } },
    });
    if (clase?.espacio) {
      throw new ConflictException(
        `El aforo (${aforo}) supera la capacidad del espacio '${clase.espacio.nombre}' (${clase.espacio.capacidad}), que usa una clase del horario de la sección`,
      );
    }
  }

  private exigirCapacidad(espacio: { nombre: string; capacidad: number }, aforo: number): void {
    if (aforo > espacio.capacidad) {
      throw new ConflictException(
        `El aforo (${aforo}) supera la capacidad del espacio '${espacio.nombre}' (${espacio.capacidad})`,
      );
    }
  }

  /**
   * Actualiza los datos de una sección existente (nombre, aforo, tutorDocenteId)
   */
  async update(
    id: string,
    datos: DatosActualizacionSeccionGradoAnio,
  ): Promise<SeccionGradoAnioEntity> {
    this.logger.log(`Actualizando sección '${id}': ${JSON.stringify(datos)}`);

    const seccion = await this.prisma.seccion_grado_anio.findUnique({
      where: { id },
    });
    if (!seccion) {
      throw new NotFoundException(`Sección grado año con id '${id}' no encontrada`);
    }

    if (datos.aforo !== undefined && datos.aforo <= 0) {
      throw new BadRequestException('El aforo debe ser estrictamente mayor a 0');
    }

    // 1. Validar colisión de nombre si se modifica
    if (datos.nombre && datos.nombre.trim().toLowerCase() !== seccion.nombre.toLowerCase()) {
      const nombreTrimmed = datos.nombre.trim();
      const colision = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: seccion.anio_escolar_id,
          grado_id: seccion.grado_id,
          nombre: {
            equals: nombreTrimmed,
            mode: 'insensitive',
          },
          NOT: { id },
        },
      });
      if (colision) {
        throw new ConflictException(
          'Ya existe una sección con ese nombre para el grado y año escolar especificado',
        );
      }
    }

    // 2. Validar nuevo docente tutor si se proporciona
    const nuevoTutorId =
      datos.tutorDocenteId !== undefined ? datos.tutorDocenteId : datos.docenteTutorId;

    if (nuevoTutorId !== undefined && nuevoTutorId !== null) {
      const docente = await this.prisma.docente.findUnique({
        where: { id: nuevoTutorId },
      });
      if (!docente) {
        throw new NotFoundException(`Docente tutor con id '${nuevoTutorId}' no encontrado`);
      }
      if (!docente.activo) {
        throw new BadRequestException('El docente asignado como tutor está inactivo');
      }

      const tutorOcupado = await this.prisma.seccion_grado_anio.findFirst({
        where: {
          anio_escolar_id: seccion.anio_escolar_id,
          tutor_docente_id: nuevoTutorId,
          NOT: { id },
        },
      });
      if (tutorOcupado) {
        throw new ConflictException(
          'El docente ya se encuentra asignado como tutor en otra sección para el mismo año escolar',
        );
      }
    }

    // 3. Validar el aula base: la nueva, o la actual si el aforo sube por encima de su capacidad
    const aforoResultante = datos.aforo ?? seccion.aforo;
    if (datos.espacioId !== undefined && datos.espacioId !== seccion.espacio_id) {
      await this.validarCambioDeAulaBaseConHorario(id, seccion.anio_escolar_id, datos.espacioId);
    }
    if (datos.espacioId) {
      await this.validarAulaBase(datos.espacioId, aforoResultante, seccion.anio_escolar_id, id);
    } else if (datos.espacioId === undefined && datos.aforo !== undefined && seccion.espacio_id) {
      await this.exigirCapacidadDelAula(seccion.espacio_id, aforoResultante);
    }
    if (datos.aforo !== undefined && datos.aforo > seccion.aforo) {
      await this.exigirCapacidadDeEspaciosPropios(id, datos.aforo);
    }

    const data: Prisma.seccion_grado_anioUpdateInput = {};
    if (datos.nombre !== undefined) {
      data.nombre = datos.nombre.trim();
    }
    if (datos.aforo !== undefined) {
      data.aforo = datos.aforo;
    }
    if (nuevoTutorId !== undefined) {
      if (nuevoTutorId === null) {
        data.docente = { disconnect: true };
      } else {
        data.docente = { connect: { id: nuevoTutorId } };
      }
    }
    if (datos.espacioId !== undefined) {
      data.espacio =
        datos.espacioId === null ? { disconnect: true } : { connect: { id: datos.espacioId } };
    }

    try {
      const record = await this.prisma.$transaction(async (tx) => {
        const actualizada = await tx.seccion_grado_anio.update({
          where: { id },
          data,
          include: {
            grado: true,
            anio_escolar: true,
            espacio: true,
            docente: {
              include: {
                persona: true,
              },
            },
          },
        });
        // Sin mencionar al tutor en los datos, el tutor y su rol quedan como estaban
        if (nuevoTutorId !== undefined) {
          await this.sincronizarRolTutor(tx, seccion.tutor_docente_id, nuevoTutorId, id);
        }
        return actualizada;
      });
      return SeccionGradoAnioEntity.fromPrisma(record);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'Violación de restricción única (sección, grado, nombre, tutor o aula base por año)',
        );
      }
      throw error;
    }
  }
}
