import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { anio_escolar, estado_anio_escolar, estado_matricula, Prisma } from '@prisma/client';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { ProcesoMatriculaService } from '../../matriculas/aplicacion/proceso-matricula.service.js';
import {
  GradoOrdenado,
  OrigenContinuidad,
  ReglasMatriculaService,
} from '../../matriculas/aplicacion/reglas-matricula.service.js';
import { AlmacenDocumentos } from '../../matriculas/dominio/almacen-documentos.js';
import {
  nombreOriginalUtf8,
  validarDocumentosPdf,
} from '../../matriculas/dominio/documentos-pdf.js';
import {
  ESTADOS_EDITABLES_POR_FAMILIA,
  EstadoProcesoMatricula,
  TipoSolicitudMatricula,
} from '../../matriculas/dominio/estado-proceso.js';
import { fechaDeHoy } from '../../matriculas/dominio/obligaciones-matricula.js';
import { evaluarPeriodoMatricula } from '../../matriculas/dominio/periodo-matricula.js';
import type { ArchivoSubido } from '../../matriculas/dominio/matricula.types.js';
import { RepositorioSolicitudes } from '../../matriculas/dominio/repositorio-solicitudes.js';
import {
  DatosFichaSolicitud,
  normalizarPropuesta,
  SolicitudMatricula,
} from '../../matriculas/dominio/solicitud-matricula.js';
import {
  NOMBRE_CERTIFICADO_EDUCACION_FISICA,
  OPCIONES_TRANSACCION,
  PREFIJO_CODIGO_ESTUDIANTE,
} from '../../matriculas/matriculas.constants.js';
import type { EnviarSolicitudDto } from '../api/dto/enviar-solicitud.dto.js';
import type { InscribirEstudianteDto } from '../api/dto/inscribir-estudiante.dto.js';
import {
  FormularioFichaEntity,
  OpcionesAdmisionEntity,
  SolicitudEnviadaEntity,
} from '../dominio/formulario-ficha.entity.js';
import {
  MatriculaFamiliaEntity,
  RepresentadoMatriculaEntity,
} from '../dominio/matricula-familia.entity.js';
import { PortalApoderadoService, VinculoRepresentado } from './portal-apoderado.service.js';

export interface ArchivosSolicitud {
  certificado?: ArchivoSubido[];
  documentos?: ArchivoSubido[];
}

@Injectable()
export class SolicitudesApoderadoService {
  private readonly logger = new Logger(SolicitudesApoderadoService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly portal: PortalApoderadoService,
    private readonly reglas: ReglasMatriculaService,
    private readonly proceso: ProcesoMatriculaService,
    private readonly solicitudes: RepositorioSolicitudes,
    private readonly almacen: AlmacenDocumentos,
  ) {}

  /**
   * Resuelve el año escolar que corresponde al estudiante:
   * 1) Si viene un anioEscolarId explícito (no CERRADO), usa ese.
   * 2) Si existe un año POR_ABRIR (ej. 2027) y el estudiante ya tiene resultado de promoción en ACTIVO
   *    (o ya tiene matrícula en POR_ABRIR, o no estaba matriculado en ACTIVO), usa POR_ABRIR (2027).
   * 3) En caso contrario, usa el año ACTIVO (2026) o el año por defecto de reglas.
   */
  private async resolverAnioParaEstudiante(
    estudianteId: string,
    anioEscolarId?: string,
  ): Promise<anio_escolar> {
    if (anioEscolarId) {
      const explicit = await this.prisma.anio_escolar.findUnique({
        where: { id: anioEscolarId },
      });
      if (explicit && explicit.activo !== estado_anio_escolar.CERRADO) {
        return explicit;
      }
    }

    const anios = await this.prisma.anio_escolar.findMany({
      where: { activo: { not: estado_anio_escolar.CERRADO } },
      orderBy: { anio: 'asc' },
    });
    const anioPorAbrir = anios.find((a) => a.activo === estado_anio_escolar.POR_ABRIR) ?? null;
    const anioActivo =
      [...anios].reverse().find((a) => a.activo === estado_anio_escolar.ACTIVO) ?? null;

    if (anioPorAbrir && anioActivo) {
      const [mAct, mPorAbrir] = await Promise.all([
        this.prisma.matricula.findFirst({
          where: {
            estudiante_id: estudianteId,
            anio_escolar_id: anioActivo.id,
            estado: { not: estado_matricula.ANULADA },
          },
          include: { resultado_promocion: { select: { resultado: true } } },
        }),
        this.prisma.matricula.findFirst({
          where: {
            estudiante_id: estudianteId,
            anio_escolar_id: anioPorAbrir.id,
            estado: { not: estado_matricula.ANULADA },
          },
          select: { id: true },
        }),
      ]);

      if (
        mPorAbrir ||
        !mAct ||
        mAct.estado === estado_matricula.RETIRADO ||
        Boolean(mAct.resultado_promocion)
      ) {
        return anioPorAbrir;
      }
      return anioActivo;
    }

    return anioPorAbrir ?? anioActivo ?? (await this.reglas.obtenerAnioProceso());
  }

