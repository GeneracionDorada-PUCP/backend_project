import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { estado_matricula, Prisma } from '@prisma/client';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { LoggerService } from '../../../../common/logger/logger.service.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  DatosActualizacionDocente,
  DatosRegistroDocente,
  FiltroAsignacionesDocente,
  FiltroDocente,
  FiltroTutoriaDocente,
} from '../dominio/docente.types.js';
import { DocenteAsignacionEntity } from '../dominio/docente-asignacion.entity.js';
import { DocenteTutoriaEntity } from '../dominio/docente-tutoria.entity.js';
import { DocenteEntity } from '../dominio/docente.entity.js';

/**
 * @description Inclusión estándar para consultas de docente con persona y especialidades curriculares
 */
const DOCENTE_INCLUDE_RELACIONES = {
  // De la cuenta solo el estado y los nombres de rol: la fila completa trae datos sensibles como el hash de la contraseña
  persona: {
    include: {
      cuenta_usuario: {
        select: { estado: true, cuenta_rol: { select: { rol: { select: { nombre: true } } } } },
      },
    },
  },
  docente_componente: {
    include: {
      componente_curricular: true,
    },
  },
} as const satisfies Prisma.docenteInclude;

interface CacheEntry<T> {
  data: T;
  expiraEn: number;
}

/**
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 07/10/2026
 * @description Servicio encargado de la gestión integral de docentes, datos personales, tutorías y asignación de cursos
 */
@Injectable()
export class DocentesService {
  private readonly asignacionesCache = new Map<string, CacheEntry<DocenteAsignacionEntity[]>>();
  private readonly asignacionDetalleCache = new Map<string, CacheEntry<DocenteAsignacionEntity>>();
  private readonly CACHE_TTL_MS = 60_000; // 60 segundos de caché en memoria para asignaciones

  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Invalida la memoria caché de asignaciones docentes y sus detalles
   */
  invalidarCacheAsignaciones(): void {
    this.asignacionesCache.clear();
    this.asignacionDetalleCache.clear();
  }

  /**
   * Valida la existencia y vigencia de una lista de componentes curriculares
   * @param componentesIds Lista de identificadores UUID de componentes curriculares a validar
   * @throws {NotFoundException} Si uno o más identificadores no existen en la base de datos
   * @throws {BadRequestException} Si uno o más componentes pertenecen a áreas curriculares no vigentes
   */
  private async validarComponentesCurriculares(componentesIds: string[]): Promise<void> {
    if (!componentesIds || componentesIds.length === 0) {
      return;
    }
    const componentes = await this.prisma.componente_curricular.findMany({
      where: {
        id: { in: componentesIds },
      },
      include: {
        area_curricular: true,
      },
    });

    const encontradosIds = new Set(componentes.map((comp) => comp.id));
    const faltantes = componentesIds.filter((id) => !encontradosIds.has(id));

    if (faltantes.length > 0) {
      throw new NotFoundException(
        `Los siguientes componentes curriculares (especialidades) no existen: ${faltantes.join(', ')}`,
      );
    }

    const areasNoVigentes = componentes.filter(
      (comp) => comp.area_curricular && comp.area_curricular.vigencia === false,
    );
    if (areasNoVigentes.length > 0) {
      const idsNoVigentes = areasNoVigentes.map((c) => c.id).join(', ');
      throw new BadRequestException(
        `Los siguientes componentes curriculares pertenecen a áreas curriculares no vigentes: ${idsNoVigentes}`,
      );
    }
  }

