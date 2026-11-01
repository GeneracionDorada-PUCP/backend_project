import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  estado_asignacion_periodo_enum,
  estado_periodo,
  type tipo_registro,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { bloquearAsignacionPeriodo } from './bloqueo-asignacion-periodo.js';
import {
  PROVEEDOR_COMPETENCIAS_EXIGIBLES,
  PROVEEDOR_RESULTADOS_COMPETENCIA,
  VALIDADOR_COBERTURA_HOJAS,
  type ProveedorCompetenciasExigibles,
  type ProveedorResultadosCompetencia,
  type ValidadorCoberturaHojas,
} from '../dominio/puertos-finalizacion.js';
import {
  CODIGO_FINALIZACION_BLOQUEADA,
  evaluarFinalizacion,
  type ResultadoValidacionFinalizacion,
} from '../dominio/validacion-finalizacion.js';

export interface EstadoAsignacionPeriodoRespuesta {
  asignacionCursoId: string;
  periodoAcademicoId: string;
  anioEscolarId: string;
  estado: estado_asignacion_periodo_enum;
  finalizadoPorId: string | null;
  fechaFinalizacion: Date | null;
  periodoEstado: estado_periodo;
}

/** Estado actual y, si aún está EN_PROCESO, lo que falta para poder finalizar. */
export interface VerificacionFinalizacionRespuesta extends EstadoAsignacionPeriodoRespuesta {
  validacion: ResultadoValidacionFinalizacion | null;
}

type ClientePrisma = Prisma.TransactionClient;

/** Cuántos motivos se incluyen en el texto del error; el detalle completo va en `detalle`. */
const MOTIVOS_EN_MENSAJE = 3;

/**
 * Finalización de una asignación de curso en un periodo académico (PV-02, AC-H25 / RC-CIE-01).
 *
 * Conserva las reglas de PV-02 (docente titular, periodo ABIERTO, mismo año escolar,
 * idempotencia y bloqueo transaccional) y agrega la validación académica completa antes de
 * pasar a FINALIZADO: configuración curricular (PV-04), cobertura de hojas por competencia (A2)
 * y notas resueltas por estudiante, considerando las exoneraciones válidas (A3 + PV-05).
 * Las comprobaciones y el cambio de estado ocurren dentro de la misma transacción, después de
 * tomar el bloqueo de la asignación y el periodo, para que ninguna nota ni entregable cambie
 * entre la validación y el registro de FINALIZADO.
 *
 * @author Equipo Académico; validación de finalización: Sergio Ingunza (A4)
 * @since 2026-10-29
 */