  async obtenerMatricula(cuentaUsuarioId: string): Promise<MatriculaFamiliaEntity> {
    const representados = await this.portal.listarRepresentados(cuentaUsuarioId);
    const anios = await this.prisma.anio_escolar.findMany({
      where: { activo: { not: estado_anio_escolar.CERRADO } },
      orderBy: { anio: 'asc' },
    });
    const anioPorAbrir = anios.find((a) => a.activo === estado_anio_escolar.POR_ABRIR) ?? null;
    const anioActivo =
      [...anios].reverse().find((a) => a.activo === estado_anio_escolar.ACTIVO) ?? null;
    const anioDefault = anioPorAbrir ?? anioActivo ?? (await this.reglas.obtenerAnioProceso());

    if (representados.length === 0 || !anioPorAbrir || !anioActivo) {
      const tarifasListas = await this.tieneTarifas(anioDefault);
      const grados = await this.gradosConSecciones(anioDefault);
      const situaciones = await this.armarSituaciones(anioDefault, representados, tarifasListas);
      const plazo = evaluarPeriodoMatricula(anioDefault, fechaDeHoy());
      return {
        anioEscolarId: anioDefault.id,
        anio: anioDefault.anio,
        admisionHabilitada: tarifasListas && grados.length > 0 && plazo.abierto,
        ...this.periodoDe(anioDefault),
        representados: situaciones,
      };
    }

    const ids = representados.map((r) => r.estudianteId);
    const [matriculasActivo, matriculasPorAbrir] = await Promise.all([
      this.prisma.matricula.findMany({
        where: {
          estudiante_id: { in: ids },
          anio_escolar_id: anioActivo.id,
          estado: { not: estado_matricula.ANULADA },
        },
        include: { resultado_promocion: { select: { resultado: true } } },
      }),
      this.prisma.matricula.findMany({
        where: {
          estudiante_id: { in: ids },
          anio_escolar_id: anioPorAbrir.id,
          estado: { not: estado_matricula.ANULADA },
        },
        select: { estudiante_id: true },
      }),
    ]);

    const matActivoPorEst = new Map(matriculasActivo.map((m) => [m.estudiante_id, m]));
    const tieneEnPorAbrir = new Set(matriculasPorAbrir.map((m) => m.estudiante_id));

    const paraActivo: VinculoRepresentado[] = [];
    const paraPorAbrir: VinculoRepresentado[] = [];

    for (const rep of representados) {
      const mAct = matActivoPorEst.get(rep.estudianteId);
      if (
        mAct &&
        mAct.estado !== estado_matricula.RETIRADO &&
        !mAct.resultado_promocion &&
        !tieneEnPorAbrir.has(rep.estudianteId)
      ) {
        paraActivo.push(rep);
      } else {
        paraPorAbrir.push(rep);
      }
    }

    const [tarifasActivo, tarifasPorAbrir, gradosPorAbrir] = await Promise.all([
      this.tieneTarifas(anioActivo),
      this.tieneTarifas(anioPorAbrir),
      this.gradosConSecciones(anioPorAbrir),
    ]);

    const [sitActivo, sitPorAbrir] = await Promise.all([
      this.armarSituaciones(anioActivo, paraActivo, tarifasActivo),
      this.armarSituaciones(anioPorAbrir, paraPorAbrir, tarifasPorAbrir),
    ]);

    const mapaSituaciones = new Map<string, RepresentadoMatriculaEntity>();
    for (const s of sitActivo) {
      mapaSituaciones.set(s.estudianteId, {
        ...s,
        anio: anioActivo.anio,
        anioEscolarId: anioActivo.id,
      } as RepresentadoMatriculaEntity);
    }
    for (const s of sitPorAbrir) {
      mapaSituaciones.set(s.estudianteId, {
        ...s,
        anio: anioPorAbrir.anio,
        anioEscolarId: anioPorAbrir.id,
      } as RepresentadoMatriculaEntity);
    }

    const situacionesOrdenadas = representados
      .map((r) => mapaSituaciones.get(r.estudianteId))
      .filter((s): s is RepresentadoMatriculaEntity => Boolean(s));

    const anioEncabezado = paraPorAbrir.length > 0 ? anioPorAbrir : anioActivo;

    return {
      anioEscolarId: anioEncabezado.id,
      anio: anioEncabezado.anio,
      admisionHabilitada:
        tarifasPorAbrir &&
        gradosPorAbrir.length > 0 &&
        evaluarPeriodoMatricula(anioPorAbrir, fechaDeHoy()).abierto,
      ...this.periodoDe(anioEncabezado),
      representados: situacionesOrdenadas,
    };
  }

