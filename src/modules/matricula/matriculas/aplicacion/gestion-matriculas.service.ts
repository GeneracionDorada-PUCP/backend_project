import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  estado_anio_escolar,
  estado_cuenta,
  estado_matricula,
  estado_transaccion,
  Prisma,
  tipo_pago,
  tipo_resultado_promocion,
} from '@prisma/client';
import bcrypt from 'bcrypt';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { MailService } from '../../../../common/mail/mail.service.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { AlmacenDocumentos } from '../dominio/almacen-documentos.js';
import {
  determinarEstadoProceso,
  EstadoProcesoMatricula,
  TipoSolicitudMatricula,
} from '../dominio/estado-proceso.js';
import { FilaProcesoMatriculaEntity } from '../dominio/fila-proceso-matricula.entity.js';
import {
  calcularFechaLimiteMatricula,
  fechaDeHoy,
  generarObligacionesMatricula,
} from '../dominio/obligaciones-matricula.js';
import { RepositorioSolicitudes } from '../dominio/repositorio-solicitudes.js';
import { ListadoProcesoEntity, ResumenProcesoEntity } from '../dominio/resumen-proceso.entity.js';
import { RevisionSolicitudEntity } from '../dominio/revision-solicitud.entity.js';
import type { DatosRegistroEstudianteAdmin } from '../dominio/matricula.types.js';
import { compararFicha } from '../dominio/solicitud-matricula.js';
import {
  DIAS_PLAZO_PAGO_MATRICULA,
  NOMBRE_CERTIFICADO_EDUCACION_FISICA,
  OPCIONES_TRANSACCION,
  PREFIJO_CODIGO_SOLICITUD,
} from '../matriculas.constants.js';
import { ProcesoMatriculaService } from './proceso-matricula.service.js';
import { ReglasMatriculaService } from './reglas-matricula.service.js';
/** Tamaño de página por defecto del listado completo */
const TAMANO_PAGINA_POR_DEFECTO = 10;

/**
 * @description Filtros del listado completo del proceso de matrícula
 */
export interface FiltroProcesoMatricula {
  anioEscolarId?: string;
  buscar?: string;
  gradoId?: string;
  seccionGradoAnioId?: string;
  estado?: EstadoProcesoMatricula;
  pagina?: number;
  tamanoPagina?: number;
}

/**
 * @description Panel del encargado de matrícula: indicadores del proceso, fichas pendientes de
 * validación, listado completo y revisión de la ficha enviada por la familia. Al aprobar, asigna
 * la sección (AD-H02), registra el descuento (AD-H04), marca al estudiante como promovido en el
 * año anterior (AD-H01) y emite la orden de pago.
 */
@Injectable()
export class GestionMatriculasService {
  private readonly logger = new Logger(GestionMatriculasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reglas: ReglasMatriculaService,
    private readonly proceso: ProcesoMatriculaService,
    private readonly solicitudes: RepositorioSolicitudes,
    private readonly almacen: AlmacenDocumentos,
    private readonly mailService: MailService,
  ) {}