  /**
   * Registra un nuevo docente de manera integral junto con sus datos personales y especialidades curriculares
   * @param dto Objeto de transferencia con los datos del docente, persona y componentes curriculares
   * @returns Entidad del docente recién creado con sus relaciones
   * @throws {ConflictException} Si el DNI o el código de docente ya se encuentran registrados
   * @throws {NotFoundException} Si algún componente curricular no existe
   * @throws {BadRequestException} Si algún componente curricular no está vigente
   */
  async create(dto: DatosRegistroDocente): Promise<DocenteEntity> {
    // 1. Validar si la persona ya existe en el sistema
    const personaExistente = await this.prisma.persona.findFirst({
      where: { dni: dto.dni },
      include: {
        docente: true,
        cuenta_usuario: { include: { cuenta_rol: true } },
      },
    });
    if (personaExistente && personaExistente.docente) {
      this.logger.warn(`Conflicto al crear docente: Ya existe un docente con el DNI '${dto.dni}'`);
      throw new ConflictException(`Ya existe un docente registrado con el DNI '${dto.dni}'`);
    }

    // 2. Validar que el código de docente no exista
    const docenteExistente = await this.prisma.docente.findUnique({
      where: { codigo_docente: dto.codigoDocente },
    });
    if (docenteExistente) {
      this.logger.warn(
        `Conflicto al crear docente: El código '${dto.codigoDocente}' ya se encuentra registrado`,
      );
      throw new ConflictException(
        `Ya existe un docente registrado con el código '${dto.codigoDocente}'`,
      );
    }

    // 3. Validar existencia y vigencia de las especialidades (componentes curriculares)
    await this.validarComponentesCurriculares(dto.componentesCurricularesIds);

    // 4. Validar que el correo no pertenezca a otra persona o cuenta distinta
    if (dto.correo) {
      const correoNormalizado = dto.correo.trim().toLowerCase();
      const cuentaConCorreo = await this.prisma.cuenta_usuario.findFirst({
        where: {
          correo_acceso: correoNormalizado,
          ...(personaExistente ? { persona_id: { not: personaExistente.id } } : {}),
        },
      });
      if (cuentaConCorreo) {
        throw new ConflictException(
          `El correo '${correoNormalizado}' ya pertenece a otra cuenta de usuario`,
        );
      }
      const personaConCorreo = await this.prisma.persona.findFirst({
        where: {
          correo: correoNormalizado,
          ...(personaExistente ? { id: { not: personaExistente.id } } : {}),
        },
      });
      if (personaConCorreo) {
        throw new ConflictException(
          `El correo '${correoNormalizado}' ya se encuentra registrado para otra persona`,
        );
      }
    }

    // 5. Ejecución atómica mediante Prisma.$transaction
    const docenteCreado = await this.prisma.$transaction(async (tx) => {
      let personaId: string;

      if (personaExistente) {
        personaId = personaExistente.id;
        const personaUpdateData: Prisma.personaUpdateInput = {};
        if (dto.direccion) {
          personaUpdateData.direccion = dto.direccion.trim();
        }
        if (dto.telefono) {
          personaUpdateData.telefono = dto.telefono.trim();
        }
        if (dto.correo) {
          personaUpdateData.correo = dto.correo.trim().toLowerCase();
        }

        if (Object.keys(personaUpdateData).length > 0) {
          await tx.persona.update({
            where: { id: personaExistente.id },
            data: personaUpdateData,
          });
        }
      } else {
        const persona = await tx.persona.create({
          data: {
            nombres: dto.nombres.trim(),
            apellido_paterno: dto.apellidoPaterno.trim(),
            apellido_materno: dto.apellidoMaterno?.trim() ?? null,
            dni: dto.dni.trim(),
            fecha_nacimiento: dto.fechaNacimiento,
            genero: dto.genero.trim(),
            direccion: dto.direccion?.trim() ?? null,
            telefono: dto.telefono?.trim() ?? null,
            correo: dto.correo?.trim().toLowerCase() ?? null,
          },
        });
        personaId = persona.id;
      }

      const nuevoDocente = await tx.docente.create({
        data: {
          persona_id: personaId,
          codigo_docente: dto.codigoDocente.trim(),
          fecha_ingreso: dto.fechaIngreso,
          activo: dto.activo ?? true,
        },
      });

      await tx.docente_componente.createMany({
        data: dto.componentesCurricularesIds.map((componenteId: string) => ({
          docente_id: nuevoDocente.id,
          componente_curricular_id: componenteId,
        })),
      });

      // Si la persona ya tenía cuenta de usuario, vincular el rol de docente
      if (personaExistente?.cuenta_usuario) {
        const rolDocente = await tx.rol.findFirst({
          where: { nombre: { equals: Rol.DOCENTE, mode: 'insensitive' } },
        });
        if (rolDocente) {
          await tx.cuenta_rol.upsert({
            where: {
              cuenta_usuario_id_rol_id: {
                cuenta_usuario_id: personaExistente.cuenta_usuario.id,
                rol_id: rolDocente.id,
              },
            },
            create: {
              cuenta_usuario_id: personaExistente.cuenta_usuario.id,
              rol_id: rolDocente.id,
            },
            update: {},
          });
        }
      }

      return nuevoDocente;
    });

    this.logger.log(
      `Docente registrado con éxito: ID '${docenteCreado.id}', Código '${docenteCreado.codigo_docente}'`,
    );

    return this.findOne(docenteCreado.id);
  }