  async obtenerOpcionesAdmision(cuentaUsuarioId: string): Promise<OpcionesAdmisionEntity> {
    await this.portal.obtenerApoderadoId(cuentaUsuarioId);
    const anio =
      (await this.prisma.anio_escolar.findFirst({
        where: { activo: estado_anio_escolar.POR_ABRIR },
        orderBy: { anio: 'desc' },
      })) ?? (await this.reglas.obtenerAnioProceso());
    await this.reglas.obtenerTarifas(anio.id, anio.anio);
    this.verificarPeriodoAbierto(anio);
    return { anioEscolarId: anio.id, anio: anio.anio, grados: await this.gradosConSecciones(anio) };
  }

  async obtenerFormulario(
    cuentaUsuarioId: string,
    estudianteId: string,
    anioEscolarId?: string,
  ): Promise<FormularioFichaEntity> {
    const representado = await this.portal.obtenerRepresentado(cuentaUsuarioId, estudianteId);
    const anio = await this.resolverAnioParaEstudiante(estudianteId, anioEscolarId);
    const situacion = await this.situacionDe(anio, representado);
    this.verificarPuedeEnviar(situacion);

    const vigente = await this.proceso.obtenerFichaVigente(estudianteId);
    const anterior = situacion.matriculaId
      ? await this.solicitudes.obtenerUltimaSolicitud(situacion.matriculaId)
      : null;

    const valoresPropuestos = anterior?.propuesta ?? null;
    const valores = valoresPropuestos ?? vigente ?? null;
    const documentosPrevios = anterior?.documentos ?? [];

    return {
      estudianteId,
      matriculaId: situacion.matriculaId ?? undefined,
      etapaContinuidad: (situacion as { etapaContinuidad?: string }).etapaContinuidad ?? null,
      codigoEstudiante: representado.codigoEstudiante,
      nombres: representado.nombres,
      apellidoPaterno: representado.apellidoPaterno,
      apellidoMaterno: representado.apellidoMaterno,
      dni: representado.dni,
      anio: anio.anio,
      tipo: situacion.tipo,
      gradoDestino:
        situacion.gradoDestino ??
        (anterior ? { id: anterior.gradoDestinoId, nombre: anterior.gradoDestinoNombre } : null),
      grados:
        situacion.tipo === TipoSolicitudMatricula.ADMISION
          ? await this.gradosConSecciones(anio)
          : [],
      valores,
      grupoSanguineoVerificado: Boolean(vigente?.grupoSanguineo),
      exoneracionEducacionFisicaVigente: vigente?.exoneracionEducacionFisica ?? false,
      documentosRequeridos: situacion.tipo === TipoSolicitudMatricula.ADMISION,
      observacion: situacion.observacion,
      documentosPrevios,
    } as FormularioFichaEntity;
  }

