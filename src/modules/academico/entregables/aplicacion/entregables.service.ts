import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  Prisma,
  alcance_exoneracion,
  estado_anio_escolar,
  estado_exoneracion,
  estado_matricula,
  estado_periodo,
  estado_resultado_competencia,
  type entregable,
} from '@prisma/client';
import { transaccionEntregables, type ContextoEntregable } from './transaccion-entregables.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { EntregableEntity } from '../dominio/entregable.entity.js';
import {
  SELECCION_COMPETENCIAS_ADICIONALES,
  competenciasEfectivas,
} from '../dominio/competencias-entregable.js';
import { CompetenciaEntity } from '../../../estructura-escolar/competencias/dominio/competencia.entity.js';
import {
  DatosRegistroEntregable,
  DatosActualizacionEntregable,
  FiltroEntregable,
  estado_entregable,
} from '../dominio/entregable.types.js';
import {
  ResumenPonderacionEntity,
  ItemPonderacionEntregableEntity,
  ItemPonderacionSubEntregableEntity,
} from '../dominio/resumen-ponderacion.entity.js';
import { ReponderarEntregablesDto } from '../api/dto/reponderar-entregables.dto.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { asegurarAsignacionPeriodoNoFinalizada } from '../../finalizacion-asignacion-periodo/aplicacion/bloqueo-asignacion-periodo.js';
import { CompetenciasExigiblesService } from '../../../estructura-escolar/competencias-exigibles/aplicacion/competencias-exigibles.service.js';
import type { AdvertenciasCoberturaMinimaRespuesta } from '../dominio/advertencias-cobertura.types.js';

interface SubEntregableNodo {
  id: string;
  titulo: string;
  peso_componente: Prisma.Decimal | number | null;
  other_entregable?: SubEntregableNodo[];
}

interface CacheEntry<T> {
  data: T;
  expiraEn: number;
}

/**
 * @fileoverview Servicio de aplicación para la gestión integral de entregables académicos.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 02/10/2026
 * @description Implementa las reglas de negocio, validaciones jerárquicas y persistencia
 * de entregables académicos.
 */
