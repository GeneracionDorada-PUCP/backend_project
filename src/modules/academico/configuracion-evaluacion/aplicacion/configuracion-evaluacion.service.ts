import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  estado_anio_escolar,
  estado_evidencia,
  estado_periodo,
  Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import {
  ConfiguracionEvaluacionEntity,
  EquivalenciaNivelLogroEntity,
} from '../dominio/configuracion-evaluacion.entity.js';
import {
  DatosGuardarConfiguracionEvaluacion,
  NivelLogroCatalogo,
  NOTA_MAXIMA_ESCALA,
  NOTA_MINIMA_ESCALA,
  RangoEquivalencia,
  tipo_registro,
} from '../dominio/configuracion-evaluacion.types.js';
import {
  calcularNotaMinimaAprobatoria,
  validarTablaEquivalencias,
} from '../dominio/validar-equivalencias.js';

/** Configuración con su tabla de equivalencias y el nivel de logro de cada rango. */
const INCLUDE_CONFIGURACION = {
  equivalencia_nivel_logro: {
    include: { nivel_logro: true },
    orderBy: { nivel_logro: { orden: 'asc' } },
  },
} satisfies Prisma.configuracion_evaluacionInclude;

type ConfiguracionConEquivalencias = Prisma.configuracion_evaluacionGetPayload<{
  include: typeof INCLUDE_CONFIGURACION;
}>;

interface AnioEscolarResumen {
  id: string;
  anio: number;
  activo: estado_anio_escolar;
}

/**
 * @description Casos de uso de AC-H23: parametrización del régimen de calificación. Cada año
 * escolar tiene un único régimen (cuantitativo o cualitativo) que vale para todos los grados.
 */