  async enviarSolicitud(
    usuario: UsuarioAutenticado,
    estudianteId: string,
    datos: EnviarSolicitudDto,
    archivos: ArchivosSolicitud,
  ): Promise<SolicitudEnviadaEntity> {
    const representado = await this.portal.obtenerRepresentado(usuario.id, estudianteId);
    const anioEscolarIdDto = (datos as EnviarSolicitudDto & { anioEscolarId?: string })
      .anioEscolarId;
    const anio = await this.resolverAnioParaEstudiante(estudianteId, anioEscolarIdDto);
    const situacion = await this.situacionDe(anio, representado);
    this.verificarPuedeEnviar(situacion);

    const tarifas = await this.reglas.obtenerTarifas(anio.id, anio.anio);
    const previa = situacion.matriculaId
      ? await this.solicitudes.obtenerUltimaSolicitud(situacion.matriculaId)
      : null;

    let grado: GradoOrdenado | null = situacion.gradoDestino;
    if (situacion.tipo === TipoSolicitudMatricula.ADMISION) {
      grado = await this.validarGradoAdmision(anio, datos.gradoId ?? previa?.gradoDestinoId);
    }
    if (!grado) {
      throw new UnprocessableEntityException(
        'No se pudo determinar el grado al que pasa el estudiante',
      );
    }

    const anterior = await this.proceso.obtenerFichaVigente(estudianteId);
    const propuesta = normalizarPropuesta(datos.ficha, anterior);
    const certificadoPrevio = previa?.certificadoEducacionFisica ?? null;
    const documentosPrevios = previa?.documentos ?? [];
    this.validarArchivos(propuesta, anterior, archivos, {
      exigeDocumentos: situacion.tipo === TipoSolicitudMatricula.ADMISION,
      certificadoPrevio,
      hayDocumentosPrevios: documentosPrevios.length > 0,
    });

    const matriculaId = situacion.matriculaId ?? randomUUID();
    const guardados = await this.guardarArchivos(matriculaId, archivos);
    const fechaEnvio = new Date();
    const porcentaje = situacion.porcentajeDescuento;
    // El descuento es solo de las pensiones: el derecho de matrícula es igual para todos
    const montoMatricula = tarifas.montoMatricula;

    const documentosFinales =
      guardados.documentos.length > 0 ? guardados.documentos : documentosPrevios;

    const solicitud: SolicitudMatricula = {
      matriculaId,
      tipo: situacion.tipo,
      gradoDestinoId: grado.id,
      gradoDestinoNombre: grado.nombre,
      matriculaOrigenId: situacion.matriculaOrigenId,
      anterior,
      propuesta,
      certificadoEducacionFisica: guardados.certificado ?? certificadoPrevio,
      documentos: documentosFinales,
      enviadoPor: this.nombreUsuario(usuario),
      cuentaUsuarioId: usuario.id,
      fechaEnvio,
    };

    await this.prisma.$transaction(async (tx) => {
      if (situacion.matriculaId) {
        const actualizada = await tx.matricula.updateMany({
          where: {
            id: matriculaId,
            estado: estado_matricula.PENDIENTE,
            fecha_conformidad: null,
            obligacion_pago: { none: {} },
          },
          data: { fecha_conformidad: fechaEnvio, fecha_modificacion: fechaEnvio },
        });
        if (actualizada.count === 0) {
          throw new ConflictException('La ficha ya fue enviada; espere la revisión del colegio');
        }
      } else {
        await this.crearMatricula(tx, {
          id: matriculaId,
          estudianteId,
          anioEscolarId: anio.id,
          porcentajeDescuento: porcentaje,
          montoTotal: montoMatricula,
          fechaEnvio,
        });
      }
      await this.solicitudes.registrarEnvio(solicitud, tx);
    }, OPCIONES_TRANSACCION);

    this.logger.log(`Ficha de matrícula enviada a revisión: ${matriculaId}`);
    return { matriculaId, estudianteId, fechaEnvio };
  }