  /**
   * Obtiene la lista de docentes registrados, opcionalmente filtrados por estado de actividad; los
   * docentes dados de baja desde la gestión de roles (fecha_eliminacion) no figuran en el listado
   * @param filtro Criterios opcionales de filtrado (activo/inactivo)
   * @returns Lista de entidades DocenteEntity ordenadas alfabéticamente por apellidos
   */
  async findAll(filtro?: FiltroDocente): Promise<DocenteEntity[]> {
    this.logger.log(`Consultando listado de docentes con filtros: ${JSON.stringify(filtro ?? {})}`);

    const where: Prisma.docenteWhereInput = { fecha_eliminacion: null };
    if (filtro?.activo !== undefined) {
      where.activo = filtro.activo;
    }

    const docentes = await this.prisma.docente.findMany({
      where,
      include: DOCENTE_INCLUDE_RELACIONES,
      orderBy: [
        {
          persona: {
            apellido_paterno: 'asc',
          },
        },
        {
          persona: {
            apellido_materno: 'asc',
          },
        },
        {
          persona: {
            nombres: 'asc',
          },
        },
      ],
    });

    return docentes.map((docente) => DocenteEntity.fromPrisma(docente));
  }

  /**
   * Busca y obtiene la información detallada de un docente por su identificador UUID
   * @param id Identificador único del docente (UUID)
   * @returns Entidad DocenteEntity con todas sus relaciones
   * @throws {NotFoundException} Si el docente no es encontrado
   */
  async findOne(id: string): Promise<DocenteEntity> {
    return DocenteEntity.fromPrisma(await this.buscarRegistro(id));
  }

  /**
   * Lee el registro del docente con sus relaciones, tal como lo devuelve la base de datos
   * @param id Identificador único del docente (UUID)
   * @returns Registro del docente, incluida su fecha_eliminacion
   * @throws {NotFoundException} Si el docente no es encontrado
   */
  private async buscarRegistro(id: string) {
    const docente = await this.prisma.docente.findUnique({
      where: { id },
      include: DOCENTE_INCLUDE_RELACIONES,
    });

    if (!docente) {
      this.logger.warn(`Docente con ID '${id}' no fue encontrado`);
      throw new NotFoundException('Docente no encontrado');
    }

    return docente;
  }

