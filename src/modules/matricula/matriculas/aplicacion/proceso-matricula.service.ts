import { Injectable } from '@nestjs/common';
import { anio_escolar, estado_transaccion, Prisma, tipo_pago } from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  determinarEstadoProceso,
  EstadoProcesoMatricula,
  TipoSolicitudMatricula,
} from '../dominio/estado-proceso.js';
import { FilaProcesoMatriculaEntity } from '../dominio/fila-proceso-matricula.entity.js';
import { RepositorioSolicitudes } from '../dominio/repositorio-solicitudes.js';
import type { DatosFichaSolicitud } from '../dominio/solicitud-matricula.js';
import { OrigenContinuidad, ReglasMatriculaService } from './reglas-matricula.service.js';
import type { SolicitudMatricula } from '../dominio/solicitud-matricula.js';

/** Relaciones de la matrícula del año que se necesitan para armar la fila del proceso */
const MATRICULA_PROCESO_INCLUDE = {
  estudiante: {
    select: {
      id: true,
      codigo_estudiante: true,
      persona: {
        select: { nombres: true, apellido_paterno: true, apellido_materno: true, dni: true },
      },
    },
  },
  seccion_grado_anio: {
    select: { id: true, nombre: true, grado: { select: { id: true, nombre: true } } },
  },
  obligacion_pago: {
    where: { tipo_pago: tipo_pago.MATRICULA },
    orderBy: { fecha_creacion: 'desc' },
    take: 1,
    include: {
      pago_transaccion: {
        where: { estado_transaccion: estado_transaccion.PAGADO },
        select: { comprobante_pago: { select: { id: true } } },
      },
    },
  },
  _count: { select: { obligacion_pago: true } },
} as const satisfies Prisma.matriculaInclude;

type MatriculaProceso = Prisma.matriculaGetPayload<{ include: typeof MATRICULA_PROCESO_INCLUDE }>;

/**
 * Opciones para filtrar las matrículas directo en la base de datos
 */
export interface OpcionesListarProceso {
  soloPendientesValidacion?: boolean;
  soloConMatricula?: boolean;
  seccionGradoAnioId?: string;
  textoBusqueda?: string;
}

/**
 * @description Arma la situación de cada estudiante en el proceso de matrícula de un año:
 * quiénes pueden continuar y aún no inician, cuyas fichas esperan validación, quiénes deben
 * pagar y quiénes ya están matriculados. La usan el panel del administrador y el portal del
 * apoderado.
 */
