import { randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { estado_matricula, parentesco, Prisma } from '@prisma/client';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { PrismaService } from '../../../../prisma/prisma.service.js';
import { TipoSolicitudMatricula } from '../dominio/estado-proceso.js';
import { calcularLiquidacion } from '../dominio/liquidacion.js';
import { RepositorioSolicitudes } from '../dominio/repositorio-solicitudes.js';
import { ContinuidadIniciadaEntity } from '../dominio/retiro-matricula.entity.js';
import type { DatosFichaSolicitud } from '../dominio/solicitud-matricula.js';
import { OPCIONES_TRANSACCION } from '../matriculas.constants.js';
import { ProcesoMatriculaService } from './proceso-matricula.service.js';
import { ReglasMatriculaService } from './reglas-matricula.service.js';

/** Ficha vacía para estudiantes que aún no tienen datos complementarios registrados. */
const FICHA_VACIA: DatosFichaSolicitud = {
  domicilioFamiliar: '',
  telefonoContacto: '',
  contactoEmergencia: { nombreCompleto: '', parentesco: parentesco.OTRO, dni: '', telefono: '' },
  tallaCm: null,
  pesoKg: null,
  grupoSanguineo: null,
  alergias: null,
  condicionesMedicas: null,
  seguroMedico: null,
  exoneracionReligion: false,
  exoneracionEducacionFisica: false,
};

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Matrícula por continuidad iniciada por el administrador (AD-H01): busca al
 * estudiante matriculado en el año anterior, valida que no tenga impedimentos administrativos
 * ni académicos (AC-H27) y deja su ficha lista para revisión con los datos vigentes. Al aprobar
 * la ficha, el estudiante queda "Promovido" y se emite la orden de pago.
 */
@Injectable()
export class ContinuidadMatriculasService {
  private readonly logger = new Logger(ContinuidadMatriculasService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly reglas: ReglasMatriculaService,
    private readonly proceso: ProcesoMatriculaService,
    private readonly solicitudes: RepositorioSolicitudes,
  ) {}

  /**
   * Inicia la matrícula por continuidad de un estudiante en el año indicado
   *
   * @param estudianteId estudiante matriculado en el año anterior
   * @param anioEscolarId año escolar al que continúa
   * @param usuario administrador que inicia el trámite
   * @returns matrícula creada, lista para la revisión y aprobación
   */
  async iniciar(
    estudianteId: string,
    anioEscolarId: string,
    usuario: UsuarioAutenticado,
  ): Promise<ContinuidadIniciadaEntity> {
    const anio = await this.reglas.obtenerAnioMatriculable(anioEscolarId);
    const [origen] = await this.reglas.buscarOrigenesContinuidad(anio, [estudianteId]);
    if (!origen) {
      throw new UnprocessableEntityException(
        'El estudiante no tiene una matrícula vigente en el año anterior; no puede continuar',
      );
    }
    const gradoDestino = origen.gradoDestino;
    if (!gradoDestino) {
      throw new UnprocessableEntityException(
        'El estudiante culminó la secundaria; no le corresponde matrícula por continuidad',
      );
    }

    const existente = await this.prisma.matricula.findUnique({
      where: {
        estudiante_id_anio_escolar_id: {
          estudiante_id: estudianteId,
          anio_escolar_id: anio.id,
        },
      },
      select: { id: true },
    });
    if (existente) {
      throw new ConflictException(`El estudiante ya tiene una matrícula en ${anio.anio}`);
    }

    const impedimentos = await this.reglas.buscarImpedimentos(estudianteId, {
      id: origen.matriculaOrigenId,
      estado: origen.estadoOrigen,
    });
    if (impedimentos.length > 0) {
      throw new UnprocessableEntityException([
        'El estudiante tiene impedimentos y no puede continuar',
        ...impedimentos,
      ]);
    }

    const tarifas = await this.reglas.obtenerTarifas(anio.id, anio.anio);
    const anterior = await this.proceso.obtenerFichaVigente(estudianteId);
    const matriculaId = randomUUID();
    const fechaEnvio = new Date();
    const montoMatricula = calcularLiquidacion(
      tarifas.montoMatricula,
      origen.porcentajeDescuento,
    ).montoNeto;

    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.matricula.create({
          data: {
            id: matriculaId,
            estudiante_id: estudianteId,
            anio_escolar_id: anio.id,
            seccion_grado_anio_id: null,
            porcentaje_descuento: origen.porcentajeDescuento,
            monto_total: montoMatricula,
            estado: estado_matricula.PENDIENTE,
            fecha_conformidad: fechaEnvio,
          },
        });
        await this.solicitudes.registrarEnvio(
          {
            matriculaId,
            tipo: TipoSolicitudMatricula.CONTINUIDAD,
            gradoDestinoId: gradoDestino.id,
            gradoDestinoNombre: gradoDestino.nombre,
            matriculaOrigenId: origen.matriculaOrigenId,
            anterior,
            propuesta: anterior ?? FICHA_VACIA,
            certificadoEducacionFisica: null,
            documentos: [],
            enviadoPor: `${this.nombreUsuario(usuario)} (Administración)`,
            cuentaUsuarioId: usuario.id,
            fechaEnvio,
          },
          tx,
        );
      }, OPCIONES_TRANSACCION);
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`El estudiante ya tiene una matrícula en ${anio.anio}`);
      }
      throw error;
    }

    this.logger.log(`Continuidad iniciada por administración: matrícula ${matriculaId}`);
    return {
      matriculaId,
      estudianteId,
      gradoDestino: gradoDestino.nombre,
      repite: origen.repite,
    };
  }

  private nombreUsuario(usuario: UsuarioAutenticado): string {
    return [usuario.nombres, usuario.apellidoPaterno, usuario.apellidoMaterno]
      .filter(Boolean)
      .join(' ');
  }
}