  /**
   * Actualiza la información personal, laboral o especialidades de un docente existente
   * @param id Identificador único del docente (UUID)
   * @param dto Datos a actualizar en el docente
   * @returns Entidad DocenteEntity actualizada
   * @throws {NotFoundException} Si el docente o algún componente curricular no existe
   * @throws {ConflictException} Si el DNI o código docente colisiona con otro registro, o si el
   * docente fue dado de baja desde la gestión de roles (solo se reactiva dándole el rol Docente)
   */
  async update(id: string, dto: DatosActualizacionDocente): Promise<DocenteEntity> {
    const registroActual = await this.buscarRegistro(id);
    if (registroActual.fecha_eliminacion) {
      throw new ConflictException(
        'Este docente fue dado de baja. Reactívelo dándole el rol Docente desde la gestión de roles.',
      );
    }
    const docenteActual = DocenteEntity.fromPrisma(registroActual);

    // Validación de código de docente único si se intenta cambiar
    const nuevoCodigo = dto.codigoDocente;
    if (nuevoCodigo && nuevoCodigo !== docenteActual.codigoDocente) {
      const codigoDuplicado = await this.prisma.docente.findUnique({
        where: { codigo_docente: nuevoCodigo },
      });
      if (codigoDuplicado) {
        throw new ConflictException(
          `Ya existe un docente registrado con el código '${nuevoCodigo}'`,
        );
      }
    }

    // Validación de DNI único si se intenta cambiar
    if (dto.dni && dto.dni !== docenteActual.persona.dni) {
      const personaDuplicada = await this.prisma.persona.findFirst({
        where: { dni: dto.dni },
      });
      if (personaDuplicada) {
        throw new ConflictException(`Ya existe una persona registrada con el DNI '${dto.dni}'`);
      }
    }

    // Validación de componentes curriculares si se proveen
    if (dto.componentesCurricularesIds) {
      await this.validarComponentesCurriculares(dto.componentesCurricularesIds);
    }

    await this.prisma.$transaction(async (tx) => {
      const personaUpdateData: Prisma.personaUpdateInput = {};

      if (dto.nombres !== undefined) {
        personaUpdateData.nombres = dto.nombres.trim();
      }
      if (dto.apellidoPaterno !== undefined) {
        personaUpdateData.apellido_paterno = dto.apellidoPaterno.trim();
      }
      if (dto.apellidoMaterno !== undefined) {
        personaUpdateData.apellido_materno = dto.apellidoMaterno?.trim() ?? null;
      }
      if (dto.dni !== undefined) {
        personaUpdateData.dni = dto.dni.trim();
      }
      if (dto.fechaNacimiento !== undefined) {
        personaUpdateData.fecha_nacimiento = dto.fechaNacimiento;
      }
      if (dto.genero !== undefined) {
        personaUpdateData.genero = dto.genero.trim();
      }
      if (dto.direccion !== undefined) {
        personaUpdateData.direccion = dto.direccion?.trim() ?? null;
      }
      if (dto.telefono !== undefined) {
        personaUpdateData.telefono = dto.telefono?.trim() ?? null;
      }
      if (dto.correo !== undefined) {
        const correoNormalizado = dto.correo?.trim().toLowerCase() ?? null;
        personaUpdateData.correo = correoNormalizado;

        if (correoNormalizado) {
          const personaConCorreo = await tx.persona.findFirst({
            where: {
              correo: correoNormalizado,
              id: { not: docenteActual.persona.id },
            },
          });
          if (personaConCorreo) {
            throw new ConflictException(
              `El correo '${correoNormalizado}' ya se encuentra registrado para otra persona`,
            );
          }

          const cuenta = await tx.cuenta_usuario.findUnique({
            where: { persona_id: docenteActual.persona.id },
          });

          const cuentaExistente = await tx.cuenta_usuario.findFirst({
            where: {
              correo_acceso: correoNormalizado,
              ...(cuenta ? { id: { not: cuenta.id } } : {}),
            },
          });
          if (cuentaExistente) {
            throw new ConflictException(
              `El correo '${correoNormalizado}' ya pertenece a otra cuenta de usuario`,
            );
          }

          if (cuenta && cuenta.correo_acceso !== correoNormalizado) {
            await tx.cuenta_usuario.update({
              where: { id: cuenta.id },
              data: {
                correo_acceso: correoNormalizado,
                fecha_modificacion: new Date(),
              },
            });
          }
        }
      }

      if (Object.keys(personaUpdateData).length > 0) {
        await tx.persona.update({
          where: { id: docenteActual.persona.id },
          data: personaUpdateData,
        });
      }

      const docenteUpdateData: Prisma.docenteUpdateInput = {};
      if (nuevoCodigo !== undefined) {
        docenteUpdateData.codigo_docente = nuevoCodigo.trim();
      }
      if (dto.fechaIngreso !== undefined) {
        docenteUpdateData.fecha_ingreso = dto.fechaIngreso;
      }
      if (dto.activo !== undefined) {
        docenteUpdateData.activo = dto.activo;
      }

      if (Object.keys(docenteUpdateData).length > 0) {
        await tx.docente.update({
          where: { id },
          data: docenteUpdateData,
        });
      }

      if (dto.componentesCurricularesIds !== undefined) {
        const actuales = await tx.docente_componente.findMany({
          where: { docente_id: id },
          select: { componente_curricular_id: true },
        });
        const actualesIds = new Set(actuales.map((a) => a.componente_curricular_id));
        const nuevosIds = new Set(dto.componentesCurricularesIds);

        const aEliminar = [...actualesIds].filter((compId) => !nuevosIds.has(compId));
        const aAgregar = [...nuevosIds].filter((compId) => !actualesIds.has(compId));

        if (aEliminar.length > 0) {
          const asignaciones = await tx.asignacion_curso.findMany({
            where: {
              docente_id: id,
              componente_curricular_id: { in: aEliminar },
            },
            include: {
              docente_componente: {
                include: {
                  componente_curricular: true,
                },
              },
            },
          });

          if (asignaciones.length > 0) {
            const nombresCursos = [
              ...new Set(
                asignaciones.map((a) => a.docente_componente.componente_curricular.nombre),
              ),
            ].join(', ');
            throw new ConflictException(
              `No se puede desasociar el curso '${nombresCursos}' porque el docente tiene asignaciones de horarios activas asociadas.`,
            );
          }

          await tx.docente_componente.deleteMany({
            where: {
              docente_id: id,
              componente_curricular_id: { in: aEliminar },
            },
          });
        }

        if (aAgregar.length > 0) {
          await tx.docente_componente.createMany({
            data: aAgregar.map((componenteId: string) => ({
              docente_id: id,
              componente_curricular_id: componenteId,
            })),
          });
        }
      }
    });

    this.invalidarCacheAsignaciones();
    this.logger.log(`Docente con ID '${id}' actualizado exitosamente`);
    return this.findOne(id);
  }