  async inscribirEstudiante(
    usuario: UsuarioAutenticado,
    datos: InscribirEstudianteDto,
    archivos: ArchivosSolicitud,
  ): Promise<SolicitudEnviadaEntity> {
    const apoderadoId = await this.portal.obtenerApoderadoId(usuario.id);
    const anio =
      (await this.prisma.anio_escolar.findFirst({
        where: { activo: estado_anio_escolar.POR_ABRIR },
        orderBy: { anio: 'desc' },
      })) ?? (await this.reglas.obtenerAnioProceso());
    const tarifas = await this.reglas.obtenerTarifas(anio.id, anio.anio);
    this.verificarPeriodoAbierto(anio);
    const grado = await this.validarGradoAdmision(anio, datos.gradoId);

    const dni = datos.estudiante.dni.trim();
    const persona = await this.prisma.persona.findFirst({
      where: { dni, fecha_eliminacion: null },
      select: { estudiante: { where: { fecha_eliminacion: null }, select: { id: true } } },
    });
    if (persona) {
      throw new ConflictException(
        persona.estudiante.length > 0
          ? `El estudiante con DNI ${dni} ya está registrado en el colegio. Si es su hijo, ` +
              'pida a la administración que lo vincule a su cuenta'
          : `El DNI ${dni} ya está registrado para otra persona; verifique el número`,
      );
    }
    const codigoEstudiante = `${PREFIJO_CODIGO_ESTUDIANTE}-${anio.anio}-${dni}`;

    const propuesta = normalizarPropuesta(datos.ficha, null);
    this.validarArchivos(propuesta, null, archivos, {
      exigeDocumentos: true,
      certificadoPrevio: null,
      hayDocumentosPrevios: false,
    });

    const matriculaId = randomUUID();
    const guardados = await this.guardarArchivos(matriculaId, archivos);
    const fechaEnvio = new Date();

    const estudianteId = await this.prisma.$transaction(async (tx) => {
      const nuevaPersona = await tx.persona.create({
        data: {
          nombres: datos.estudiante.nombres.trim(),
          apellido_paterno: datos.estudiante.apellidoPaterno.trim(),
          apellido_materno: datos.estudiante.apellidoMaterno?.trim() || null,
          dni,
          fecha_nacimiento: datos.estudiante.fechaNacimiento,
          genero: datos.estudiante.genero ?? null,
        },
      });
      const estudiante = await tx.estudiante.create({
        data: { persona_id: nuevaPersona.id, codigo_estudiante: codigoEstudiante },
      });
      await tx.estudiante_apoderado.create({
        data: {
          estudiante_id: estudiante.id,
          apoderado_id: apoderadoId,
          parentesco: datos.parentesco,
          es_principal: true,
        },
      });
      await this.crearMatricula(tx, {
        id: matriculaId,
        estudianteId: estudiante.id,
        anioEscolarId: anio.id,
        porcentajeDescuento: 0,
        montoTotal: tarifas.montoMatricula,
        fechaEnvio,
      });
      await this.solicitudes.registrarEnvio(
        {
          matriculaId,
          tipo: TipoSolicitudMatricula.ADMISION,
          gradoDestinoId: grado.id,
          gradoDestinoNombre: grado.nombre,
          matriculaOrigenId: null,
          anterior: null,
          propuesta,
          certificadoEducacionFisica: guardados.certificado,
          documentos: guardados.documentos,
          enviadoPor: this.nombreUsuario(usuario),
          cuentaUsuarioId: usuario.id,
          fechaEnvio,
        },
        tx,
      );
      return estudiante.id;
    }, OPCIONES_TRANSACCION);

    this.logger.log(`Estudiante nuevo inscrito por la familia; matrícula ${matriculaId}`);
    return { matriculaId, estudianteId, fechaEnvio };
  }

