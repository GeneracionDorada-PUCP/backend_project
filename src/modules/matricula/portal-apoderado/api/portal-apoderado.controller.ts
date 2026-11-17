import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import type { ArchivoSubido } from '../../matriculas/dominio/matricula.types.js';
import {
  MAXIMO_DOCUMENTOS_POR_CARGA,
  TAMANO_MAXIMO_DOCUMENTO_BYTES,
} from '../../matriculas/matriculas.constants.js';
import { EstadoCuentaService } from '../aplicacion/estado-cuenta.service.js';
import { ResumenApoderadoService } from '../aplicacion/resumen-apoderado.service.js';
import { SolicitudesApoderadoService } from '../aplicacion/solicitudes-apoderado.service.js';
import { DetalleCobroEntity, EstadoCuentaEntity } from '../dominio/estado-cuenta.entity.js';
import {
  FormularioFichaEntity,
  OpcionesAdmisionEntity,
  SolicitudEnviadaEntity,
} from '../dominio/formulario-ficha.entity.js';
import { MatriculaFamiliaEntity } from '../dominio/matricula-familia.entity.js';
import { ResumenApoderadoEntity } from '../dominio/resumen-apoderado.entity.js';
import { EnviarSolicitudDto } from './dto/enviar-solicitud.dto.js';
import { FilterEstadoCuentaDto } from './dto/filter-estado-cuenta.dto.js';
import { InscribirEstudianteDto } from './dto/inscribir-estudiante.dto.js';
import { CampoDatos, ParseJsonDtoPipe } from './parse-json-dto.pipe.js';

/** Campos de archivo del formulario de la ficha */
const CAMPOS_ARCHIVO = FileFieldsInterceptor(
  [
    { name: 'certificado', maxCount: 1 },
    { name: 'documentos', maxCount: MAXIMO_DOCUMENTOS_POR_CARGA },
  ],
  // multer corta los archivos muy grandes sin un mensaje en español; con margen, el servicio
  // es quien rechaza los que pasan de 5 MB y explica el motivo
  { limits: { fileSize: TAMANO_MAXIMO_DOCUMENTO_BYTES * 2 } },
);

/** Esquema Swagger del formulario multipart de la ficha */
const ESQUEMA_MULTIPART = (descripcionDatos: string) => ({
  schema: {
    type: 'object',
    required: ['datos'],
    properties: {
      datos: { type: 'string', description: descripcionDatos },
      certificado: {
        type: 'string',
        format: 'binary',
        description: 'Certificado médico (PDF) si solicita exoneración de Educación Física',
      },
      documentos: {
        type: 'array',
        items: { type: 'string', format: 'binary' },
        description: 'Documentos de admisión en PDF (DNI, partida, certificado de estudios)',
      },
    },
  },
});

type ArchivosFormulario = { certificado?: ArchivoSubido[]; documentos?: ArchivoSubido[] };

/**
 * @description Portal del apoderado: matrícula de sus hijos (AD-H05, inicio de AD-H01 y
 * AD-H02) y "Pagos y pensiones" (estado de cuenta y detalle de cada cobro). Solo accede el rol
 * Apoderado y únicamente a los estudiantes vinculados a su cuenta.
 */