@Injectable()
export class ConfiguracionEvaluacionService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Obtiene el régimen de calificación de un año escolar. Si todavía no se configuró, devuelve
   * una configuración vacía (`configurada: false`) para que la pantalla parta de cero.
   */
  async obtenerPorAnioEscolar(
    anioEscolarId: string,
  ): Promise<ConfiguracionEvaluacionEntity> {
    const anio = await this.buscarAnioEscolar(anioEscolarId);
    const registro = await this.buscarConfiguracion(anioEscolarId);
    const motivosBloqueo = await this.detectarBloqueo(anio);

    return this.armarEntidad(anio, registro, motivosBloqueo);
  }

  /**
   * Guarda el régimen de calificación de un año escolar. Si es cuantitativo, la tabla de
   * equivalencias debe cubrir de 0 a 20 sin solapamientos ni vacíos. Si ya hay notas o actas
   * cerradas, no se permite cambiar el régimen ni la tabla.
   */
  async guardar(
    anioEscolarId: string,
    datos: DatosGuardarConfiguracionEvaluacion,
  ): Promise<ConfiguracionEvaluacionEntity> {
    const anio = await this.buscarAnioEscolar(anioEscolarId);
    const esCuantitativo = datos.tipoRegistro === tipo_registro.CUANTITATIVO;
    const rangos = esCuantitativo ? (datos.equivalencias ?? []) : [];

    if (esCuantitativo) {
      const niveles = await this.cargarCatalogoNiveles();
      if (niveles.length === 0) {
        throw new ConflictException(
          'El catálogo de niveles de logro no está cargado en el sistema',
        );
      }
      const errores = validarTablaEquivalencias(rangos, niveles);
      if (errores.length > 0) {
        throw new BadRequestException(errores);
      }
    }

    const existente = await this.buscarConfiguracion(anioEscolarId);
    const hayCambios =
      existente !== null && this.hayCambios(existente, datos.tipoRegistro, rangos);

    if (hayCambios) {
      const motivos = await this.detectarBloqueo(anio);
      if (motivos.length > 0) {
        throw new ConflictException(
          `No se puede modificar el régimen de calificación del año ${anio.anio}. ${motivos.join(' ')}`,
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const configuracion = await tx.configuracion_evaluacion.upsert({
        where: { anio_escolar_id: anioEscolarId },
        create: {
          anio_escolar_id: anioEscolarId,
          tipo_registro: datos.tipoRegistro,
          id_step: datos.idStep ?? null,
          valor_minimo: esCuantitativo ? NOTA_MINIMA_ESCALA : null,
          valor_maximo: esCuantitativo ? NOTA_MAXIMA_ESCALA : null,
        },
        update: {
          tipo_registro: datos.tipoRegistro,
          valor_minimo: esCuantitativo ? NOTA_MINIMA_ESCALA : null,
          valor_maximo: esCuantitativo ? NOTA_MAXIMA_ESCALA : null,
          ...(datos.idStep !== undefined ? { id_step: datos.idStep } : {}),
        },
      });

      if (existente === null || hayCambios) {
        await tx.equivalencia_nivel_logro.deleteMany({
          where: { configuracion_evaluacion_id: configuracion.id },
        });
        if (esCuantitativo) {
          await tx.equivalencia_nivel_logro.createMany({
            data: rangos.map((rango) => ({
              configuracion_evaluacion_id: configuracion.id,
              nivel_logro_id: rango.nivelLogroId,
              valor_minimo: rango.valorMinimo,
              valor_maximo: rango.valorMaximo,
            })),
          });
        }
      }

      if (datos.idStep === 4) {
        await this.vincularComponentesConGrados(tx, anioEscolarId);
      }
    });

    return this.obtenerPorAnioEscolar(anioEscolarId);
  }

  private async buscarAnioEscolar(id: string): Promise<AnioEscolarResumen> {
    const anio = await this.prisma.anio_escolar.findUnique({
      where: { id },
      select: { id: true, anio: true, activo: true },
    });
    if (!anio) {
      throw new NotFoundException(`Año escolar con id '${id}' no encontrado`);
    }
    return anio;
  }

  private buscarConfiguracion(
    anioEscolarId: string,
  ): Promise<ConfiguracionConEquivalencias | null> {
    return this.prisma.configuracion_evaluacion.findUnique({
      where: { anio_escolar_id: anioEscolarId },
      include: INCLUDE_CONFIGURACION,
    });
  }

  private async cargarCatalogoNiveles(): Promise<NivelLogroCatalogo[]> {
    const niveles = await this.prisma.nivel_logro.findMany({
      orderBy: { orden: 'asc' },
    });
    return niveles.map((nivel) => ({
      id: nivel.id,
      nombre: nivel.nombre,
      valorOrdinal: nivel.valor_ordinal,
      condicion: nivel.condicion,
    }));
  }

  /**
   * Indica si lo que se quiere guardar es distinto de lo que ya está guardado. Guardar lo mismo
   * (por ejemplo, al avanzar de paso en el asistente) no cuenta como modificar el régimen.
   */
  private hayCambios(
    existente: ConfiguracionConEquivalencias,
    tipoRegistro: tipo_registro,
    rangos: RangoEquivalencia[],
  ): boolean {
    if (existente.tipo_registro !== tipoRegistro) {
      return true;
    }
    if (tipoRegistro === tipo_registro.CUALITATIVO) {
      return false;
    }

    const clave = (nivelId: string, minimo: number, maximo: number): string =>
      `${nivelId}|${Math.round(minimo * 100)}|${Math.round(maximo * 100)}`;
    const guardados = new Set(
      existente.equivalencia_nivel_logro.map((fila) =>
        clave(fila.nivel_logro_id, Number(fila.valor_minimo), Number(fila.valor_maximo)),
      ),
    );

    return (
      guardados.size !== rangos.length ||
      rangos.some(
        (rango) =>
          !guardados.has(clave(rango.nivelLogroId, rango.valorMinimo, rango.valorMaximo)),
      )
    );
  }

  /**
   * Revisa si el año escolar ya tiene calificaciones registradas o actas cerradas. Devuelve los
   * motivos en español; una lista vacía significa que el régimen se puede modificar.
   */
  private async detectarBloqueo(anio: AnioEscolarResumen): Promise<string[]> {
    const motivos: string[] = [];

    if (anio.activo === estado_anio_escolar.CERRADO) {
      motivos.push('El año escolar ya está cerrado.');
    }

    const delAnio = { matricula: { anio_escolar_id: anio.id } };
    const [evidencias, notasPeriodo, notasAnuales, promociones, periodosCerrados] =
      await Promise.all([
        this.prisma.evidencia.count({
          where: {
            ...delAnio,
            OR: [
              { nivel_logro_id: { not: null } },
              { nota_original: { not: null } },
              { estado: estado_evidencia.CALIFICADA },
            ],
          },
        }),
        this.prisma.nota_competencia_periodo.count({ where: delAnio }),
        this.prisma.nota_competencia_anual.count({ where: delAnio }),
        this.prisma.resultado_promocion.count({ where: delAnio }),
        this.prisma.periodo_academico.count({
          where: { anio_escolar_id: anio.id, estado: estado_periodo.CERRADO },
        }),
      ]);

    if (evidencias > 0) {
      motivos.push('Ya existen evidencias calificadas.');
    }
    if (notasPeriodo > 0 || notasAnuales > 0) {
      motivos.push('Ya existen notas de competencias registradas.');
    }
    // Un año POR_ABRIR aún no tiene actas: sus periodos futuros se guardan como CERRADO porque
    // solo uno puede estar ABIERTO, y eso no significa que se hayan cerrado actas.
    const actasCerradas =
      (anio.activo !== estado_anio_escolar.POR_ABRIR && periodosCerrados > 0) || promociones > 0;
    if (actasCerradas) {
      motivos.push('Ya se cerraron actas de este año escolar.');
    }

    return motivos;
  }

  private armarEntidad(
    anio: AnioEscolarResumen,
    registro: ConfiguracionConEquivalencias | null,
    motivosBloqueo: string[],
  ): ConfiguracionEvaluacionEntity {
    const filas = registro?.equivalencia_nivel_logro ?? [];

    const equivalencias = filas.map(
      (fila) =>
        new EquivalenciaNivelLogroEntity({
          nivelLogroId: fila.nivel_logro_id,
          nivel: fila.nivel_logro.nombre,
          valorMinimo: Number(fila.valor_minimo),
          valorMaximo: Number(fila.valor_maximo),
          condicion: fila.nivel_logro.condicion,
        }),
    );

    const notaMinimaAprobatoria =
      equivalencias.length > 0
        ? calcularNotaMinimaAprobatoria(
            equivalencias.map((e) => ({
              nivelLogroId: e.nivelLogroId,
              valorMinimo: e.valorMinimo,
              valorMaximo: e.valorMaximo,
            })),
            filas.map((fila) => ({
              id: fila.nivel_logro.id,
              nombre: fila.nivel_logro.nombre,
              valorOrdinal: fila.nivel_logro.valor_ordinal,
              condicion: fila.nivel_logro.condicion,
            })),
          )
        : null;

    return new ConfiguracionEvaluacionEntity({
      id: registro?.id ?? null,
      anioEscolarId: anio.id,
      anio: anio.anio,
      configurada: registro !== null,
      tipoRegistro: registro?.tipo_registro ?? null,
      idStep: registro?.id_step ?? null,
      valorMinimo:
        registro?.valor_minimo !== null && registro?.valor_minimo !== undefined
          ? Number(registro.valor_minimo)
          : null,
      valorMaximo:
        registro?.valor_maximo !== null && registro?.valor_maximo !== undefined
          ? Number(registro.valor_maximo)
          : null,
      notaMinimaAprobatoria,
      equivalencias,
      bloqueado: motivosBloqueo.length > 0,
      motivosBloqueo,
    });
  }

  /**
   * Vincula automáticamente todos los componentes curriculares con todos los grados del periodo (año escolar).
   * Al finalizar la configuración académica (Paso 4), todos los cursos registrados se asocian
   * a los grados vigentes de la institución garantizando la disponibilidad para las secciones del año lectivo.
   */
  private async vincularComponentesConGrados(
    tx: Prisma.TransactionClient,
    anioEscolarId: string,
  ): Promise<void> {
    const anioEscolar = await tx.anio_escolar.findUniqueOrThrow({
      where: { id: anioEscolarId }, select: { anio: true },
    });
    const componentes = await tx.componente_curricular.findMany({
      where: {
        anio_inicio: { lte: anioEscolar.anio },
        anio_fin: null,
        fecha_eliminacion: null,
      },
      select: { id: true },
    });

    if (componentes.length === 0) {
      return;
    }

    // Verificar si el año escolar tiene secciones específicas registradas
    const secciones = await tx.seccion_grado_anio.findMany({
      where: { anio_escolar_id: anioEscolarId },
      select: { grado_id: true },
      distinct: ['grado_id'],
    });

    // Obtener todos los grados vigentes no eliminados
    const gradosVigentes = await tx.grado.findMany({
      where: { vigente: true, fecha_eliminacion: null },
      select: { id: true },
    });

    // Vinculamos a los grados vigentes (garantizando los grados de dicho periodo/año)
    const gradoIds = gradosVigentes.map((g) => g.id);

    if (gradoIds.length === 0) {
      return;
    }

    const registros = componentes.flatMap((comp) =>
      gradoIds.map((gradoId) => ({
        componente_curricular_id: comp.id,
        grado_id: gradoId,
      })),
    );

    await tx.componente_grado.createMany({
      data: registros,
      skipDuplicates: true,
    });
  }
}