@Injectable()
export class EntregablesService {
  private readonly entregableCache = new Map<string, CacheEntry<EntregableEntity>>();
  private readonly listadoCache = new Map<string, CacheEntry<EntregableEntity[]>>();
  private readonly resumenCache = new Map<string, CacheEntry<ResumenPonderacionEntity>>();
  private readonly CACHE_TTL_MS = 60_000; // 60 segundos de caché en memoria

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly competenciasExigibles?: CompetenciasExigiblesService,
  ) {}

  /**
   * Invalida las memorias caché de entregables
   * @param id Identificador UUID opcional del entregable específico a invalidar
   */
  invalidarCacheEntregables(id?: string): void {
    if (id) {
      this.entregableCache.delete(id);
    } else {
      this.entregableCache.clear();
    }
    this.listadoCache.clear();
    this.resumenCache.clear();
  }

  /**
   * Configuración de relaciones incluidas en consultas de entregable
   */
  private readonly includeRelations = {
    asignacion_curso: {
      include: {
        docente_componente: {
          include: {
            docente: { include: { persona: true } },
            componente_curricular: { include: { area_curricular: true } },
          },
        },
        horario: true,
      },
    },
    periodo_academico: true,
    competencia: true,
    entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
    entregable: true,
    other_entregable: {
      where: { fecha_eliminacion: null },
      include: { entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES },
    },
  };

  private contextoDe(nodo: entregable): ContextoEntregable {
    return {
      asignacionCursoId: nodo.asignacion_curso_id,
      periodoAcademicoId: nodo.periodo_academico_id,
    };
  }

  private alias<T>(principal: T | undefined, legado: T | undefined, campo: string): T | undefined {
    if (principal !== undefined && legado !== undefined && principal !== legado) {
      throw new BadRequestException('Los alias de ' + campo + ' contienen valores contradictorios');
    }
    return principal !== undefined ? principal : legado;
  }

  /**
   * Competencias pedidas, sin repetir. `competenciasIds` trae la lista completa; `competenciaId`
   * (clientes que manejan una sola) equivale a una lista de un elemento. `undefined` si no se envió
   * ninguna, para conservar las asociaciones actuales.
   */
  private competenciasPedidas(datos: DatosActualizacionEntregable): string[] | undefined {
    const unica = this.alias(datos.competenciaId, datos.competencia_id, 'competencia');
    if (datos.competenciasIds === undefined) {
      return unica === undefined ? undefined : unica ? [unica] : [];
    }
    const lista = [...new Set(datos.competenciasIds)];
    if (unica !== undefined && (unica ?? null) !== (lista[0] ?? null)) {
      throw new BadRequestException(
        'competenciaId debe coincidir con la primera competencia de competenciasIds',
      );
    }
    return lista;
  }

  private normalizar(datos: DatosActualizacionEntregable) {
    const competenciasIds = this.competenciasPedidas(datos);
    return {
      asignacionCursoId: this.alias(
        datos.asignacionCursoId,
        datos.asignacion_curso_id,
        'asignación',
      ),
      periodoAcademicoId: this.alias(
        datos.periodoAcademicoId,
        datos.periodo_academico_id,
        'periodo',
      ),
      competenciaId: competenciasIds && (competenciasIds[0] ?? null),
      competenciasIds,
      entregablePadreId: this.alias(datos.entregablePadreId, datos.entregable_padre_id, 'padre'),
      pesoComponente: this.alias(datos.pesoComponente, datos.peso_componente, 'peso'),
      fechaLimite: this.alias(datos.fechaLimite, datos.fecha_limite, 'fecha límite'),
    };
  }

  private async registroActivo(
    id: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<entregable> {
    const registro = await tx.entregable.findFirst({ where: { id, fecha_eliminacion: null } });
    if (!registro) {
      throw new NotFoundException('Entregable no encontrado o eliminado');
    }
    return registro;
  }

  private exigirContexto(nodo: entregable, contexto: ContextoEntregable): void {
    if (
      nodo.asignacion_curso_id !== contexto.asignacionCursoId ||
      nodo.periodo_academico_id !== contexto.periodoAcademicoId
    ) {
      throw new ConflictException(
        'La jerarquía cambió de contexto o contiene relaciones inconsistentes. Actualiza el listado.',
      );
    }
  }

  private async contextoEditable(
    tx: Prisma.TransactionClient,
    contexto: ContextoEntregable,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<void> {
    await this.validarPropiedadDocente(contexto.asignacionCursoId, cuentaUsuarioId, roles, tx);
    const periodo = await tx.periodo_academico.findUnique({
      where: { id: contexto.periodoAcademicoId },
      include: { anio_escolar: true },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    const asignacion = await tx.asignacion_curso.findUnique({
      where: { id: contexto.asignacionCursoId },
      include: { horario: { include: { seccion_grado_anio: true } } },
    });
    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }
    await asegurarAsignacionPeriodoNoFinalizada(
      tx,
      contexto.asignacionCursoId,
      contexto.periodoAcademicoId,
    );
    if (periodo.estado === estado_periodo.CERRADO) {
      throw new ConflictException('El periodo académico está cerrado y no admite modificaciones');
    }
    if (!periodo.anio_escolar || periodo.anio_escolar.activo !== estado_anio_escolar.ACTIVO) {
      throw new ConflictException('El año escolar no está activo y no admite modificaciones');
    }
    if (asignacion.horario?.seccion_grado_anio?.anio_escolar_id !== periodo.anio_escolar_id) {
      throw new ConflictException(
        'El periodo académico no corresponde al año escolar de la asignación del curso',
      );
    }
  }

  /** Protege también la rama de origen al mover un descendiente. */
  private async ramaBorrador(
    tx: Prisma.TransactionClient,
    id: string,
    contexto: ContextoEntregable,
    nodoQueSeMueve?: string,
  ): Promise<entregable> {
    const vistos = new Set<string>();
    let actual: string | null = id;
    let primero: entregable | undefined;
    while (actual !== null) {
      if (actual === nodoQueSeMueve) {
        throw new BadRequestException(
          'Referencia circular: el entregable no puede ser su propio ancestro',
        );
      }
      if (vistos.has(actual)) {
        throw new ConflictException('La jerarquía contiene una referencia circular');
      }
      vistos.add(actual);
      const nodo = await this.registroActivo(actual, tx);
      primero ??= nodo;
      this.exigirContexto(nodo, contexto);
      if (nodo.estado !== estado_entregable.BORRADOR) {
        throw new ConflictException(
          'No se puede modificar una estructura con un nodo o ancestro publicado o cerrado',
        );
      }
      actual = nodo.entregable_padre_id;
    }
    return primero!;
  }

  private async validarPadre(
    tx: Prisma.TransactionClient,
    id: string | null | undefined,
    contexto: ContextoEntregable,
    nodoQueSeMueve?: string,
    competenciaHijoId?: string | null,
  ): Promise<entregable | null> {
    if (!id) {
      return null;
    }
    const padre = await this.ramaBorrador(tx, id, contexto, nodoQueSeMueve);
    if (padre.competencia_id !== null && competenciaHijoId) {
      throw new ConflictException(
        'Los subentregables de un entregable padre con competencia asociada no pueden tener competencias individuales',
      );
    }
    return padre;
  }

  private async validarCompetencias(
    tx: Prisma.TransactionClient,
    ids: string[] | undefined,
    asignacionCursoId?: string,
  ): Promise<void> {
    for (const id of ids ?? []) {
      await this.validarCompetencia(tx, id, asignacionCursoId);
    }
  }

  private async validarCompetencia(
    tx: Prisma.TransactionClient,
    id: string | null | undefined,
    asignacionCursoId?: string,
  ): Promise<void> {
    if (!id) {
      return;
    }
    const comp = await tx.competencia.findFirst({ where: { id, fecha_eliminacion: null } });
    if (!comp) {
      throw new NotFoundException('Competencia no encontrada o eliminada');
    }

    if (asignacionCursoId) {
      const asignacion = await tx.asignacion_curso.findUnique({
        where: { id: asignacionCursoId },
        include: {
          docente_componente: {
            include: {
              componente_curricular: true,
            },
          },
        },
      });

      const areaCurricularId =
        asignacion?.docente_componente?.componente_curricular?.area_curricular_id;

      if (
        areaCurricularId &&
        comp.area_curricular_id &&
        comp.area_curricular_id !== areaCurricularId
      ) {
        throw new BadRequestException(
          'La competencia seleccionada no pertenece al área curricular del curso asignado',
        );
      }
    }
  }

  private validarPedagogia(
    titulo: string,
    descripcion: string,
    peso: number,
    fecha?: Date | string | null,
  ): void {
    if (typeof titulo !== 'string' || !titulo.trim() || titulo.trim().length > 150) {
      throw new BadRequestException('El título del entregable debe tener entre 1 y 150 caracteres');
    }
    if (typeof descripcion !== 'string' || !descripcion.trim()) {
      throw new BadRequestException('La descripción del entregable es obligatoria');
    }
    this.validatePeso(peso);
    if (fecha !== null && fecha !== undefined && !Number.isFinite(new Date(fecha).getTime())) {
      throw new BadRequestException('La fecha límite no es válida');
    }
  }

  /**
   * Valida la restricción CHECK de peso_componente (0 a 100)
   */
  private validatePeso(peso: number): void {
    if (!Number.isInteger(peso) || peso < 0 || peso > 100) {
      throw new BadRequestException(
        'El peso del componente debe ser un número entero comprendido entre 0 y 100',
      );
    }
  }

  /**
   * Valida que el docente autenticado sea el titular asignado al curso, salvo que posea rol directivo o administrativo
   * @param asignacionCursoId Identificador único (UUID) de la asignación de curso
   * @param cuentaUsuarioId Identificador de la cuenta de usuario en sesión (opcional)
   * @param roles Arreglo de roles asignados al usuario en sesión (opcional)
   * @throws {ForbiddenException} Si el docente no tiene asignado el curso o no cuenta con perfil docente
   */
  private async validarPropiedadDocente(
    asignacionCursoId: string,
    cuentaUsuarioId?: string,
    roles?: string[],
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<void> {
    if (!cuentaUsuarioId || !roles) {
      return;
    }

    if (roles.includes(Rol.DIRECTOR) || roles.includes(Rol.ADMINISTRADOR)) {
      return;
    }

    const cuenta = await tx.cuenta_usuario.findUnique({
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
      throw new ForbiddenException(
        'No se encontró un perfil docente asociado a la cuenta de usuario para gestionar entregables',
      );
    }

    const asignacion = await tx.asignacion_curso.findFirst({
      where: {
        id: asignacionCursoId,
        docente_componente: {
          docente_id: docente.id,
        },
      },
    });

    if (!asignacion) {
      throw new ForbiddenException(
        'No tiene permisos para modificar o gestionar entregables de un curso que no le ha sido asignado',
      );
    }
  }

  /**
   * Crea un nuevo entregable académico
   */

  async create(
    datos: DatosRegistroEntregable,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<EntregableEntity> {
    if (datos.estado !== undefined && datos.estado !== estado_entregable.BORRADOR) {
      throw new BadRequestException('Un entregable nuevo solo puede crearse en estado BORRADOR');
    }
    const n = this.normalizar(datos);
    if (!n.asignacionCursoId || !n.periodoAcademicoId) {
      throw new BadRequestException('La asignación y el periodo académico son obligatorios');
    }
    if (n.pesoComponente === undefined || n.pesoComponente === null) {
      throw new BadRequestException('El peso del componente es obligatorio');
    }
    this.validarPedagogia(datos.titulo, datos.descripcion, n.pesoComponente, n.fechaLimite);
    const contexto = {
      asignacionCursoId: n.asignacionCursoId,
      periodoAcademicoId: n.periodoAcademicoId,
    };
    return transaccionEntregables(this.prisma, [contexto], async (tx) => {
      await this.contextoEditable(tx, contexto, cuentaUsuarioId, roles);
      await this.validarCompetencias(tx, n.competenciasIds, contexto.asignacionCursoId);
      await this.validarPadre(tx, n.entregablePadreId, contexto, undefined, n.competenciaId);
      const adicionales = n.competenciasIds?.slice(1) ?? [];
      const record = await tx.entregable.create({
        data: {
          asignacion_curso_id: contexto.asignacionCursoId,
          periodo_academico_id: contexto.periodoAcademicoId,
          competencia_id: n.competenciaId,
          ...(adicionales.length
            ? { entregable_competencia: { create: adicionales.map((id) => ({ competencia_id: id })) } }
            : {}),
          entregable_padre_id: n.entregablePadreId,
          titulo: datos.titulo.trim(),
          descripcion: datos.descripcion.trim(),
          fecha_limite: n.fechaLimite ? new Date(n.fechaLimite) : null,
          peso_componente: n.pesoComponente!,
          estado: estado_entregable.BORRADOR,
        },
        include: this.includeRelations,
      });
      this.invalidarCacheEntregables();
      return EntregableEntity.fromPrisma(record);
    });
  }

  /**
   * Obtiene la lista de entregables activos según filtros opcionales
   */
  async findAll(filtro?: FiltroEntregable): Promise<EntregableEntity[]> {
    const esCacheable =
      !filtro?.buscar?.trim() &&
      Boolean(filtro?.asignacionCursoId) &&
      Boolean(filtro?.periodoAcademicoId);

    const claveCache = esCacheable
      ? `${filtro!.asignacionCursoId}:${filtro!.periodoAcademicoId}:${filtro!.soloPadres ? 'padres' : (filtro!.entregablePadreId ?? 'todos')}:${filtro!.estado ?? 'todos'}`
      : null;

    if (claveCache) {
      const enCache = this.listadoCache.get(claveCache);
      if (enCache && enCache.expiraEn > Date.now()) {
        return enCache.data;
      }
    }

    const where: Prisma.entregableWhereInput = {
      fecha_eliminacion: null,
    };

    if (filtro?.asignacionCursoId) {
      where.asignacion_curso_id = filtro.asignacionCursoId;
    }
    if (filtro?.periodoAcademicoId) {
      where.periodo_academico_id = filtro.periodoAcademicoId;
    }
    if (filtro?.competenciaId) {
      where.AND = {
        OR: [
          { competencia_id: filtro.competenciaId },
          { entregable_competencia: { some: { competencia_id: filtro.competenciaId } } },
        ],
      };
    }
    if (filtro?.soloPadres) {
      where.entregable_padre_id = null;
    } else if (filtro?.entregablePadreId) {
      where.entregable_padre_id = filtro.entregablePadreId;
    }
    if (filtro?.estado) {
      where.estado = filtro.estado;
    }
    if (filtro?.buscar?.trim()) {
      const term = filtro.buscar.trim();
      where.OR = [
        { titulo: { contains: term, mode: 'insensitive' } },
        { descripcion: { contains: term, mode: 'insensitive' } },
      ];
    }

    const records = await this.prisma.entregable.findMany({
      where,
      include: this.includeRelations,
      orderBy: { fecha_limite: 'asc' },
    });

    const entidades = records.map((record) => EntregableEntity.fromPrisma(record));
    if (claveCache) {
      this.listadoCache.set(claveCache, {
        data: entidades,
        expiraEn: Date.now() + this.CACHE_TTL_MS,
      });
    }

    return entidades;
  }

  /**
   * Obtiene el detalle de un entregable activo por su ID
   */
  async findOne(id: string): Promise<EntregableEntity> {
    const enCache = this.entregableCache.get(id);
    if (enCache && enCache.expiraEn > Date.now()) {
      return enCache.data;
    }

    const record = await this.prisma.entregable.findFirst({
      where: { id, fecha_eliminacion: null },
      include: this.includeRelations,
    });

    if (!record) {
      throw new NotFoundException(`Entregable con id '${id}' no encontrado`);
    }

    const entidad = EntregableEntity.fromPrisma(record);
    this.entregableCache.set(id, {
      data: entidad,
      expiraEn: Date.now() + this.CACHE_TTL_MS,
    });

    return entidad;
  }

  /**
   * Obtiene los entregables correspondientes a una asignación de curso
   */
  async findByAsignacionCurso(asignacionCursoId: string): Promise<EntregableEntity[]> {
    return this.findAll({ asignacionCursoId });
  }

  /**
   * Obtiene la lista de competencias asociadas al área curricular de una asignación de curso
   * @param asignacionCursoId Identificador UUID de la asignación de curso
   */
  async listarCompetenciasPorAsignacion(asignacionCursoId: string): Promise<CompetenciaEntity[]> {
    if (this.competenciasExigibles) {
      const contexto = await this.competenciasExigibles.consultar(asignacionCursoId);
      return contexto.competencias.map((competencia) =>
        CompetenciaEntity.fromPrisma({
          id: competencia.id,
          nombre: competencia.nombre,
          descripcion: competencia.descripcion,
          ciclo: competencia.ciclo,
          area_curricular_id: competencia.areaCurricularId,
          fecha_creacion: new Date(0),
          fecha_modificacion: new Date(0),
          fecha_eliminacion: null,
          area_curricular: undefined,
          entregable: [],
          nota_competencia_anual: [],
          nota_competencia_periodo: [],
          componente_grado_competencia: [],
        } as never),
      );
    }
    const asignacion = await this.prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      include: {
        docente_componente: {
          include: {
            componente_curricular: {
              include: {
                area_curricular: {
                  include: {
                    competencia: {
                      where: { fecha_eliminacion: null },
                      orderBy: { nombre: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!asignacion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }

    const competencias =
      asignacion.docente_componente?.componente_curricular?.area_curricular?.competencia ?? [];

    return competencias.map((comp) => CompetenciaEntity.fromPrisma(comp));
  }

  async advertenciasCoberturaMinima(
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ): Promise<AdvertenciasCoberturaMinimaRespuesta> {
    if (!this.competenciasExigibles) {
      return { aplica: false, periodoOrden: 0, totalPeriodos: 0, advertencias: [] };
    }
    const asignacion = await this.prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: { horario: { select: { seccion_grado_anio: { select: { id: true, anio_escolar_id: true } } } } },
    });
    const seccion = asignacion?.horario.seccion_grado_anio;
    if (!seccion) {
      throw new NotFoundException('Asignación de curso no encontrada');
    }

    const [periodo, periodos, contexto] = await Promise.all([
      this.prisma.periodo_academico.findUnique({
        where: { id: periodoAcademicoId },
        select: { id: true, orden: true, anio_escolar_id: true, fecha_inicio: true, fecha_fin: true },
      }),
      this.prisma.periodo_academico.findMany({ where: { anio_escolar_id: seccion.anio_escolar_id }, select: { id: true, orden: true }, orderBy: { orden: 'asc' } }),
      this.competenciasExigibles.consultar(asignacionCursoId),
    ]);
    if (!periodo || periodo.anio_escolar_id !== seccion.anio_escolar_id) {
      throw new NotFoundException('Periodo académico no corresponde al año de la asignación');
    }
    const totalPeriodos = periodos.length;
    const aplica = totalPeriodos >= 2 && periodo.orden >= totalPeriodos - 1;
    if (!aplica || !contexto.competencias.length) {
      return { aplica, periodoOrden: periodo.orden, totalPeriodos, advertencias: [] };
    }

    const matriculas = await this.prisma.matricula.findMany({
      where: { seccion_grado_anio_id: seccion.id, anio_escolar_id: seccion.anio_escolar_id, estado: { in: [estado_matricula.PENDIENTE, estado_matricula.CONFIRMADA] } },
      select: { id: true },
    });
    if (!matriculas.length) {
      return { aplica, periodoOrden: periodo.orden, totalPeriodos, advertencias: [] };
    }
    const matriculaIds = matriculas.map((m) => m.id);
    const [notas, exoneraciones, competenciasPublicadas] = await Promise.all([
      this.prisma.nota_competencia_periodo.findMany({
        where: {
          matricula_id: { in: matriculaIds },
          competencia_id: { in: contexto.competencias.map((c) => c.id) },
          OR: [
            {
              estado: estado_resultado_competencia.CALIFICADO,
              nivel_logro: { nombre: { in: ['AD', 'A', 'B', 'C'] } },
            },
            {
              estado: estado_resultado_competencia.EXONERADO_SIN_NOTA,
            },
          ],
        },
        select: { matricula_id: true, competencia_id: true, periodo_academico_id: true },
      }),
      contexto.areaCurricularId && typeof this.prisma.exoneracion?.findMany === 'function'
        ? this.prisma.exoneracion.findMany({
            where: {
              matricula_id: { in: matriculaIds },
              area_curricular_id: contexto.areaCurricularId,
              estado: estado_exoneracion.AUTORIZADA,
              alcance: { in: [alcance_exoneracion.AREA, alcance_exoneracion.COMPETENCIA] },
              fecha_inicio: { lte: periodo.fecha_inicio },
              OR: [{ fecha_fin: null }, { fecha_fin: { gte: periodo.fecha_fin } }],
            },
            select: { matricula_id: true, alcance: true, competencia_id: true },
          })
        : Promise.resolve([]),
      this.obtenerCompetenciasPublicadasEnPeriodo(
        asignacionCursoId,
        periodoAcademicoId,
        seccion.id,
        contexto.areaCurricularId,
      ),
    ]);
    const periodosPorClave = new Map<string, Set<string>>();
    for (const nota of notas) {
      const clave = `${nota.matricula_id}:${nota.competencia_id}`;
      const conjunto = periodosPorClave.get(clave) ?? new Set<string>();
      conjunto.add(nota.periodo_academico_id);
      periodosPorClave.set(clave, conjunto);
    }
    const estaExonerado = (matriculaId: string, competenciaId: string): boolean =>
      exoneraciones.some(
        (ex) =>
          ex.matricula_id === matriculaId &&
          (ex.alcance === alcance_exoneracion.AREA || ex.competencia_id === competenciaId),
      );
    const advertencias = contexto.competencias.flatMap((competencia) => {
      if (competenciasPublicadas.has(competencia.id)) {
        return [];
      }
      const evaluables = matriculas.filter((m) => !estaExonerado(m.id, competencia.id));
      if (!evaluables.length) {
        return [];
      }
      const conteos = evaluables.map((m) => periodosPorClave.get(`${m.id}:${competencia.id}`)?.size ?? 0);
      const estudiantesAfectados = conteos.filter((n) => n < 2).length;
      if (!estudiantesAfectados) {
        return [];
      }
      const minimo = Math.min(2, ...conteos);
      const faltantes = 2 - minimo;
      return [{
        competenciaId: competencia.id,
        competenciaNombre: competencia.nombre,
        estudiantesAfectados,
        totalEstudiantes: evaluables.length,
        periodosConResultadoMinimo: minimo,
        periodosFaltantes: faltantes,
        mensaje: `${competencia.nombre}: ${estudiantesAfectados} de ${evaluables.length} estudiante(s) aún requiere(n) ${faltantes} periodo(s) con resultado válido para alcanzar la cobertura mínima de 2 periodos.`,
      }];
    });
    return { aplica, periodoOrden: periodo.orden, totalPeriodos, advertencias };
  }

  private async obtenerCompetenciasPublicadasEnPeriodo(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    seccionGradoAnioId: string,
    areaCurricularId: string | null,
  ): Promise<Set<string>> {
    if (typeof this.prisma.entregable?.findMany !== 'function') {
      return new Set<string>();
    }
    const nodos =
      (await this.prisma.entregable.findMany({
        where: {
          periodo_academico_id: periodoAcademicoId,
          fecha_eliminacion: null,
          ...(areaCurricularId
            ? {
                asignacion_curso: {
                  horario: { seccion_grado_anio_id: seccionGradoAnioId },
                  docente_componente: {
                    componente_curricular: { area_curricular_id: areaCurricularId },
                  },
                },
              }
            : { asignacion_curso_id: asignacionCursoId }),
        },
        select: {
          id: true,
          estado: true,
          entregable_padre_id: true,
          competencia_id: true,
          competencia: { select: { id: true, nombre: true } },
          entregable_competencia: SELECCION_COMPETENCIAS_ADICIONALES,
        },
      })) ?? [];

    const porId = new Map(nodos.map((nodo) => [nodo.id, nodo]));
    const padresConHijos = new Set(
      nodos
        .map((nodo) => nodo.entregable_padre_id)
        .filter((id): id is string => id !== null),
    );
    const cubiertas = new Set<string>();
    for (const nodo of nodos) {
      if (padresConHijos.has(nodo.id) || nodo.estado === estado_entregable.BORRADOR) {
        continue;
      }
      for (const comp of competenciasEfectivas(nodo, porId)) {
        cubiertas.add(comp.id);
      }
    }
    return cubiertas;
  }

  /** Recorre cualquier profundidad. Los eliminados no cuentan como habilitados, pero no
   * pueden ocultar nietos activos inconsistentes bajo una rama eliminada.
   */
  private async validarCondicionesPublicacion(
    tx: Prisma.TransactionClient,
    raiz: entregable,
  ): Promise<void> {
    const contexto = this.contextoDe(raiz);
    const vistos = new Set<string>([raiz.id]);
    let frontera = [{ nodo: raiz, ancestroEliminado: false }];
    while (frontera.length) {
      const hijos = await tx.entregable.findMany({
        where: { entregable_padre_id: { in: frontera.map((e) => e.nodo.id) } },
      });
      const padres = new Map(frontera.map((e) => [e.nodo.id, e]));
      const siguiente: typeof frontera = [];
      for (const hijo of hijos) {
        if (vistos.has(hijo.id)) {
          throw new ConflictException('La jerarquía contiene una referencia circular o duplicada');
        }
        vistos.add(hijo.id);
        const padre = padres.get(hijo.entregable_padre_id!);
        if (!padre) {
          throw new ConflictException('No se puede verificar la jerarquía completa');
        }
        const ancestroEliminado = padre.ancestroEliminado || padre.nodo.fecha_eliminacion !== null;
        if (hijo.fecha_eliminacion === null) {
          this.exigirContexto(hijo, contexto);
          if (ancestroEliminado) {
            throw new ConflictException(
              'Hay descendientes activos bajo un ancestro eliminado; la estructura requiere revisión',
            );
          }
          if (hijo.estado !== estado_entregable.HABILITADO) {
            throw new ConflictException(
              'Todos los descendientes activos deben estar HABILITADOS antes de publicar el padre',
            );
          }
          if (padre.nodo.competencia_id !== null && hijo.competencia_id !== null) {
            throw new ConflictException(
              'Un subentregable no puede tener competencia si su entregable padre ya tiene una competencia asociada',
            );
          }
          this.validarPedagogia(
            hijo.titulo,
            hijo.descripcion ?? '',
            Number(hijo.peso_componente),
            hijo.fecha_limite,
          );
        }
        siguiente.push({ nodo: hijo, ancestroEliminado });
      }
      frontera = siguiente;
    }
    this.validarPedagogia(
      raiz.titulo,
      raiz.descripcion ?? '',
      Number(raiz.peso_componente),
      raiz.fecha_limite,
    );
    const adicionales = await tx.entregable_competencia.findMany({
      where: { entregable_id: raiz.id },
      select: { competencia_id: true },
    });
    await this.validarCompetencia(tx, raiz.competencia_id, raiz.asignacion_curso_id);
    await this.validarCompetencias(
      tx,
      adicionales.map(({ competencia_id }) => competencia_id),
      raiz.asignacion_curso_id,
    );
  }

  async update(
    id: string,
    datos: DatosActualizacionEntregable,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<EntregableEntity> {
    const previo = await this.registroActivo(id);
    const origen = this.contextoDe(previo);
    const n = this.normalizar(datos);
    const destino = {
      asignacionCursoId: n.asignacionCursoId ?? origen.asignacionCursoId,
      periodoAcademicoId: n.periodoAcademicoId ?? origen.periodoAcademicoId,
    };
    if (
      (n.asignacionCursoId !== undefined && !n.asignacionCursoId) ||
      (n.periodoAcademicoId !== undefined && !n.periodoAcademicoId)
    ) {
      throw new BadRequestException('La asignación y el periodo académico no pueden vaciarse');
    }
    return transaccionEntregables(this.prisma, [origen, destino], async (tx) => {
      const actual = await this.registroActivo(id, tx);
      this.exigirContexto(actual, origen);
      await this.contextoEditable(tx, origen, cuentaUsuarioId, roles);
      if (
        destino.asignacionCursoId !== origen.asignacionCursoId ||
        destino.periodoAcademicoId !== origen.periodoAcademicoId
      ) {
        await this.contextoEditable(tx, destino, cuentaUsuarioId, roles);
      }
      const campos = Object.entries(datos)
        .filter(([, valor]) => valor !== undefined)
        .map(([campo]) => campo);
      const soloPeso =
        n.pesoComponente !== undefined &&
        campos.every((campo) => ['pesoComponente', 'peso_componente'].includes(campo));
      const data: Prisma.entregableUpdateInput = {};
      if (datos.estado !== undefined) {
        if (
          actual.estado !== estado_entregable.BORRADOR ||
          datos.estado !== estado_entregable.HABILITADO
        ) {
          throw new ConflictException(
            'La única transición ordinaria permitida es BORRADOR → HABILITADO',
          );
        }
        if (campos.some((campo) => campo !== 'estado')) {
          throw new ConflictException(
            'La publicación solo admite el estado; no puede combinarse con cambios pedagógicos o de estructura',
          );
        }
        const periodo = await tx.periodo_academico.findUnique({
          where: { id: origen.periodoAcademicoId },
        });
        if (periodo?.estado !== estado_periodo.ABIERTO) {
          throw new ConflictException(
            'Solo se pueden publicar entregables cuando el periodo académico esté ABIERTO',
          );
        }
        await this.ramaBorrador(tx, id, origen);
        await this.validarCondicionesPublicacion(tx, actual);
        data.estado = estado_entregable.HABILITADO;
      } else if (soloPeso) {
        // Excepción AC10: solo peso, con contexto activo y autorización; nunca estado/jerarquía.
        this.validatePeso(n.pesoComponente!);
        data.peso_componente = n.pesoComponente;
      } else {
        await this.ramaBorrador(tx, id, origen);
        const padre =
          n.entregablePadreId !== undefined ? n.entregablePadreId : actual.entregable_padre_id;
        const compFinal =
          n.competenciaId !== undefined ? n.competenciaId : actual.competencia_id;
        await this.validarPadre(tx, padre, destino, id, compFinal);
        await this.validarCompetencias(tx, n.competenciasIds, destino.asignacionCursoId);
        const cambiaContexto =
          destino.asignacionCursoId !== origen.asignacionCursoId ||
          destino.periodoAcademicoId !== origen.periodoAcademicoId;
        if (cambiaContexto && (await tx.entregable.count({ where: { entregable_padre_id: id } }))) {
          throw new ConflictException(
            'No se puede cambiar el curso o periodo de un nodo con descendientes',
          );
        }
        if (n.competenciaId) {
          const hijosConCompetencia = await tx.entregable.count({
            where: {
              entregable_padre_id: id,
              fecha_eliminacion: null,
              competencia_id: { not: null },
            },
          });
          if (hijosConCompetencia > 0) {
            throw new ConflictException(
              'No se puede asociar una competencia a un entregable padre cuyos subentregables ya tienen competencias asociadas',
            );
          }
        }
        this.validarPedagogia(
          datos.titulo !== undefined ? datos.titulo : actual.titulo,
          datos.descripcion !== undefined ? datos.descripcion : (actual.descripcion ?? ''),
          n.pesoComponente !== undefined ? n.pesoComponente : Number(actual.peso_componente),
          n.fechaLimite !== undefined ? n.fechaLimite : actual.fecha_limite,
        );
        if (n.asignacionCursoId !== undefined) {
          data.asignacion_curso = { connect: { id: destino.asignacionCursoId } };
        }
        if (n.periodoAcademicoId !== undefined) {
          data.periodo_academico = { connect: { id: destino.periodoAcademicoId } };
        }
        if (n.entregablePadreId !== undefined) {
          data.entregable = padre ? { connect: { id: padre } } : { disconnect: true };
        }
        if (n.competenciaId !== undefined) {
          data.competencia = n.competenciaId
            ? { connect: { id: n.competenciaId } }
            : { disconnect: true };
          data.entregable_competencia = {
            deleteMany: {},
            create: (n.competenciasIds ?? [])
              .slice(1)
              .map((competenciaId) => ({ competencia: { connect: { id: competenciaId } } })),
          };
        }
        if (datos.titulo !== undefined) {
          data.titulo = datos.titulo.trim();
        }
        if (datos.descripcion !== undefined) {
          data.descripcion = datos.descripcion.trim();
        }
        if (n.fechaLimite !== undefined) {
          data.fecha_limite = n.fechaLimite ? new Date(n.fechaLimite) : null;
        }
        if (n.pesoComponente !== undefined) {
          data.peso_componente = n.pesoComponente;
        }
      }
      const actualizado = await tx.entregable.update({
        where: { id },
        data,
        include: this.includeRelations,
      });
      this.invalidarCacheEntregables(id);
      return EntregableEntity.fromPrisma(actualizado);
    });
  }

  async remove(id: string, cuentaUsuarioId?: string, roles?: string[]): Promise<EntregableEntity> {
    const previo = await this.registroActivo(id);
    const contexto = this.contextoDe(previo);
    return transaccionEntregables(this.prisma, [contexto], async (tx) => {
      await this.contextoEditable(tx, contexto, cuentaUsuarioId, roles);
      await this.ramaBorrador(tx, id, contexto);
      if (await tx.evidencia.count({ where: { entregable_id: id } })) {
        throw new ConflictException(
          'No se puede eliminar el entregable: existen evidencias asociadas',
        );
      }
      if (
        await tx.entregable.count({ where: { entregable_padre_id: id, fecha_eliminacion: null } })
      ) {
        throw new ConflictException(
          'No se puede eliminar el entregable: existen sub-entregables activos vinculados',
        );
      }
      const eliminado = await tx.entregable.update({
        where: { id },
        data: { fecha_eliminacion: new Date() },
        include: this.includeRelations,
      });
      this.invalidarCacheEntregables(id);
      return EntregableEntity.fromPrisma(eliminado);
    });
  }

  async reponderar(
    dto: ReponderarEntregablesDto,
    cuentaUsuarioId?: string,
    roles?: string[],
  ): Promise<ResumenPonderacionEntity> {
    if (!dto.asignacionCursoId || !dto.periodoAcademicoId || !dto.items?.length) {
      throw new BadRequestException(
        'La asignación, el periodo y al menos un peso son obligatorios',
      );
    }
    const ids = dto.items.map((item) => item.id);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('No se permiten entregables duplicados en el lote');
    }
    for (const item of dto.items) {
      this.validatePeso(item.pesoComponente);
    }
    const contexto = {
      asignacionCursoId: dto.asignacionCursoId,
      periodoAcademicoId: dto.periodoAcademicoId,
    };
    return transaccionEntregables(this.prisma, [contexto], async (tx) => {
      await this.contextoEditable(tx, contexto, cuentaUsuarioId, roles);
      const registros = await tx.entregable.findMany({
        where: { id: { in: ids }, fecha_eliminacion: null },
      });
      if (registros.length !== ids.length) {
        throw new BadRequestException('El lote contiene entregables inexistentes o eliminados');
      }
      for (const registro of registros) {
        this.exigirContexto(registro, contexto);
      }
      // Todo el lote se valida antes de escribir y todo fallo posterior revierte la transacción.
      for (const item of [...dto.items].sort((a, b) => a.id.localeCompare(b.id))) {
        await tx.entregable.update({
          where: { id: item.id },
          data: { peso_componente: item.pesoComponente },
        });
      }
      this.invalidarCacheEntregables();
      return this.getResumenPonderacion(dto.asignacionCursoId, dto.periodoAcademicoId, tx);
    });
  }

  /**
   * Mapea recursivamente los sub-entregables hijos calculando su porcentaje interno y su impacto efectivo en el curso
   */
  private mapearSubEntregables(
    hijos: SubEntregableNodo[],
    porcentajePadreEnCurso: number,
  ): ItemPonderacionSubEntregableEntity[] {
    const totalPesoHijos = hijos.reduce(
      (acc, h) => acc + (h.peso_componente ? Number(h.peso_componente) : 0),
      0,
    );

    return hijos.map((hijo) => {
      const pesoHijo = hijo.peso_componente ? Number(hijo.peso_componente) : 0;
      const porcentajeEnPadre =
        totalPesoHijos > 0 ? Number(((pesoHijo / totalPesoHijos) * 100).toFixed(2)) : 0;
      const porcentajeEfectivoCurso = Number(
        ((porcentajePadreEnCurso * porcentajeEnPadre) / 100).toFixed(2),
      );

      const nietos = hijo.other_entregable ?? [];
      return {
        id: hijo.id,
        titulo: hijo.titulo,
        pesoComponente: pesoHijo,
        porcentajeEnPadre,
        porcentajeEfectivoCurso,
        subEntregables:
          nietos.length > 0
            ? this.mapearSubEntregables(nietos, porcentajeEfectivoCurso)
            : undefined,
      };
    });
  }

  /**
   * Genera el resumen de ponderaciones y la fórmula matemática para un curso y periodo
   * @param asignacionCursoId Identificador UUID de la asignación de curso
   * @param periodoAcademicoId Identificador UUID del periodo académico (bimestre)
   * @returns Entidad con la suma de pesos, porcentajes relativos y fórmula matemática
   */
  async getResumenPonderacion(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    tx: Prisma.TransactionClient = this.prisma,
  ): Promise<ResumenPonderacionEntity> {
    const cacheKey = `${asignacionCursoId}:${periodoAcademicoId}`;
    if (tx === this.prisma) {
      const cached = this.resumenCache.get(cacheKey);
      if (cached && cached.expiraEn > Date.now()) {
        return cached.data;
      }
    }

    const entregablesPadre = await tx.entregable.findMany({
      where: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
        entregable_padre_id: null,
        fecha_eliminacion: null,
        estado: { in: [estado_entregable.HABILITADO, estado_entregable.CERRADO] },
      },
      include: {
        other_entregable: {
          where: {
            fecha_eliminacion: null,
            estado: { in: [estado_entregable.HABILITADO, estado_entregable.CERRADO] },
          },
          orderBy: { fecha_creacion: 'asc' },
          include: {
            other_entregable: {
              where: {
                fecha_eliminacion: null,
                estado: { in: [estado_entregable.HABILITADO, estado_entregable.CERRADO] },
              },
              orderBy: { fecha_creacion: 'asc' },
              include: {
                other_entregable: {
                  where: {
                    fecha_eliminacion: null,
                    estado: { in: [estado_entregable.HABILITADO, estado_entregable.CERRADO] },
                  },
                  orderBy: { fecha_creacion: 'asc' },
                  include: {
                    other_entregable: {
                      where: {
                        fecha_eliminacion: null,
                        estado: { in: [estado_entregable.HABILITADO, estado_entregable.CERRADO] },
                      },
                      orderBy: { fecha_creacion: 'asc' },
                    },
                  },
                },
              },
            },
          },
        },
      },
      orderBy: { fecha_creacion: 'asc' },
    });

    const totalPesoPadres = entregablesPadre.reduce(
      (acc, e) => acc + (e.peso_componente ? Number(e.peso_componente) : 0),
      0,
    );

    const terminosFormula: string[] = [];

    const items: ItemPonderacionEntregableEntity[] = entregablesPadre.map((padre, index) => {
      const pesoPadre = padre.peso_componente ? Number(padre.peso_componente) : 0;
      const porcentajeRelativo =
        totalPesoPadres > 0 ? Number(((pesoPadre / totalPesoPadres) * 100).toFixed(2)) : 0;

      const identificador = `E${index + 1}`;
      terminosFormula.push(`${pesoPadre}*${identificador}`);

      const hijos = padre.other_entregable ?? [];
      const subItems = this.mapearSubEntregables(hijos, porcentajeRelativo);

      return {
        id: padre.id,
        titulo: padre.titulo,
        pesoComponente: pesoPadre,
        porcentajeRelativo,
        esPadre: true,
        subEntregables: subItems.length > 0 ? subItems : undefined,
      };
    });

    let formulaTexto = 'Sin entregables publicados para este periodo';
    if (entregablesPadre.length > 0) {
      if (totalPesoPadres > 0) {
        formulaTexto = `Nota Final = (${terminosFormula.join(' + ')}) / ${totalPesoPadres}`;
      } else {
        formulaTexto = 'Nota Final: La suma de pesos de los entregables es 0';
      }
    }

    const resumen = new ResumenPonderacionEntity({
      asignacionCursoId,
      periodoAcademicoId,
      totalPesoPadres,
      cantidadEntregables: entregablesPadre.length,
      formulaTexto,
      entregables: items,
    });

    if (tx === this.prisma) {
      this.resumenCache.set(cacheKey, {
        data: resumen,
        expiraEn: Date.now() + this.CACHE_TTL_MS,
      });
    }

    return resumen;
  }
}