  private async armarSituaciones(
    anio: anio_escolar,
    representados: VinculoRepresentado[],
    tarifasListas: boolean,
    origenesMapExterno?: Map<string, OrigenContinuidad>,
  ): Promise<RepresentadoMatriculaEntity[]> {
    if (representados.length === 0) {
      return [];
    }
    const ids = representados.map((r) => r.estudianteId);
    const filas = await this.proceso.listar(anio, ids);
    const origenes =
      origenesMapExterno ??
      new Map(
        (await this.reglas.buscarOrigenesContinuidad(anio, ids)).map((o) => [o.estudianteId, o]),
      );

    const matriculaIds = filas.map((f) => f.matriculaId).filter((id): id is string => Boolean(id));
    const solicitudesMap =
      matriculaIds.length > 0
        ? await this.solicitudes.obtenerUltimasSolicitudes(matriculaIds)
        : new Map<string, SolicitudMatricula>();

    const plazo = evaluarPeriodoMatricula(anio, fechaDeHoy());
    const situaciones: RepresentadoMatriculaEntity[] = [];
    for (const representado of representados) {
      const fila = filas.find((f) => f.estudianteId === representado.estudianteId);
      const origen = origenes.get(representado.estudianteId) ?? null;

      if (!fila && origen && !origen.gradoDestino) {
        situaciones.push({
          ...this.filaVacia(representado, TipoSolicitudMatricula.CONTINUIDAD),
          gradoActual: origen.gradoOrigen,
          seccionActual: origen.seccionOrigenNombre,
          puedeIniciar: false,
          motivoNoDisponible: 'Culminó la secundaria; no tiene un grado siguiente en el colegio',
        });
        continue;
      }
      const base = fila ?? this.filaVacia(representado, TipoSolicitudMatricula.ADMISION);

      const solicitud = base.matriculaId ? (solicitudesMap.get(base.matriculaId) ?? null) : null;
      const ultimoEnvio = solicitud;
      const ultimaDecision =
        (solicitud as { decision?: { tipo?: string; fecha?: Date | string; observacion?: string } })
          ?.decision ?? null;

      let estadoProceso = base.estado;
      let observacion: string | null = null;

      if (ultimaDecision?.tipo === 'OBSERVADA') {
        const fechaDecision = ultimaDecision.fecha ? new Date(ultimaDecision.fecha).getTime() : 0;
        const fechaEnvio = ultimoEnvio?.fechaEnvio ? new Date(ultimoEnvio.fechaEnvio).getTime() : 0;

        if (fechaEnvio > fechaDecision) {
          estadoProceso = EstadoProcesoMatricula.PENDIENTE_VALIDACION;
          observacion = null;
        } else {
          estadoProceso = EstadoProcesoMatricula.OBSERVADA;
          observacion = ultimaDecision.observacion ?? null;
        }
      }

      const impedimentos =
        estadoProceso === EstadoProcesoMatricula.SIN_INICIAR && origen
          ? await this.reglas.buscarImpedimentos(representado.estudianteId, {
              id: origen.matriculaOrigenId,
              estado: origen.estadoOrigen,
            })
          : [];

      const editable = ESTADOS_EDITABLES_POR_FAMILIA.includes(estadoProceso);

      let motivo: string | null = null;
      if (editable && !tarifasListas) {
        motivo = `El colegio aún no publica las tarifas de matrícula ${anio.anio}`;
      } else if (
        editable &&
        estadoProceso === EstadoProcesoMatricula.SIN_INICIAR &&
        !plazo.abierto
      ) {
        // Una ficha observada se puede corregir fuera del periodo; lo que no se puede es iniciarla
        motivo = plazo.motivo;
      } else if (editable && impedimentos.length > 0) {
        motivo = 'Tiene pagos pendientes que impiden la matrícula; regularícelos para continuar';
      }

      situaciones.push({
        ...base,
        estado: estadoProceso,
        fechaEnvio: ultimoEnvio?.fechaEnvio ?? base.fechaEnvio,
        parentesco: representado.parentesco,
        puedeIniciar: editable && motivo === null,
        motivoNoDisponible: motivo,
        impedimentos,
        observacion,
      });
    }
    return situaciones;
  }