  /**
   * Indicadores del proceso de matrícula del año calculados mediante agregaciones directas
   *
   * @param anioEscolarId año del proceso; si no se envía, el próximo año por abrir
   */
  async obtenerResumen(anioEscolarId?: string): Promise<ResumenProcesoEntity> {
    const anio = await this.reglas.obtenerAnioProceso(anioEscolarId);

    // Conteo optimizado en paralelo con índices directos en PostgreSQL sin cargar relaciones en memoria
    const [
      matriculados,
      pendientePago,
      pendienteValidacion,
      observadas,
      matriculasActuales,
      origenes,
      retirados,
    ] = await Promise.all([
      this.prisma.matricula.count({
        where: {
          anio_escolar_id: anio.id,
          estado: estado_matricula.CONFIRMADA,
          estudiante: { fecha_eliminacion: null },
        },
      }),
      this.prisma.matricula.count({
        where: {
          anio_escolar_id: anio.id,
          estado: estado_matricula.PENDIENTE,
          obligacion_pago: { some: {} },
          estudiante: { fecha_eliminacion: null },
        },
      }),
      this.prisma.matricula.count({
        where: {
          anio_escolar_id: anio.id,
          estado: estado_matricula.PENDIENTE,
          fecha_conformidad: { not: null },
          obligacion_pago: { none: {} },
          estudiante: { fecha_eliminacion: null },
        },
      }),
      this.prisma.matricula.count({
        where: {
          anio_escolar_id: anio.id,
          estado: estado_matricula.PENDIENTE,
          fecha_conformidad: null,
          obligacion_pago: { none: {} },
          estudiante: { fecha_eliminacion: null },
        },
      }),
      this.prisma.matricula.findMany({
        where: {
          anio_escolar_id: anio.id,
          estudiante: { fecha_eliminacion: null },
        },
        select: { estudiante_id: true },
      }),
      this.reglas.buscarOrigenesContinuidad(anio),
      this.prisma.matricula.count({
        where: { anio_escolar_id: anio.id, estado: estado_matricula.RETIRADO },
      }),
    ]);

    const idsConMatricula = new Set(matriculasActuales.map((m) => m.estudiante_id));
    const sinIniciar = origenes.filter(
      (o) => !idsConMatricula.has(o.estudianteId) && o.gradoDestino !== null,
    ).length;

    const pendienteActualizacion = sinIniciar + observadas;
    const totalEstudiantes =
      matriculados + pendientePago + pendienteValidacion + pendienteActualizacion;

    return {
      anioEscolarId: anio.id,
      anio: anio.anio,
      totalEstudiantes,
      pendienteValidacion,
      pendienteActualizacion,
      pendientePago,
      matriculados,
      retirados,
    };
  }

  /**
   * Fichas enviadas por las familias que esperan validación, de la más antigua a la más reciente
   *
   * @param anioEscolarId año del proceso
   * @param gradoId filtra por grado destino
   */
  async listarPendientes(
    anioEscolarId?: string,
    gradoId?: string,
  ): Promise<FilaProcesoMatriculaEntity[]> {
    const anio = await this.reglas.obtenerAnioProceso(anioEscolarId);
    return (await this.proceso.listar(anio, undefined, { soloPendientesValidacion: true }))
      .filter(
        (f) =>
          f.estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION &&
          (!gradoId || f.gradoDestino?.id === gradoId),
      )
      .sort((a, b) => (a.fechaEnvio?.getTime() ?? 0) - (b.fechaEnvio?.getTime() ?? 0));
  }

  /**
   * Listado completo del proceso con búsqueda, filtros y paginación
   */
  async listar(filtro: FiltroProcesoMatricula): Promise<ListadoProcesoEntity> {
    const anio = await this.reglas.obtenerAnioProceso(filtro.anioEscolarId);
    const soloConMatricula = Boolean(
      filtro.seccionGradoAnioId ||
      (filtro.estado && filtro.estado !== EstadoProcesoMatricula.SIN_INICIAR),
    );

    const filas = (
      await this.proceso.listar(anio, undefined, {
        soloPendientesValidacion: filtro.estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION,
        soloConMatricula,
        seccionGradoAnioId: filtro.seccionGradoAnioId,
        textoBusqueda: filtro.buscar,
      })
    ).filter((f) => {
      if (filtro.estado && f.estado !== filtro.estado) {
        return false;
      }
      if (filtro.gradoId && f.gradoDestino?.id !== filtro.gradoId) {
        return false;
      }
      return true;
    });

    const tamanoPagina = filtro.tamanoPagina ?? TAMANO_PAGINA_POR_DEFECTO;
    const paginas = Math.max(Math.ceil(filas.length / tamanoPagina), 1);
    const pagina = Math.min(filtro.pagina ?? 1, paginas);
    const inicio = (pagina - 1) * tamanoPagina;

    return {
      elementos: filas.slice(inicio, inicio + tamanoPagina),
      total: filas.length,
      pagina,
      tamanoPagina,
    };
  }