@ApiTags('portal-apoderado')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({ description: 'Solo el rol Apoderado' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.APODERADO)
@Controller('portal-apoderado')
export class PortalApoderadoController {
  constructor(
    private readonly solicitudesService: SolicitudesApoderadoService,
    private readonly estadoCuentaService: EstadoCuentaService,
    private readonly resumenService: ResumenApoderadoService,
  ) {}

  @Get('matricula')
  @ApiOperation({
    summary: 'Proceso de matrícula del año para cada uno de mis hijos',
    description:
      'Indica si la familia puede iniciar la matrícula, si la ficha está en revisión, ' +
      'observada, pendiente de pago o si el estudiante ya está matriculado.',
  })
  @ApiResponse({ status: 200, type: MatriculaFamiliaEntity })
  obtenerMatricula(@CurrentUser() usuario: UsuarioAutenticado): Promise<MatriculaFamiliaEntity> {
    return this.solicitudesService.obtenerMatricula(usuario.id);
  }

  @Get('admision/opciones')
  @ApiOperation({ summary: 'Año y grados disponibles para inscribir a un estudiante nuevo' })
  @ApiResponse({ status: 200, type: OpcionesAdmisionEntity })
  obtenerOpcionesAdmision(
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<OpcionesAdmisionEntity> {
    return this.solicitudesService.obtenerOpcionesAdmision(usuario.id);
  }

  @Post('admision')
  @Auditar('INSCRIBIR_ESTUDIANTE_NUEVO', 'matricula')
  @UseInterceptors(CAMPOS_ARCHIVO)
  @ApiConsumes('multipart/form-data')
  @ApiBody(ESQUEMA_MULTIPART('JSON con InscribirEstudianteDto'))
  @ApiOperation({
    summary: 'Inscribir a un estudiante nuevo y enviar su ficha a revisión (AD-H02)',
  })
  @ApiResponse({ status: 201, type: SolicitudEnviadaEntity })
  @ApiResponse({ status: 400, description: 'Datos inválidos o documentos que no son PDF' })
  @ApiResponse({ status: 409, description: 'El DNI ya está registrado' })
  inscribirEstudiante(
    @CurrentUser() usuario: UsuarioAutenticado,
    @CampoDatos(new ParseJsonDtoPipe(InscribirEstudianteDto)) datos: InscribirEstudianteDto,
    @UploadedFiles() archivos: ArchivosFormulario | undefined,
  ): Promise<SolicitudEnviadaEntity> {
    return this.solicitudesService.inscribirEstudiante(usuario, datos, archivos ?? {});
  }

  @Get('estudiantes/:estudianteId/ficha')
  @ApiOperation({
    summary: 'Formulario de verificación y actualización de datos de mi hijo',
    description: 'Datos básicos (solo lectura) y datos complementarios precargados.',
  })
  @ApiResponse({ status: 200, type: FormularioFichaEntity })
  @ApiResponse({ status: 404, description: 'Estudiante no encontrado o de otra familia' })
  @ApiResponse({ status: 422, description: 'Impedimentos o matrícula no disponible' })
  obtenerFormulario(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('estudianteId', ParseUUIDPipe) estudianteId: string,
  ): Promise<FormularioFichaEntity> {
    return this.solicitudesService.obtenerFormulario(usuario.id, estudianteId);
  }

  @Post('estudiantes/:estudianteId/solicitud')
  @HttpCode(HttpStatus.CREATED)
  @Auditar('ENVIAR_FICHA_MATRICULA', 'matricula')
  @UseInterceptors(CAMPOS_ARCHIVO)
  @ApiConsumes('multipart/form-data')
  @ApiBody(ESQUEMA_MULTIPART('JSON con EnviarSolicitudDto'))
  @ApiOperation({
    summary: 'Confirmar los datos de mi hijo y enviarlos a revisión (AD-H05)',
    description:
      'Inicia la matrícula por continuidad (o reenvía una ficha observada). El colegio revisa ' +
      'la ficha y, al aprobarla, emite la orden de pago.',
  })
  @ApiResponse({ status: 201, type: SolicitudEnviadaEntity })
  @ApiResponse({ status: 409, description: 'La ficha ya fue enviada o aprobada' })
  @ApiResponse({ status: 422, description: 'Impedimentos o matrícula no disponible' })
  enviarSolicitud(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('estudianteId', ParseUUIDPipe) estudianteId: string,
    @CampoDatos(new ParseJsonDtoPipe(EnviarSolicitudDto)) datos: EnviarSolicitudDto,
    @UploadedFiles() archivos: ArchivosFormulario | undefined,
  ): Promise<SolicitudEnviadaEntity> {
    return this.solicitudesService.enviarSolicitud(usuario, estudianteId, datos, archivos ?? {});
  }

  @Get('resumen')
  @ApiOperation({
    summary: 'Resumen de mis hijos para el panel principal (AD-H07)',
    description:
      'Grado, sección, tutor, estado de matrícula y pagos pendientes o vencidos de cada hijo ' +
      'en el periodo lectivo activo.',
  })
  @ApiResponse({ status: 200, type: ResumenApoderadoEntity })
  obtenerResumen(@CurrentUser() usuario: UsuarioAutenticado): Promise<ResumenApoderadoEntity> {
    return this.resumenService.obtener(usuario.id);
  }

  @Get('estado-cuenta')
  @ApiOperation({
    summary: 'Estado de cuenta de mi hijo por periodo (Pagos y pensiones)',
    description: 'Derecho de matrícula, pensiones y actividades, con lo que se puede pagar.',
  })
  @ApiResponse({ status: 200, type: EstadoCuentaEntity })
  obtenerEstadoCuenta(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query() filtro: FilterEstadoCuentaDto,
  ): Promise<EstadoCuentaEntity> {
    return this.estadoCuentaService.obtenerEstadoCuenta(
      usuario.id,
      filtro.estudianteId,
      filtro.anioEscolarId,
    );
  }

  @Get('cobros/:obligacionId')
  @ApiOperation({ summary: 'Detalle de un cobro antes de pagarlo' })
  @ApiResponse({ status: 200, type: DetalleCobroEntity })
  @ApiResponse({ status: 404, description: 'Cobro no encontrado o de otra familia' })
  obtenerCobro(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('obligacionId', ParseUUIDPipe) obligacionId: string,
  ): Promise<DetalleCobroEntity> {
    return this.estadoCuentaService.obtenerCobro(usuario.id, obligacionId);
  }
}