  private async situacionDe(
    anio: anio_escolar,
    representado: VinculoRepresentado,
  ): Promise<RepresentadoMatriculaEntity & { matriculaOrigenId: string | null }> {
    const origenesLista = await this.reglas.buscarOrigenesContinuidad(anio, [
      representado.estudianteId,
    ]);
    const origen = origenesLista[0] ?? null;
    const origenesMap = new Map(origenesLista.map((o) => [o.estudianteId, o]));

    const [situacion] = await this.armarSituaciones(
      anio,
      [representado],
      await this.tieneTarifas(anio),
      origenesMap,
    );
    return {
      ...situacion,
      matriculaOrigenId:
        situacion.tipo === TipoSolicitudMatricula.CONTINUIDAD
          ? (origen?.matriculaOrigenId ?? null)
          : null,
    };
  }

  /** Periodo de matrícula del año para mostrarlo a la familia. */
  private periodoDe(anio: anio_escolar): {
    periodoMatricula: { inicio: string; fin: string } | null;
    motivoPeriodo: string | null;
  } {
    const inicio = anio.fecha_inicio_matricula;
    const fin = anio.fecha_fin_matricula;
    return {
      periodoMatricula:
        inicio && fin
          ? { inicio: inicio.toISOString().slice(0, 10), fin: fin.toISOString().slice(0, 10) }
          : null,
      motivoPeriodo: evaluarPeriodoMatricula(anio, fechaDeHoy()).motivo,
    };
  }

  /** La inscripción de un estudiante nuevo solo se recibe dentro del periodo de matrícula. */
  private verificarPeriodoAbierto(anio: anio_escolar): void {
    const plazo = evaluarPeriodoMatricula(anio, fechaDeHoy());
    if (!plazo.abierto) {
      throw new UnprocessableEntityException(plazo.motivo);
    }
  }

  private verificarPuedeEnviar(situacion: RepresentadoMatriculaEntity): void {
    if (situacion.puedeIniciar) {
      return;
    }
    if (situacion.impedimentos.length > 0) {
      throw new UnprocessableEntityException([
        'El estudiante tiene impedimentos administrativos para la matrícula',
        ...situacion.impedimentos,
      ]);
    }
    if (situacion.estado === EstadoProcesoMatricula.PENDIENTE_VALIDACION) {
      throw new ConflictException('La ficha ya fue enviada; espere la revisión del colegio');
    }
    if (
      situacion.estado === EstadoProcesoMatricula.PENDIENTE_PAGO ||
      situacion.estado === EstadoProcesoMatricula.MATRICULADO
    ) {
      throw new ConflictException('La ficha de matrícula ya fue aprobada');
    }
    throw new UnprocessableEntityException(
      situacion.motivoNoDisponible ?? 'La matrícula de este estudiante no está disponible',
    );
  }

  private validarArchivos(
    propuesta: DatosFichaSolicitud,
    anterior: DatosFichaSolicitud | null,
    archivos: ArchivosSolicitud,
    opciones: {
      exigeDocumentos: boolean;
      certificadoPrevio: string | null;
      hayDocumentosPrevios: boolean;
    },
  ): void {
    const certificado = archivos.certificado ?? [];
    const documentos = archivos.documentos ?? [];
    const problema = validarDocumentosPdf([...certificado, ...documentos]);
    if (problema) {
      throw new BadRequestException(problema);
    }

    const pideExoneracionNueva =
      propuesta.exoneracionEducacionFisica && !anterior?.exoneracionEducacionFisica;
    if (pideExoneracionNueva && certificado.length === 0 && !opciones.certificadoPrevio) {
      throw new BadRequestException(
        'Adjunte el certificado médico (PDF) que sustenta la exoneración de Educación Física',
      );
    }
    if (opciones.exigeDocumentos && documentos.length === 0 && !opciones.hayDocumentosPrevios) {
      throw new BadRequestException(
        'Adjunte los documentos del estudiante en PDF (DNI, partida de nacimiento, certificado de estudios)',
      );
    }
  }