  /**
   * Desactiva lógicamente a un docente en el sistema estableciendo activo = false
   * @param id Identificador único del docente (UUID)
   * @returns Mensaje de confirmación de desactivación
   * @throws {NotFoundException} Si el docente no es encontrado
   */
  async remove(id: string): Promise<{ message: string }> {
    await this.findOne(id);

    await this.prisma.docente.update({
      where: { id },
      data: { activo: false },
    });

    this.invalidarCacheAsignaciones();
    this.logger.log(`Docente con ID '${id}' desactivado exitosamente (activo = false)`);

    return {
      message: 'Docente desactivado correctamente',
    };
  }

  /**
   * Consulta las secciones donde un docente ejerce rol de tutor
   * @param id Identificador único del docente (UUID)
   * @param dto Filtros opcionales por año escolar
   * @returns Lista de tutorías asignadas al docente
   * @throws {NotFoundException} Si el docente no existe
   */
  async findTutorias(id: string, dto: FiltroTutoriaDocente): Promise<DocenteTutoriaEntity[]> {
    // Validar previamente que el docente exista
    await this.findOne(id);

    const tutorias = await this.prisma.seccion_grado_anio.findMany({
      where: {
        tutor_docente_id: id,
        ...(dto.anioEscolarId ? { anio_escolar_id: dto.anioEscolarId } : {}),
      },
      include: {
        grado: true,
        anio_escolar: true,
      },
      orderBy: [{ anio_escolar: { anio: 'desc' } }, { nombre: 'asc' }],
    });

    this.logger.log(
      `Consulta de tutorías para docente '${id}': ${tutorias.length} secciones encontradas`,
    );

    return tutorias.map((tutoria) => DocenteTutoriaEntity.fromPrisma(tutoria));
  }

  /**
   * Ejecuta la consulta de asignaciones optimizada usando solo las relaciones que consume la aplicación,
   * omitiendo bloques horarios y franjas horarias no empleadas.
   */
  private async ejecutarConsultaAsignaciones(
    id: string,
    dto: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const whereClause: Prisma.asignacion_cursoWhereInput = {
      docente_id: id,
    };

    if (dto.anioEscolarId || dto.periodoAcademicoId) {
      whereClause.horario = {
        seccion_grado_anio: {
          ...(dto.anioEscolarId ? { anio_escolar_id: dto.anioEscolarId } : {}),
          ...(dto.periodoAcademicoId
            ? {
                anio_escolar: {
                  periodo_academico: {
                    some: {
                      id: dto.periodoAcademicoId,
                    },
                  },
                },
              }
            : {}),
        },
      };
    }

    const asignaciones = await this.prisma.asignacion_curso.findMany({
      where: whereClause,
      include: {
        docente_componente: {
          include: {
            componente_curricular: {
              include: {
                area_curricular: true,
              },
            },
          },
        },
        horario: {
          include: {
            seccion_grado_anio: {
              include: {
                grado: true,
                anio_escolar: true,
                // Solo las matrículas confirmadas cuentan como estudiantes del curso, igual que en
                // el registro de notas
                matricula: {
                  where: { estado: estado_matricula.CONFIRMADA },
                  select: { id: true },
                },
              },
            },
          },
        },
      },
      orderBy: [
        {
          horario: {
            seccion_grado_anio: {
              nombre: 'asc',
            },
          },
        },
      ],
    });

    this.logger.log(
      `Consulta de asignaciones para docente '${id}': ${asignaciones.length} cursos encontrados`,
    );

    return asignaciones.map((asignacion) => DocenteAsignacionEntity.fromPrisma(asignacion));
  }