@Injectable()
export class ProcesoMatriculaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reglas: ReglasMatriculaService,
    private readonly solicitudes: RepositorioSolicitudes,
  ) {}

  /**
   * Lista la situación de los estudiantes en el proceso de matrícula del año indicado
   *
   * @param anio año escolar del proceso
   * @param estudianteIds limita la consulta a estos estudiantes (portal del apoderado)
   * @param opciones filtros aplicables en base de datos para optimizar rendimiento
   * @returns una fila por estudiante, ordenada por apellidos
   */
  async listar(
    anio: anio_escolar,
    estudianteIds?: string[],
    opciones?: OpcionesListarProceso,
  ): Promise<FilaProcesoMatriculaEntity[]> {
    const whereMatricula: Prisma.matriculaWhereInput = {
      anio_escolar_id: anio.id,
      estudiante: { fecha_eliminacion: null },
      ...(estudianteIds ? { estudiante_id: { in: estudianteIds } } : {}),
      ...(opciones?.seccionGradoAnioId
        ? { seccion_grado_anio_id: opciones.seccionGradoAnioId }
        : {}),
    };

    if (opciones?.soloPendientesValidacion) {
      whereMatricula.estado = 'PENDIENTE';
      whereMatricula.fecha_conformidad = { not: null };
      whereMatricula.obligacion_pago = { none: {} };
    }

    if (opciones?.textoBusqueda && opciones.textoBusqueda.trim().length > 0) {
      const termino = opciones.textoBusqueda.trim();
      whereMatricula.estudiante = {
        fecha_eliminacion: null,
        OR: [
          { codigo_estudiante: { contains: termino, mode: 'insensitive' } },
          { persona: { dni: { contains: termino, mode: 'insensitive' } } },
          { persona: { nombres: { contains: termino, mode: 'insensitive' } } },
          { persona: { apellido_paterno: { contains: termino, mode: 'insensitive' } } },
          { persona: { apellido_materno: { contains: termino, mode: 'insensitive' } } },
        ],
      };
    }

    const matriculas = await this.prisma.matricula.findMany({
      where: whereMatricula,
      include: MATRICULA_PROCESO_INCLUDE,
    });

    // Si solo nos interesan las matrículas existentes o pendientes, acotamos la búsqueda de continuidad a esos IDs
    const idsParaOrigen =
      estudianteIds ??
      (opciones?.soloPendientesValidacion || opciones?.soloConMatricula
        ? matriculas.map((m) => m.estudiante_id)
        : undefined);

    const [origenes, solicitudes] = await Promise.all([
      this.reglas.buscarOrigenesContinuidad(anio, idsParaOrigen),
      this.solicitudes.obtenerUltimasSolicitudes(matriculas.map((m) => m.id)),
    ]);

    const origenPorEstudiante = new Map(origenes.map((o) => [o.estudianteId, o]));
    const filas = matriculas.map((m) => {
      const solicitud = solicitudes.get(m.id);
      const origen = origenPorEstudiante.get(m.estudiante_id) ?? null;
      const tipo =
        solicitud?.tipo ??
        (origen ? TipoSolicitudMatricula.CONTINUIDAD : TipoSolicitudMatricula.ADMISION);
      const gradoDestino =
        m.seccion_grado_anio?.grado ??
        (solicitud
          ? { id: solicitud.gradoDestinoId, nombre: solicitud.gradoDestinoNombre }
          : (origen?.gradoDestino ?? null));

      return this.aFila(m, tipo, gradoDestino, origen, solicitud);
    });

    // Si solo nos interesan los que tienen matrícula o pendientes de validación, no consultamos los sin iniciar
    if (opciones?.soloPendientesValidacion || opciones?.soloConMatricula) {
      return filas.sort(
        (a, b) =>
          a.apellidoPaterno.localeCompare(b.apellidoPaterno, 'es') ||
          (a.apellidoMaterno ?? '').localeCompare(b.apellidoMaterno ?? '', 'es') ||
          a.nombres.localeCompare(b.nombres, 'es'),
      );
    }

    // Estudiantes que pueden continuar y todavía no inician la matrícula del año
    const conMatricula = new Set(matriculas.map((m) => m.estudiante_id));
    const pendientes = origenes.filter(
      (o) => !conMatricula.has(o.estudianteId) && o.gradoDestino !== null,
    );
    if (pendientes.length > 0) {
      // La búsqueda también aplica a quienes aún no inician la matrícula del año
      const estudiantes = await this.prisma.estudiante.findMany({
        where: {
          id: { in: pendientes.map((o) => o.estudianteId) },
          ...this.filtroBusqueda(opciones?.textoBusqueda),
        },
        select: {
          id: true,
          codigo_estudiante: true,
          persona: {
            select: { nombres: true, apellido_paterno: true, apellido_materno: true, dni: true },
          },
        },
      });
      const porId = new Map(estudiantes.map((e) => [e.id, e]));
      for (const origen of pendientes) {
        const estudiante = porId.get(origen.estudianteId);
        if (!estudiante) {
          continue;
        }
        filas.push({
          estudianteId: estudiante.id,
          codigoEstudiante: estudiante.codigo_estudiante,
          nombres: estudiante.persona.nombres,
          apellidoPaterno: estudiante.persona.apellido_paterno,
          apellidoMaterno: estudiante.persona.apellido_materno,
          dni: estudiante.persona.dni,
          tipo: TipoSolicitudMatricula.CONTINUIDAD,
          estado: EstadoProcesoMatricula.SIN_INICIAR,
          matriculaId: null,
          fechaEnvio: null,
          gradoDestino: origen.gradoDestino,
          seccion: null,
          gradoActual: origen.gradoOrigen,
          seccionActual: origen.seccionOrigenNombre,
          porcentajeDescuento: origen.porcentajeDescuento,
          ordenPago: null,
          resultadoPromocion: origen.resultadoPromocion,
          bloqueoAcademico: origen.bloqueoAcademico,
          fechaRetiro: null,
          motivoRetiro: null,
        });
      }
    }

    return filas.sort(
      (a, b) =>
        a.apellidoPaterno.localeCompare(b.apellidoPaterno, 'es') ||
        (a.apellidoMaterno ?? '').localeCompare(b.apellidoMaterno ?? '', 'es') ||
        a.nombres.localeCompare(b.nombres, 'es'),
    );
  }

  /**
   * Datos vigentes de la ficha del estudiante: ficha complementaria, teléfono de contacto y el
   * último contacto de emergencia aprobado. Devuelve null si el colegio aún no tiene datos.
   *
   * @param estudianteId id del estudiante
   */
  async obtenerFichaVigente(estudianteId: string): Promise<DatosFichaSolicitud | null> {
    const estudiante = await this.prisma.estudiante.findUnique({
      where: { id: estudianteId },
      select: {
        persona: { select: { telefono: true, direccion: true } },
        ficha_complementaria: true,
        matricula: { select: { id: true } },
      },
    });
    if (!estudiante) {
      return null;
    }
    const aprobado = await this.solicitudes.obtenerUltimosDatosAprobados(
      estudiante.matricula.map((m) => m.id),
    );
    const ficha = estudiante.ficha_complementaria;
    if (!ficha && !aprobado?.datosAplicados) {
      return null;
    }

    const previos = aprobado?.datosAplicados ?? null;
    return {
      domicilioFamiliar:
        ficha?.domicilio_familiar ??
        previos?.domicilioFamiliar ??
        estudiante.persona.direccion ??
        '',
      telefonoContacto: estudiante.persona.telefono ?? previos?.telefonoContacto ?? '',
      contactoEmergencia: previos?.contactoEmergencia ?? {
        nombreCompleto: '',
        parentesco: 'OTRO',
        dni: '',
        telefono: '',
      },
      tallaCm:
        ficha?.talla_cm !== null && ficha?.talla_cm !== undefined ? Number(ficha.talla_cm) : null,
      pesoKg:
        ficha?.peso_kg !== null && ficha?.peso_kg !== undefined ? Number(ficha.peso_kg) : null,
      grupoSanguineo: ficha?.grupo_sanguineo ?? null,
      alergias: ficha?.alergias ?? null,
      condicionesMedicas: ficha?.condiciones_medicas ?? null,
      seguroMedico: ficha?.seguro_medico ?? null,
      exoneracionReligion: ficha?.exoneracion_religion ?? false,
      exoneracionEducacionFisica: ficha?.exoneracion_educacion_fisica ?? false,
    };
  }

  /**
   * Aplica los datos aprobados a la ficha complementaria y al teléfono de contacto del
   * estudiante. El contacto de emergencia queda en la decisión aprobada (no hay columna en la BD).
   *
   * @param tx transacción en curso
   * @param estudianteId id del estudiante
   * @param datos datos aprobados
   */
  async aplicarFicha(
    tx: Prisma.TransactionClient,
    estudianteId: string,
    datos: DatosFichaSolicitud,
  ): Promise<void> {
    const ficha = {
      domicilio_familiar: datos.domicilioFamiliar,
      talla_cm: datos.tallaCm,
      peso_kg: datos.pesoKg,
      grupo_sanguineo: datos.grupoSanguineo,
      alergias: datos.alergias,
      condiciones_medicas: datos.condicionesMedicas,
      seguro_medico: datos.seguroMedico,
      exoneracion_religion: datos.exoneracionReligion,
      exoneracion_educacion_fisica: datos.exoneracionEducacionFisica,
      fecha_modificacion: new Date(),
    };
    await tx.ficha_complementaria.upsert({
      where: { estudiante_id: estudianteId },
      create: { estudiante_id: estudianteId, ...ficha },
      update: ficha,
    });

    const estudiante = await tx.estudiante.findUniqueOrThrow({
      where: { id: estudianteId },
      select: { persona_id: true },
    });
    await tx.persona.update({
      where: { id: estudiante.persona_id },
      data: { telefono: datos.telefonoContacto, fecha_modificacion: new Date() },
    });
  }

  private filtroBusqueda(texto?: string): Prisma.estudianteWhereInput {
    const termino = texto?.trim();
    if (!termino) {
      return {};
    }
    return {
      OR: [
        { codigo_estudiante: { contains: termino, mode: 'insensitive' } },
        { persona: { dni: { contains: termino, mode: 'insensitive' } } },
        { persona: { nombres: { contains: termino, mode: 'insensitive' } } },
        { persona: { apellido_paterno: { contains: termino, mode: 'insensitive' } } },
        { persona: { apellido_materno: { contains: termino, mode: 'insensitive' } } },
      ],
    };
  }

  private aFila(
    m: MatriculaProceso,
    tipo: TipoSolicitudMatricula,
    gradoDestino: { id: string; nombre: string } | null,
    origen: OrigenContinuidad | null,
    solicitud?:
      (SolicitudMatricula & { decision?: { tipo?: string; fecha?: Date | string } | null }) | null,
  ): FilaProcesoMatriculaEntity {
    const persona = m.estudiante.persona;
    const cuota = m.obligacion_pago[0];

    const decisionObj = (solicitud as { decision?: { tipo?: string; fecha?: Date | string } })
      ?.decision;

    // 1. Obtener el estado base
    let estado = determinarEstadoProceso({
      estado: m.estado,
      fechaConformidad: m.fecha_conformidad,
      cantidadObligaciones: m._count.obligacion_pago,
      ultimaDecisionTipo: decisionObj?.tipo ?? null,
    });
    if (solicitud && !m.fecha_conformidad) {
      estado = EstadoProcesoMatricula.OBSERVADA;
    }

    // 2. Si la última decisión fue 'OBSERVADA', comparar fechas para saber si ya reenvió
    if (decisionObj?.tipo === 'OBSERVADA') {
      const fechaDecision = decisionObj.fecha ? new Date(decisionObj.fecha).getTime() : 0;
      const fechaEnvio = m.fecha_conformidad ? new Date(m.fecha_conformidad).getTime() : 0;

      if (fechaEnvio > fechaDecision) {
        // La familia ya reenvió las correcciones
        estado = EstadoProcesoMatricula.PENDIENTE_VALIDACION;
      } else {
        // La ficha sigue observada esperando corrección
        estado = EstadoProcesoMatricula.OBSERVADA;
      }
    }

    return {
      estudianteId: m.estudiante.id,
      codigoEstudiante: m.estudiante.codigo_estudiante,
      nombres: persona.nombres,
      apellidoPaterno: persona.apellido_paterno,
      apellidoMaterno: persona.apellido_materno,
      dni: persona.dni,
      tipo,
      estado,
      matriculaId: m.id,
      fechaEnvio: m.fecha_conformidad,
      gradoDestino,
      seccion: m.seccion_grado_anio
        ? { id: m.seccion_grado_anio.id, nombre: m.seccion_grado_anio.nombre }
        : null,
      gradoActual: origen?.gradoOrigen ?? null,
      seccionActual: origen?.seccionOrigenNombre ?? null,
      porcentajeDescuento: Number(m.porcentaje_descuento),
      ordenPago: cuota
        ? {
            obligacionId: cuota.id,
            concepto: cuota.concepto,
            montoBase: Number(cuota.monto_base),
            descuento: Number(cuota.descuento_aplicado),
            montoTotal: Number(cuota.monto_total),
            fechaLimitePago: cuota.fecha_limite_pago,
            estado: cuota.estado_obligacion,
            comprobanteId:
              cuota.pago_transaccion.find((p) => p.comprobante_pago)?.comprobante_pago?.id ?? null,
          }
        : null,
      resultadoPromocion: origen?.resultadoPromocion ?? null,
      bloqueoAcademico: origen?.bloqueoAcademico ?? null,
      fechaRetiro: m.fecha_retiro,
      motivoRetiro: m.motivo_retiro,
    };
  }
}