  /**
   * Ficha enviada por la familia preparada para la revisión: datos básicos, cambios respecto de
   * los datos vigentes, sustentos, secciones con vacantes, tarifas e impedimentos.
   *
   * @param matriculaId matrícula del año del proceso
   */
  async obtenerRevision(matriculaId: string): Promise<RevisionSolicitudEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        anio_escolar: true,
        seccion_grado_anio: { select: { id: true, nombre: true, grado_id: true } },
        estudiante: {
          include: {
            persona: true,
            estudiante_apoderado: {
              where: { es_principal: true },
              include: { apoderado: { include: { persona: true } } },
            },
          },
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
      },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }

    const solicitud = await this.solicitudes.obtenerUltimaSolicitud(matriculaId);
    const decision = await this.solicitudes.obtenerUltimaDecision(matriculaId);
    const estado = determinarEstadoProceso({
      estado: matricula.estado,
      fechaConformidad: matricula.fecha_conformidad,
      cantidadObligaciones: matricula._count.obligacion_pago,
      ultimaDecisionTipo: decision?.tipo ?? null,
    });
    const anio = matricula.anio_escolar;

    const documentos = await this.almacen.listar(matriculaId);
    const certificado =
      documentos.find((d) => d.nombre === solicitud?.certificadoEducacionFisica) ??
      [...documentos]
        .reverse()
        .find((d) => d.nombre.endsWith(NOMBRE_CERTIFICADO_EDUCACION_FISICA)) ??
      null;

    const origen = solicitud?.matriculaOrigenId
      ? await this.prisma.matricula.findUnique({
          where: { id: solicitud.matriculaOrigenId },
          include: {
            seccion_grado_anio: {
              select: { nombre: true, grado: { select: { id: true, nombre: true } } },
            },
          },
        })
      : null;

    const impedimentos =
      origen && estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION
        ? await this.reglas.buscarImpedimentos(matricula.estudiante_id, origen)
        : [];

    const advertencias: string[] = [];
    if (origen && estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION) {
      const resultado = await this.prisma.resultado_promocion.findUnique({
        where: { matricula_id: origen.id },
        select: { id: true },
      });
      if (!resultado) {
        advertencias.push(
          'Académico aún no registra el resultado de promoción; al aprobar, el estudiante ' +
            'quedará como PROMOVIDO por decisión administrativa',
        );
      }
    }
    const gradoDestinoId = matricula.seccion_grado_anio?.grado_id ?? solicitud?.gradoDestinoId;
    const secciones = gradoDestinoId
      ? await this.reglas.listarSeccionesConVacantes(anio.id, gradoDestinoId)
      : [];
    if (estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION) {
      if (secciones.every((s) => s.vacantes === 0)) {
        advertencias.push('No quedan vacantes en las secciones del grado destino');
      }
      if (
        solicitud?.propuesta.exoneracionEducacionFisica &&
        !solicitud.anterior?.exoneracionEducacionFisica &&
        !certificado
      ) {
        advertencias.push(
          'Falta el certificado médico que sustenta la exoneración de Educación Física',
        );
      }
    }

    let tarifas: RevisionSolicitudEntity['tarifas'] = null;
    try {
      const vigentes = await this.reglas.obtenerTarifas(anio.id, anio.anio);
      tarifas = {
        montoMatricula: vigentes.montoMatricula,
        montoPension: vigentes.montoPension,
        numeroPensiones: vigentes.cronograma.length,
        fechaLimitePago: calcularFechaLimiteMatricula(
          anio.fecha_inicio,
          fechaDeHoy(),
          DIAS_PLAZO_PAGO_MATRICULA,
        ),
      };
    } catch {
      advertencias.push(
        `El año ${anio.anio} no tiene configurados el monto de matrícula y las pensiones`,
      );
    }

    const seccionSugerida =
      secciones.find((s) => s.vacantes > 0 && s.nombre === origen?.seccion_grado_anio?.nombre) ??
      [...secciones].filter((s) => s.vacantes > 0).sort((a, b) => b.vacantes - a.vacantes)[0] ??
      null;

    const persona = matricula.estudiante.persona;
    const principal = matricula.estudiante.estudiante_apoderado[0]?.apoderado.persona;
    const cuota = matricula.obligacion_pago[0];

    return {
      matriculaId,
      codigoSolicitud: `${PREFIJO_CODIGO_SOLICITUD}-${anio.anio}-${matriculaId.slice(0, 6).toUpperCase()}`,
      tipo:
        solicitud?.tipo ??
        (origen ? TipoSolicitudMatricula.CONTINUIDAD : TipoSolicitudMatricula.ADMISION),
      estado,
      anioEscolarId: anio.id,
      anio: anio.anio,
      fechaEnvio: matricula.fecha_conformidad ?? solicitud?.fechaEnvio ?? null,
      estudiante: {
        id: matricula.estudiante.id,
        codigoEstudiante: matricula.estudiante.codigo_estudiante,
        nombres: persona.nombres,
        apellidoPaterno: persona.apellido_paterno,
        apellidoMaterno: persona.apellido_materno,
        dni: persona.dni,
        fechaNacimiento: persona.fecha_nacimiento,
        genero: persona.genero,
      },
      apoderadoPrincipal: principal
        ? [principal.nombres, principal.apellido_paterno, principal.apellido_materno]
            .filter(Boolean)
            .join(' ')
        : null,
      enviadoPor: solicitud?.enviadoPor ?? null,
      gradoDestino: solicitud
        ? { id: solicitud.gradoDestinoId, nombre: solicitud.gradoDestinoNombre }
        : null,
      gradoActual: origen?.seccion_grado_anio?.grado ?? null,
      seccionActual: origen?.seccion_grado_anio?.nombre ?? null,
      campos: solicitud ? compararFicha(solicitud.anterior, solicitud.propuesta) : [],
      certificadoEducacionFisica: certificado,
      documentos: documentos.filter((d) => d.nombre !== certificado?.nombre),
      observacionAnterior: decision?.tipo === 'OBSERVADA' ? decision.observacion : null,
      porcentajeDescuento: Number(matricula.porcentaje_descuento),
      tarifas,
      seccionesDisponibles: secciones,
      seccionSugeridaId: seccionSugerida?.id ?? null,
      seccionAsignada: matricula.seccion_grado_anio
        ? { id: matricula.seccion_grado_anio.id, nombre: matricula.seccion_grado_anio.nombre }
        : null,
      impedimentos,
      advertencias,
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
    };
  }

  /**
   * Aprueba la ficha y emite la orden de pago: aplica los datos de la familia, asigna la sección
   * reservando la vacante, registra el descuento, marca al estudiante como promovido en el año
   * anterior y genera la cuota de matrícula y las pensiones, todo en una transacción.
   *
   * @param matriculaId matrícula del año del proceso
   * @param datos sección y porcentaje de descuento
   * @param usuario encargado que aprueba
   */
  async aprobar(
    matriculaId: string,
    datos: { seccionGradoAnioId: string; porcentajeDescuento: number },
    usuario: UsuarioAutenticado,
  ): Promise<RevisionSolicitudEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: { anio_escolar: true, _count: { select: { obligacion_pago: true } } },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }
    this.verificarPendienteDeValidacion(matricula);

    const solicitud = await this.solicitudes.obtenerUltimaSolicitud(matriculaId);
    if (!solicitud) {
      throw new UnprocessableEntityException('No se encontró la ficha enviada por la familia');
    }

    const origen = solicitud.matriculaOrigenId
      ? await this.prisma.matricula.findUnique({
          where: { id: solicitud.matriculaOrigenId },
          include: {
            resultado_promocion: { select: { id: true } },
            anio_escolar: { select: { politica_promocion_id: true } },
          },
        })
      : null;
    if (origen) {
      const impedimentos = await this.reglas.buscarImpedimentos(matricula.estudiante_id, origen);
      if (impedimentos.length > 0) {
        throw new UnprocessableEntityException([
          'El estudiante tiene impedimentos administrativos y no puede ser promovido',
          ...impedimentos,
        ]);
      }
    }

    const anio = matricula.anio_escolar;
    const seccion = await this.reglas.obtenerSeccionDelAnio(datos.seccionGradoAnioId, anio.id);
    if (seccion.grado_id !== solicitud.gradoDestinoId) {
      throw new UnprocessableEntityException(
        `Al estudiante le corresponde ${solicitud.gradoDestinoNombre}; elija una sección de ese grado`,
      );
    }
    if (
      solicitud.propuesta.exoneracionEducacionFisica &&
      !solicitud.anterior?.exoneracionEducacionFisica &&
      !solicitud.certificadoEducacionFisica
    ) {
      throw new UnprocessableEntityException(
        'Falta el certificado médico de la exoneración de Educación Física; devuelva la ficha con una observación',
      );
    }


    const tarifas = await this.reglas.obtenerTarifas(anio.id, anio.anio);

    // Fecha actual, utilizada para calcular las obligaciones.
    const hoy = fechaDeHoy();

    const fechaLimite = calcularFechaLimiteMatricula(
      anio.fecha_inicio,
      hoy,
      DIAS_PLAZO_PAGO_MATRICULA,
    );

    const obligaciones = generarObligacionesMatricula(
      tarifas,
      datos.porcentajeDescuento,
      fechaLimite,
      hoy,
    );

    await this.prisma.$transaction(async (tx) => {
      // Vuelve a leer dentro de la transacción: otro encargado pudo aprobarla al mismo tiempo
      const vigente = await tx.matricula.findUniqueOrThrow({
        where: { id: matriculaId },
        include: { _count: { select: { obligacion_pago: true } } },
      });
      this.verificarPendienteDeValidacion(vigente);

      await this.reglas.reservarVacante(tx, datos.seccionGradoAnioId);
      await this.proceso.aplicarFicha(tx, matricula.estudiante_id, solicitud.propuesta);

      // AD-H01: el estudiante queda "Promovido" en la matrícula del año anterior.
      // Si el módulo Académico ya registró el resultado (AC-H27), se respeta; si no, la decisión
      // es administrativa y queda marcada en el detalle para distinguirla del cálculo académico.
      if (origen && !origen.resultado_promocion) {
        await tx.resultado_promocion.create({
          data: {
            matricula_id: origen.id,
            resultado: tipo_resultado_promocion.PROMOVIDO,
            politica_promocion_id: origen.anio_escolar.politica_promocion_id,
            detalle: {
              origen: 'ADMINISTRACION',
              motivo: 'Promoción registrada al aprobar la matrícula por continuidad (AD-H01)',
              cuentaUsuarioId: usuario.id,
            },
          },
        });
      }

      await tx.matricula.update({
        where: { id: matriculaId },
        data: {
          seccion_grado_anio_id: datos.seccionGradoAnioId,
          porcentaje_descuento: datos.porcentajeDescuento,
          monto_total: obligaciones[0].montoTotal,
          fecha_modificacion: new Date(),
        },
      });
      await tx.obligacion_pago.createMany({
        data: obligaciones.map((o) => ({
          matricula_id: matriculaId,
          anio_escolar_id: anio.id,
          concepto: o.concepto,
          tipo_pago: o.tipoPago,
          numero_cuota: o.numeroCuota,
          monto_base: o.montoBase,
          descuento_aplicado: o.descuento,
          mora_calculada: 0,
          monto_total: o.montoTotal,
          fecha_limite_pago: o.fechaLimitePago,
        })),
      });

      await this.solicitudes.registrarDecision(
        {
          matriculaId,
          tipo: 'APROBADA',
          observacion: null,
          datosAplicados: solicitud.propuesta,
          cuentaUsuarioId: usuario.id,
          fecha: new Date(),
        },
        tx,
      );
    }, OPCIONES_TRANSACCION);

    this.logger.log(`Ficha de la matrícula ${matriculaId} aprobada; orden de pago emitida`);
    return this.obtenerRevision(matriculaId);
  }

  /**
   * Devuelve la ficha a la familia con una observación para que la corrija y la vuelva a enviar
   *
   * @param matriculaId matrícula del año del proceso
   * @param observacion motivo de la devolución
   * @param usuario encargado que observa
   */
  async observar(
    matriculaId: string,
    observacion: string,
    usuario: UsuarioAutenticado,
  ): Promise<RevisionSolicitudEntity> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: { _count: { select: { obligacion_pago: true } } },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }
    this.verificarPendienteDeValidacion(matricula);

    await this.prisma.$transaction(async (tx) => {
      await tx.matricula.update({
        where: { id: matriculaId },
        data: { fecha_conformidad: null, fecha_modificacion: new Date() },
      });
      await this.solicitudes.registrarDecision(
        {
          matriculaId,
          tipo: 'OBSERVADA',
          observacion: observacion.trim(),
          datosAplicados: null,
          cuentaUsuarioId: usuario.id,
          fecha: new Date(),
        },
        tx,
      );
    }, OPCIONES_TRANSACCION);

    this.logger.log(`Ficha de la matrícula ${matriculaId} devuelta con observaciones`);
    return this.obtenerRevision(matriculaId);
  }

  private verificarPendienteDeValidacion(
    matricula: Prisma.matriculaGetPayload<{
      include: { _count: { select: { obligacion_pago: true } } };
    }>,
  ): void {
    const estado = determinarEstadoProceso({
      estado: matricula.estado,
      fechaConformidad: matricula.fecha_conformidad,
      cantidadObligaciones: matricula._count.obligacion_pago,
    });
    if (
      estado === EstadoProcesoMatricula.PENDIENTE_PAGO ||
      estado === EstadoProcesoMatricula.MATRICULADO
    ) {
      throw new ConflictException('La ficha ya fue aprobada y la orden de pago ya fue emitida');
    }
    if (estado !== EstadoProcesoMatricula.PENDIENTE_VALIDACION) {
      throw new UnprocessableEntityException(
        'La ficha no está pendiente de validación: la familia aún debe enviarla o corregirla',
      );
    }
  }

  /**
   * Registra a un estudiante nuevo desde el panel del administrador: crea su persona, el
   * estudiante y la matrícula PENDIENTE del año indicado. Según el modo, crea al apoderado con su
   * cuenta de acceso o vincula uno existente. Todo ocurre en una sola transacción.
   *
   * La contraseña inicial del apoderado nuevo solo se devuelve en esta respuesta. Los datos que el
   * formulario no pide, como el género, se dejan vacíos en lugar de suponerlos.
   *
   * @throws UnprocessableEntityException si el año no existe o está cerrado, o el apoderado no existe
   * @throws ConflictException si el DNI o el correo de acceso ya están registrados
   */
  async registrarEstudianteAdmin(datos: DatosRegistroEstudianteAdmin): Promise<{
    mensaje: string;
    estudianteId: string;
    credenciales?: { correo: string };
  }> {
    const anio = await this.prisma.anio_escolar.findUnique({ where: { id: datos.anioEscolarId } });
    if (!anio) {
      throw new UnprocessableEntityException('El año escolar indicado no existe');
    }
    if (anio.activo === estado_anio_escolar.CERRADO) {
      throw new UnprocessableEntityException(
        `El año escolar ${anio.anio} está cerrado y no admite matrículas`,
      );
    }

    const rolApoderado = await this.prisma.rol.findFirst({ where: { nombre: Rol.APODERADO } });
    if (!rolApoderado) {
      throw new UnprocessableEntityException('El rol Apoderado no está configurado');
    }

    // Contraseña inicial acordada para los apoderados nuevos. El hash se calcula antes de abrir
    // la transacción para no alargarla
    const contrasenaTemporal =
      datos.modoApoderado === 'CREAR' ? `Colegio${new Date().getFullYear()}!` : undefined;
    const contrasenaHash = contrasenaTemporal
      ? await bcrypt.hash(contrasenaTemporal, 10)
      : undefined;

    try {
      const resultado = await this.prisma.$transaction(async (tx) => {
        const personaEstudiante = await tx.persona.create({
          data: {
            dni: datos.dniEstudiante,
            nombres: datos.nombresEstudiante,
            apellido_paterno: datos.apellidoPaternoEstudiante,
            apellido_materno: datos.apellidoMaternoEstudiante || null,
            fecha_nacimiento: datos.fechaNacimientoEstudiante,
            genero: datos.generoEstudiante || null,
          },
        });

        const estudiante = await tx.estudiante.create({
          data: {
            persona_id: personaEstudiante.id,
            codigo_estudiante: `EST-${datos.dniEstudiante}`,
          },
        });

        let apoderadoId: string;
        let credenciales: { correo: string } | undefined;

        if (datos.modoApoderado === 'EXISTENTE') {
          const existente = await tx.apoderado.findFirst({
            where: { id: datos.apoderadoId, fecha_eliminacion: null },
            select: { id: true },
          });
          if (!existente) {
            throw new UnprocessableEntityException('El apoderado seleccionado no existe');
          }
          apoderadoId = existente.id;
        } else {
          // Solo se quitan espacios: el login compara el correo tal cual se registró
          const correoAcceso = (datos.correoApoderado ?? '').trim();
          const personaApoderado = await tx.persona.create({
            data: {
              dni: datos.dniApoderado as string,
              nombres: datos.nombresApoderado as string,
              apellido_paterno: datos.apellidoPaternoApoderado as string,
              apellido_materno: datos.apellidoMaternoApoderado || null,
              fecha_nacimiento: datos.fechaNacimientoApoderado as Date,
              telefono: datos.telefonoApoderado || null,
              correo: correoAcceso,
            },
          });
          const apoderado = await tx.apoderado.create({
            data: { persona_id: personaApoderado.id },
          });
          apoderadoId = apoderado.id;

          const cuenta = await tx.cuenta_usuario.create({
            data: {
              persona_id: personaApoderado.id,
              correo_acceso: correoAcceso,
              contrasena_hash: contrasenaHash as string,
              estado: estado_cuenta.ACTIVA,
            },
          });
          await tx.cuenta_rol.create({
            data: { cuenta_usuario_id: cuenta.id, rol_id: rolApoderado.id },
          });

          credenciales = { correo: correoAcceso };
        }

        await tx.estudiante_apoderado.create({
          data: {
            estudiante_id: estudiante.id,
            apoderado_id: apoderadoId,
            parentesco: datos.parentesco,
            es_principal: true,
          },
        });

        // La sección es provisional: el encargado la confirma al aprobar la ficha
        const seccion = await tx.seccion_grado_anio.findFirst({
          where: { anio_escolar_id: anio.id, grado_id: datos.gradoId },
          orderBy: { nombre: 'asc' },
          select: { id: true },
        });

        await tx.matricula.create({
          data: {
            estudiante_id: estudiante.id,
            anio_escolar_id: anio.id,
            seccion_grado_anio_id: seccion?.id ?? null,
            estado: estado_matricula.PENDIENTE,
            monto_total: 0,
            porcentaje_descuento: 0,
          },
        });

        return {
          mensaje:
            datos.modoApoderado === 'CREAR'
              ? 'Estudiante registrado correctamente. Las credenciales de acceso fueron enviadas al correo del apoderado.'
              : 'Estudiante registrado e iniciado en matrícula correctamente.',
          estudianteId: estudiante.id,
          credenciales,
        };
      }, OPCIONES_TRANSACCION);

      // Envío asíncrono de correo con las credenciales al apoderado nuevo sin bloquear la respuesta
      if (datos.modoApoderado === 'CREAR' && contrasenaTemporal && datos.correoApoderado) {
        const correo = datos.correoApoderado.trim();
        const nombreCompleto = `${datos.nombresApoderado} ${datos.apellidoPaternoApoderado}`;
        void this.mailService
          .enviarCredencialesIniciales({
            destinatario: correo,
            nombrePersona: nombreCompleto,
            correoAcceso: correo,
            contrasenaTemporal,
            rol: Rol.APODERADO,
          })
          .catch((err: unknown) => {
            const errorMsg = err instanceof Error ? err.message : String(err);
            this.logger.error(
              `[GestionMatriculasService] Error enviando credenciales a '${correo}': ${errorMsg}`,
            );
          });
      }

      return resultado;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(
          'El DNI o el correo de acceso ya están registrados en el sistema',
        );
      }
      throw error;
    }
  }

  async buscarApoderados(criterio: string) {
    if (!criterio || criterio.trim().length < 2) {
      return [];
    }

    const termino = criterio.trim();

    const apoderados = await this.prisma.apoderado.findMany({
      where: {
        persona: {
          OR: [
            { dni: { contains: termino } },
            { nombres: { contains: termino, mode: 'insensitive' } },
            { apellido_paterno: { contains: termino, mode: 'insensitive' } },
            { apellido_materno: { contains: termino, mode: 'insensitive' } },
          ],
        },
      },
      include: {
        persona: {
          include: {
            cuenta_usuario: true,
          },
        },
      },
      take: 5,
    });

    return apoderados.map((a) => ({
      apoderadoId: a.id,
      personaId: a.persona.id,
      dni: a.persona.dni,
      nombreCompleto:
        `${a.persona.nombres} ${a.persona.apellido_paterno} ${a.persona.apellido_materno || ''}`.trim(),
      correo: a.persona.cuenta_usuario?.correo_acceso || a.persona.correo || 'Sin correo',
      telefono: a.persona.telefono || 'Sin teléfono',
    }));
  }
}