  /**
   * Consulta la carga lectiva / asignación de cursos de un docente
   * @param id Identificador único del docente (UUID)
   * @param dto Filtros opcionales por año escolar y/o periodo académico
   * @returns Lista de cursos asignados al docente
   * @throws {NotFoundException} Si el docente no existe
   */
  async findAsignaciones(
    id: string,
    dto: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const clave = `docente:${id}:${dto.anioEscolarId ?? ''}:${dto.periodoAcademicoId ?? ''}`;
    const enCache = this.asignacionesCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    // Validar previamente que el docente exista
    await this.findOne(id);

    const asignaciones = await this.ejecutarConsultaAsignaciones(id, dto);
    this.asignacionesCache.set(clave, {
      data: asignaciones,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });

    return asignaciones;
  }

  /**
   * Consulta las asignaciones de cursos del docente autenticado según su cuenta de usuario
   * @param cuentaUsuarioId Identificador único (UUID) de la cuenta de usuario en sesión
   * @param dto Filtros opcionales por año escolar y/o periodo académico
   * @returns Lista de asignaciones correspondientes al docente en sesión
   * @throws {NotFoundException} Si no existe perfil docente para la cuenta
   */
  async findMisAsignaciones(
    cuentaUsuarioId: string,
    dto: FiltroAsignacionesDocente,
  ): Promise<DocenteAsignacionEntity[]> {
    const anio = dto.anioEscolarId ?? '';
    const periodo = dto.periodoAcademicoId ?? '';
    const clave = `mis:${cuentaUsuarioId}:${anio}:${periodo}`;
    const enCache = this.asignacionesCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      include: {
        persona: {
          include: {
            docente: true,
          },
        },
      },
    });

    const docente = cuenta?.persona?.docente;
    if (!docente) {
      throw new NotFoundException(
        'No se encontró un perfil de docente asociado a la cuenta de usuario',
      );
    }

    const asignaciones = await this.ejecutarConsultaAsignaciones(docente.id, dto);
    this.asignacionesCache.set(clave, {
      data: asignaciones,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });

    return asignaciones;
  }

  /**
   * Consulta el detalle de una asignación específica del docente en sesión
   * @param cuentaUsuarioId Identificador único (UUID) de la cuenta de usuario en sesión
   * @param asignacionId Identificador único (UUID) de la asignación de curso
   * @returns Entidad con el detalle de la asignación del docente
   * @throws {NotFoundException} Si no existe la cuenta, el perfil docente o la asignación
   */
  async findMiAsignacionPorId(
    cuentaUsuarioId: string,
    asignacionId: string,
  ): Promise<DocenteAsignacionEntity> {
    const clave = `detalle:${cuentaUsuarioId}:${asignacionId}`;
    const enCache = this.asignacionDetalleCache.get(clave);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    const cuenta = await this.prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      include: {
        persona: {
          include: {
            docente: true,
          },
        },
      },
    });

    const docente = cuenta?.persona?.docente;
    if (!docente) {
      throw new NotFoundException(
        'No se encontró un perfil de docente asociado a la cuenta de usuario',
      );
    }

    const record = await this.prisma.asignacion_curso.findFirst({
      where: {
        id: asignacionId,
        docente_componente: {
          docente_id: docente.id,
        },
      },
      include: {
        docente_componente: {
          include: {
            componente_curricular: {
              include: {
                area_curricular: true,
              },
            },
          },
        },
        horario: {
          include: {
            seccion_grado_anio: {
              include: {
                grado: true,
                anio_escolar: true,
                // Solo las matrículas confirmadas cuentan como estudiantes del curso, igual que en
                // el registro de notas
                matricula: {
                  where: { estado: estado_matricula.CONFIRMADA },
                  select: { id: true },
                },
              },
            },
          },
        },
      },
    });

    if (!record) {
      throw new NotFoundException(
        `Asignación de curso con id '${asignacionId}' no encontrada o no pertenece al docente`,
      );
    }

    const resultado = DocenteAsignacionEntity.fromPrisma(record);
    this.asignacionDetalleCache.set(clave, {
      data: resultado,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });

    return resultado;
  }
}