  private async guardarArchivos(
    matriculaId: string,
    archivos: ArchivosSolicitud,
  ): Promise<{ certificado: string | null; documentos: string[] }> {
    let certificado: string | null = null;
    const certificadoSubido = archivos.certificado?.[0];
    if (certificadoSubido) {
      certificado = (
        await this.almacen.guardar(
          matriculaId,
          NOMBRE_CERTIFICADO_EDUCACION_FISICA,
          certificadoSubido.buffer,
        )
      ).nombre;
    }
    const documentos: string[] = [];
    for (const archivo of archivos.documentos ?? []) {
      documentos.push(
        (await this.almacen.guardar(matriculaId, nombreOriginalUtf8(archivo), archivo.buffer))
          .nombre,
      );
    }
    return { certificado, documentos };
  }

  private async crearMatricula(
    tx: Prisma.TransactionClient,
    datos: {
      id: string;
      estudianteId: string;
      anioEscolarId: string;
      porcentajeDescuento: number;
      montoTotal: number;
      fechaEnvio: Date;
    },
  ): Promise<void> {
    try {
      await tx.matricula.create({
        data: {
          id: datos.id,
          estudiante_id: datos.estudianteId,
          anio_escolar_id: datos.anioEscolarId,
          seccion_grado_anio_id: null,
          porcentaje_descuento: datos.porcentajeDescuento,
          monto_total: datos.montoTotal,
          estado: estado_matricula.PENDIENTE,
          fecha_conformidad: datos.fechaEnvio,
        },
      });
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('El estudiante ya tiene una matrícula en este año escolar');
      }
      throw error;
    }
  }

  private async validarGradoAdmision(
    anio: anio_escolar,
    gradoId: string | undefined,
  ): Promise<GradoOrdenado> {
    if (!gradoId) {
      throw new BadRequestException('Seleccione el grado al que postula el estudiante');
    }
    const grado = (await this.gradosConSecciones(anio)).find((g) => g.id === gradoId);
    if (!grado) {
      throw new NotFoundException('El grado elegido no tiene secciones abiertas este año');
    }
    return grado;
  }

  private async gradosConSecciones(anio: anio_escolar): Promise<GradoOrdenado[]> {
    const secciones = await this.prisma.seccion_grado_anio.findMany({
      where: { anio_escolar_id: anio.id },
      select: { grado: { select: { id: true, nombre: true, edad_inferior: true } } },
      orderBy: { grado: { edad_inferior: 'asc' } },
    });
    const grados = new Map<string, GradoOrdenado>();
    for (const seccion of secciones) {
      if (!grados.has(seccion.grado.id)) {
        grados.set(seccion.grado.id, { id: seccion.grado.id, nombre: seccion.grado.nombre });
      }
    }
    return [...grados.values()];
  }

  private async tieneTarifas(anio: anio_escolar): Promise<boolean> {
    try {
      await this.reglas.obtenerTarifas(anio.id, anio.anio);
      return true;
    } catch {
      return false;
    }
  }

  private filaVacia(
    representado: VinculoRepresentado,
    tipo: TipoSolicitudMatricula,
  ): RepresentadoMatriculaEntity {
    return {
      estudianteId: representado.estudianteId,
      codigoEstudiante: representado.codigoEstudiante,
      nombres: representado.nombres,
      apellidoPaterno: representado.apellidoPaterno,
      apellidoMaterno: representado.apellidoMaterno,
      dni: representado.dni,
      tipo,
      estado: EstadoProcesoMatricula.SIN_INICIAR,
      matriculaId: null,
      fechaEnvio: null,
      gradoDestino: null,
      seccion: null,
      gradoActual: null,
      seccionActual: null,
      porcentajeDescuento: 0,
      motivoDescuento: null,
      seccionConfirmada: false,
      ordenPago: null,
      resultadoPromocion: null,
      bloqueoAcademico: null,
      fechaRetiro: null,
      motivoRetiro: null,
      parentesco: representado.parentesco,
      puedeIniciar: false,
      motivoNoDisponible: null,
      impedimentos: [],
      observacion: null,
    };
  }

  private nombreUsuario(usuario: UsuarioAutenticado): string {
    return [usuario.nombres, usuario.apellidoPaterno, usuario.apellidoMaterno]
      .filter(Boolean)
      .join(' ');
  }
}