@Injectable()
export class FinalizacionAsignacionPeriodoService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(PROVEEDOR_COMPETENCIAS_EXIGIBLES)
    private readonly proveedorCompetencias: ProveedorCompetenciasExigibles,
    @Inject(VALIDADOR_COBERTURA_HOJAS)
    private readonly validadorCobertura: ValidadorCoberturaHojas,
    @Inject(PROVEEDOR_RESULTADOS_COMPETENCIA)
    private readonly proveedorResultados: ProveedorResultadosCompetencia,
  ) {}

  async consultar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    const contexto = await this.validarContexto(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      cuentaUsuarioId,
    );
    const estado = await this.buscarEstado(this.prisma, asignacionCursoId, periodoAcademicoId);
    return this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, estado);
  }

  /**
   * Validación previa de solo lectura: indica si el docente puede finalizar y, si no, por qué.
   * No toma bloqueos; la decisión definitiva se repite dentro de `finalizar`.
   *
   * @returns el estado de la asignación y la validación (null si ya está FINALIZADA)
   */
  async verificar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<VerificacionFinalizacionRespuesta> {
    const contexto = await this.validarContexto(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      cuentaUsuarioId,
    );
    const estado = await this.buscarEstado(this.prisma, asignacionCursoId, periodoAcademicoId);
    const respuesta = this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, estado);
    if (respuesta.estado === estado_asignacion_periodo_enum.FINALIZADO) {
      return { ...respuesta, validacion: null };
    }
    const { validacion } = await this.validar(
      this.prisma,
      asignacionCursoId,
      periodoAcademicoId,
      contexto.tipoRegistro,
    );
    return { ...respuesta, validacion };
  }

  /**
   * Finaliza la asignación en el periodo si cumple todas las condiciones académicas.
   *
   * @throws ConflictException con `codigo` FINALIZACION_BLOQUEADA y `detalle` con los motivos
   */
  async finalizar(
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ): Promise<EstadoAsignacionPeriodoRespuesta> {
    try {
      return await this.prisma.$transaction(
        async (tx) => {
          // Serializa las solicitudes que compiten por la misma asignación y periodo, y las
          // escrituras de notas y entregables, que toman el mismo bloqueo.
          // La clave primaria compuesta protege además la inserción concurrente.
          await tx.$executeRaw`SET LOCAL lock_timeout = '5s'`;
          await bloquearAsignacionPeriodo(tx, asignacionCursoId, periodoAcademicoId, 'UPDATE');

          const contexto = await this.validarContexto(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            cuentaUsuarioId,
          );
          const existente = await this.buscarEstado(tx, asignacionCursoId, periodoAcademicoId);

          // Una repetición de la misma solicitud no cambia el actor ni la fecha original.
          if (existente?.estado === estado_asignacion_periodo_enum.FINALIZADO) {
            return this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, existente);
          }
          if (contexto.periodo.estado !== estado_periodo.ABIERTO) {
            throw new ConflictException(
              'Solo se puede finalizar una asignación mientras el periodo académico está ABIERTO',
            );
          }

          const { validacion, registrarResultados } = await this.validar(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            contexto.tipoRegistro,
          );
          if (!validacion.puedeFinalizar) {
            throw new ConflictException({
              message: this.mensajeBloqueo(validacion),
              codigo: CODIGO_FINALIZACION_BLOQUEADA,
              detalle: validacion,
            });
          }

          // Lo que queda como oficial (A3) es exactamente lo que se acaba de validar.
          await registrarResultados();
          const registro = await this.registrarFinalizado(
            tx,
            asignacionCursoId,
            periodoAcademicoId,
            cuentaUsuarioId,
            existente !== null,
          );
          return this.respuesta(contexto, asignacionCursoId, periodoAcademicoId, registro);
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 5000,
          timeout: 15000,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        (error.code === 'P2002' ||
          error.code === 'P2028' ||
          error.code === 'P2034' ||
          (error.code === 'P2010' && ['55P03', '40P01'].includes(String(error.meta?.code))))
      ) {
        throw new ConflictException(
          'Otra operación está modificando esta asignación. Actualiza y vuelve a intentarlo.',
        );
      }
      throw error;
    }
  }

  /**
   * Reúne lo que informan A1 (PV-04), A2 (cobertura) y los resultados oficiales de A3, y decide
   * con las reglas de dominio. NO_EVALUABLE no exige hojas ni notas; INCOMPLETA bloquea sin
   * revisar notas. Devuelve además cómo registrar como oficiales los resultados validados.
   */
  private async validar(
    cliente: ClientePrisma,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    tipoRegistro: tipo_registro | null,
  ): Promise<{
    validacion: ResultadoValidacionFinalizacion;
    registrarResultados: () => Promise<void>;
  }> {
    const sinResultados = async (): Promise<void> => undefined;
    const configuracion = await this.proveedorCompetencias.consultar(asignacionCursoId);
    if (configuracion.estadoConfiguracion !== 'CONFIGURADA') {
      return {
        validacion: evaluarFinalizacion(configuracion, null, []),
        registrarResultados: sinResultados,
      };
    }
    if (!tipoRegistro) {
      const incompleta = {
        ...configuracion,
        estadoConfiguracion: 'INCOMPLETA' as const,
        observaciones: ['El año escolar no tiene configurado su régimen de evaluación'],
      };
      return {
        validacion: evaluarFinalizacion(incompleta, null, []),
        registrarResultados: sinResultados,
      };
    }

    const cobertura = await this.validadorCobertura.validarCobertura(
      cliente,
      asignacionCursoId,
      periodoAcademicoId,
      configuracion.competencias,
    );
    const oficiales = await this.proveedorResultados.consultarResultados(cliente, {
      asignacionCursoId,
      periodoAcademicoId,
    });
    return {
      validacion: evaluarFinalizacion(configuracion, cobertura, oficiales.resultados),
      registrarResultados: () => oficiales.registrarComoOficiales(),
    };
  }

  private mensajeBloqueo(validacion: ResultadoValidacionFinalizacion): string {
    const primeros = validacion.motivos
      .slice(0, MOTIVOS_EN_MENSAJE)
      .map((motivo) => motivo.mensaje);
    const restantes = validacion.motivos.length - primeros.length;
    const extra = restantes > 0 ? ` Hay ${restantes} motivo(s) más.` : '';
    return `No se puede finalizar el curso todavía. ${primeros.join(' ')}${extra}`;
  }

  private async registrarFinalizado(
    tx: ClientePrisma,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
    existeRegistro: boolean,
  ) {
    const datos = {
      estado: estado_asignacion_periodo_enum.FINALIZADO,
      finalizado_por_id: cuentaUsuarioId,
      fecha_finalizacion: new Date(),
    };
    if (existeRegistro) {
      return tx.estado_asignacion_periodo.update({
        where: {
          asignacion_curso_id_periodo_academico_id: {
            asignacion_curso_id: asignacionCursoId,
            periodo_academico_id: periodoAcademicoId,
          },
        },
        data: datos,
      });
    }
    return tx.estado_asignacion_periodo.create({
      data: {
        asignacion_curso_id: asignacionCursoId,
        periodo_academico_id: periodoAcademicoId,
        ...datos,
      },
    });
  }

  private buscarEstado(
    prisma: ClientePrisma | PrismaService,
    asignacionCursoId: string,
    periodoAcademicoId: string,
  ) {
    return prisma.estado_asignacion_periodo.findUnique({
      where: {
        asignacion_curso_id_periodo_academico_id: {
          asignacion_curso_id: asignacionCursoId,
          periodo_academico_id: periodoAcademicoId,
        },
      },
    });
  }

  private async validarContexto(
    prisma: ClientePrisma | PrismaService,
    asignacionCursoId: string,
    periodoAcademicoId: string,
    cuentaUsuarioId: string,
  ) {
    const cuenta = await prisma.cuenta_usuario.findUnique({
      where: { id: cuentaUsuarioId },
      select: { persona_id: true },
    });
    if (!cuenta) {
      throw new ForbiddenException('La cuenta no está vinculada a una persona');
    }
    const docente = await prisma.docente.findFirst({
      where: { persona_id: cuenta.persona_id, activo: true },
      select: { id: true },
    });
    if (!docente) {
      throw new ForbiddenException('No existe un perfil docente activo para esta cuenta');
    }

    const asignacion = await prisma.asignacion_curso.findUnique({
      where: { id: asignacionCursoId },
      select: {
        docente_id: true,
        horario: {
          select: {
            seccion_grado_anio: {
              select: {
                anio_escolar_id: true,
                anio_escolar: {
                  select: { configuracion_evaluacion: { select: { tipo_registro: true } } },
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
    if (asignacion.docente_id !== docente.id) {
      throw new ForbiddenException('El docente no es titular de la asignación de curso');
    }

    const periodo = await prisma.periodo_academico.findUnique({
      where: { id: periodoAcademicoId },
      select: { estado: true, anio_escolar_id: true },
    });
    if (!periodo) {
      throw new NotFoundException('Periodo académico no encontrado');
    }
    const seccion = asignacion.horario.seccion_grado_anio;
    if (seccion.anio_escolar_id !== periodo.anio_escolar_id) {
      throw new ConflictException(
        'La asignación de curso y el periodo académico pertenecen a años escolares distintos',
      );
    }

    return {
      anioEscolarId: seccion.anio_escolar_id,
      periodo,
      tipoRegistro: seccion.anio_escolar.configuracion_evaluacion?.tipo_registro ?? null,
    };
  }

  private respuesta(
    contexto: { anioEscolarId: string; periodo: { estado: estado_periodo } },
    asignacionCursoId: string,
    periodoAcademicoId: string,
    estado: {
      estado: estado_asignacion_periodo_enum;
      finalizado_por_id: string | null;
      fecha_finalizacion: Date | null;
    } | null,
  ): EstadoAsignacionPeriodoRespuesta {
    return {
      asignacionCursoId,
      periodoAcademicoId,
      anioEscolarId: contexto.anioEscolarId,
      estado: estado?.estado ?? estado_asignacion_periodo_enum.EN_PROCESO,
      finalizadoPorId: estado?.finalizado_por_id ?? null,
      fechaFinalizacion: estado?.fecha_finalizacion ?? null,
      periodoEstado: contexto.periodo.estado,
    };
  }
}
