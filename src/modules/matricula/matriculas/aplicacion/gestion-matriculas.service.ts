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

const TAMANO_PAGINA_POR_DEFECTO = 10;

export interface FiltroProcesoMatricula {
  anioEscolarId?: string;
  buscar?: string;
  gradoId?: string;
  seccionGradoAnioId?: string;
  estado?: EstadoProcesoMatricula;
  pagina?: number;
  tamanoPagina?: number;
}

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

  async obtenerResumen(anioEscolarId?: string): Promise<ResumenProcesoEntity> {
    const anio = await this.reglas.obtenerAnioProceso(anioEscolarId);

    const matriculasActuales = await this.prisma.matricula.findMany({
      where: {
        anio_escolar_id: anio.id,
        OR: [{ estado: estado_matricula.RETIRADO }, { estudiante: { fecha_eliminacion: null } }],
      },
      select: {
        id: true,
        estudiante_id: true,
        estado: true,
        fecha_conformidad: true,
        _count: { select: { obligacion_pago: true } },
      },
    });

    let matriculados = 0;
    let pendientePago = 0;
    let observadas = 0;
    let retirados = 0;
    const pendientesConformidadIds: string[] = [];
    const idsConMatricula = new Set<string>();

    for (const m of matriculasActuales) {
      if (m.estado === estado_matricula.RETIRADO) {
        retirados++;
        continue;
      }
      idsConMatricula.add(m.estudiante_id);
      if (m.estado === estado_matricula.CONFIRMADA) {
        matriculados++;
      } else if (m.estado === estado_matricula.PENDIENTE) {
        if (m._count.obligacion_pago > 0) {
          pendientePago++;
        } else if (m.fecha_conformidad !== null) {
          pendientesConformidadIds.push(m.id);
        } else {
          observadas++;
        }
      }
    }

    const solicitudesMap =
      pendientesConformidadIds.length > 0
        ? await this.solicitudes.obtenerUltimasSolicitudes(pendientesConformidadIds)
        : new Map();

    const pendienteValidacion = pendientesConformidadIds.filter((id) =>
      solicitudesMap.has(id),
    ).length;
    const pendienteValidacionDescuento = pendientesConformidadIds.length - pendienteValidacion;

    const origenes =
      anio.activo === estado_anio_escolar.POR_ABRIR
        ? []
        : await this.reglas.buscarOrigenesContinuidad(anio);

    const sinIniciar = origenes.filter(
      (o) => !idsConMatricula.has(o.estudianteId) && o.gradoDestino !== null,
    ).length;

    const pendienteActualizacion = sinIniciar + observadas;
    const totalEstudiantes =
      matriculados +
      pendientePago +
      pendienteValidacion +
      pendienteValidacionDescuento +
      pendienteActualizacion;

    return {
      anioEscolarId: anio.id,
      anio: anio.anio,
      totalEstudiantes,
      pendienteValidacion,
      pendienteValidacionDescuento,
      pendienteActualizacion,
      pendientePago,
      matriculados,
      retirados,
    } as ResumenProcesoEntity;
  }
  async listarPendientes(
    anioEscolarId?: string,
    gradoId?: string,
  ): Promise<FilaProcesoMatriculaEntity[]> {
    const anio = await this.reglas.obtenerAnioProceso(anioEscolarId);
    return (await this.proceso.listar(anio, undefined, { soloPendientesValidacion: true }))
      .filter(
        (f) =>
          f.estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION &&
          (f as { etapaContinuidad?: string }).etapaContinuidad !==
            'PENDIENTE_VALIDACION_DESCUENTO' &&
          (!gradoId || f.gradoDestino?.id === gradoId),
      )
      .sort((a, b) => (a.fechaEnvio?.getTime() ?? 0) - (b.fechaEnvio?.getTime() ?? 0));
  }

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
      motivoDescuento: matricula.motivo_descuento,
      tarifas,
      seccionesDisponibles: secciones,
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

  async aprobar(
    matriculaId: string,
    datos: { seccionGradoAnioId?: string; porcentajeDescuento: number; motivoDescuento?: string },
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
    // La sección la elige el encargado: no se asigna automáticamente
    if (!datos.seccionGradoAnioId) {
      throw new UnprocessableEntityException('Asigne una sección antes de emitir la orden de pago');
    }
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
      const vigente = await tx.matricula.findUniqueOrThrow({
        where: { id: matriculaId },
        include: { _count: { select: { obligacion_pago: true } } },
      });
      this.verificarPendienteDeValidacion(vigente);

      const seccionFinalId = seccion.id;
      await this.reglas.reservarVacante(tx, seccionFinalId, matriculaId);

      await this.proceso.aplicarFicha(tx, matricula.estudiante_id, solicitud.propuesta);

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
          seccion_grado_anio_id: seccionFinalId,
          seccion_confirmada: true,
          porcentaje_descuento: datos.porcentajeDescuento,
          motivo_descuento:
            datos.porcentajeDescuento > 0 ? datos.motivoDescuento?.trim() || null : null,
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

  /**
   * Asigna la sección de una matrícula antes de emitir su orden de pago (bandeja de descuentos).
   * Verifica que la sección sea del grado que le corresponde y que tenga vacante.
   *
   * @param matriculaId matrícula aún sin orden de pago
   * @param seccionGradoAnioId sección elegida por el encargado
   */
  async asignarSeccion(
    matriculaId: string,
    seccionGradoAnioId: string,
  ): Promise<{ matriculaId: string; seccion: { id: string; nombre: string } }> {
    const matricula = await this.prisma.matricula.findUnique({
      where: { id: matriculaId },
      include: {
        anio_escolar: true,
        seccion_grado_anio: { select: { grado_id: true } },
        _count: { select: { obligacion_pago: true } },
      },
    });
    if (!matricula) {
      throw new NotFoundException(`Matrícula con ID '${matriculaId}' no encontrada`);
    }
    if (matricula.estado !== estado_matricula.PENDIENTE || matricula._count.obligacion_pago > 0) {
      throw new UnprocessableEntityException(
        'La sección solo se asigna antes de emitir la orden de pago',
      );
    }
    const seccion = await this.reglas.obtenerSeccionDelAnio(
      seccionGradoAnioId,
      matricula.anio_escolar_id,
    );
    const solicitud = await this.solicitudes.obtenerUltimaSolicitud(matriculaId);
    let gradoDestinoId =
      solicitud?.gradoDestinoId ?? matricula.seccion_grado_anio?.grado_id ?? null;
    if (!gradoDestinoId) {
      const [origen] = await this.reglas.buscarOrigenesContinuidad(matricula.anio_escolar, [
        matricula.estudiante_id,
      ]);
      gradoDestinoId = origen?.gradoDestino?.id ?? null;
    }
    if (gradoDestinoId && seccion.grado_id !== gradoDestinoId) {
      throw new UnprocessableEntityException(
        'La sección elegida no es del grado que le corresponde al estudiante',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await this.reglas.reservarVacante(tx, seccion.id, matriculaId);
      await tx.matricula.update({
        where: { id: matriculaId },
        data: {
          seccion_grado_anio_id: seccion.id,
          seccion_confirmada: true,
          fecha_modificacion: new Date(),
        },
      });
    }, OPCIONES_TRANSACCION);
    this.logger.log(`Sección ${seccion.nombre} asignada a la matrícula ${matriculaId}`);
    return { matriculaId, seccion: { id: seccion.id, nombre: seccion.nombre } };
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

        // Sección provisional del grado: el encargado la confirma o la cambia al emitir la orden de pago
        const seccion = await this.reglas.asignarSeccionEquilibrada(tx, anio.id, datos.gradoId);

        await tx.matricula.create({
          data: {
            estudiante_id: estudiante.id,
            anio_escolar_id: anio.id,
            seccion_grado_anio_id: seccion.id,
            estado: estado_matricula.PENDIENTE,
            monto_total: 0,
            porcentaje_descuento: 0,
          },
        });

        return {
          mensaje:
            datos.modoApoderado === 'CREAR'
              ? 'Estudiante registrado e iniciado en matrícula. La sección se asigna al emitir la orden de pago. Las credenciales de acceso fueron enviadas al correo del apoderado.'
              : 'Estudiante registrado e iniciado en matrícula correctamente. La sección se asigna al emitir la orden de pago.',
          estudianteId: estudiante.id,
          credenciales,
        };
      }, OPCIONES_TRANSACCION);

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
