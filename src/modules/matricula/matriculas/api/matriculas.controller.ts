import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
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
import { MatriculasService } from '../aplicacion/matriculas.service.js';
import { ContinuidadMatriculasService } from '../aplicacion/continuidad-matriculas.service.js';
import { GestionMatriculasService } from '../aplicacion/gestion-matriculas.service.js';
import { MatriculaEstudianteService } from '../aplicacion/matricula-estudiante.service.js';
import { RetirosMatriculaService } from '../aplicacion/retiros-matricula.service.js';
import { DocumentoMatriculaEntity } from '../dominio/documento-matricula.entity.js';
import { MatriculaEntity } from '../dominio/matricula.entity.js';
import type { ArchivoSubido } from '../dominio/matricula.types.js';
import { ResultadoMatriculaEntity } from '../dominio/resultado-matricula.entity.js';
import { FilaProcesoMatriculaEntity } from '../dominio/fila-proceso-matricula.entity.js';
import { ListadoProcesoEntity, ResumenProcesoEntity } from '../dominio/resumen-proceso.entity.js';
import {
  ContinuidadIniciadaEntity,
  ResultadoRetiroEntity,
} from '../dominio/retiro-matricula.entity.js';
import { RevisionSolicitudEntity } from '../dominio/revision-solicitud.entity.js';
import { SeccionVacantesEntity } from '../dominio/seccion-vacantes.entity.js';
import {
  MatriculaIniciadaEntity,
  SituacionMatriculaEstudianteEntity,
} from '../dominio/situacion-matricula-estudiante.entity.js';
import { TarifasAnioEscolarEntity } from '../dominio/tarifas-anio-escolar.entity.js';
import {
  MAXIMO_DOCUMENTOS_POR_CARGA,
  TAMANO_MAXIMO_DOCUMENTO_BYTES,
  TIPO_MIME_PDF,
} from '../matriculas.constants.js';
import { AprobarSolicitudDto } from './dto/aprobar-solicitud.dto.js';
import { FilterAnioProcesoDto } from './dto/filter-anio-proceso.dto.js';
import { FilterMatriculaDto } from './dto/filter-matricula.dto.js';
import { FilterProcesoMatriculaDto } from './dto/filter-proceso-matricula.dto.js';
import { ObservarSolicitudDto } from './dto/observar-solicitud.dto.js';
import { RegistrarEstudianteAdminDto } from './dto/registrar-estudiante-admin.dto.js';
import { FilterSeccionVacantesDto } from './dto/filter-seccion-vacantes.dto.js';
import { IniciarContinuidadDto } from './dto/iniciar-continuidad.dto.js';
import { FilterSituacionEstudiantesDto } from './dto/filter-situacion-estudiantes.dto.js';
import { IniciarMatriculaEstudianteDto } from './dto/iniciar-matricula-estudiante.dto.js';
import { RegistrarRetiroDto } from './dto/registrar-retiro.dto.js';
import { UpdateDescuentoMatriculaDto } from './dto/update-descuento-matricula.dto.js';
import { DescuentosMasivosDto, ItemDescuentoMasivoDto } from './dto/descuentos-masivos.dto.js';
import { AprobarDescuentosDto } from './dto/aprobar-descuentos.dto.js';
import { AsignarSeccionMatriculaDto } from './dto/asignar-seccion-matricula.dto.js';

/**
 * @description Controlador del encargado de matrícula (módulo Administración): panel del
 * proceso, revisión y aprobación de las fichas enviadas por las familias en admisión (AD-H02) y
 * continuidad (AD-H01), porcentaje de descuento (AD-H04) y documentación.
 * Solo lo usan el Director y el Administrador.
 */
@ApiTags('matriculas')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({ description: 'Solo Director y Administrador' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
@Controller('matriculas')
export class MatriculasController {
  constructor(
    private readonly matriculasService: MatriculasService,
    private readonly gestionService: GestionMatriculasService,
    private readonly continuidadService: ContinuidadMatriculasService,
    private readonly retirosService: RetirosMatriculaService,
    private readonly matriculaEstudianteService: MatriculaEstudianteService,
  ) {}

  @Get('anios-escolares')
  @ApiOperation({
    summary: 'Años escolares que admiten matrícula, con sus tarifas vigentes',
  })
  @ApiResponse({ status: 200, type: [TarifasAnioEscolarEntity] })
  listarAniosMatriculables(): Promise<TarifasAnioEscolarEntity[]> {
    return this.matriculasService.listarAniosMatriculables();
  }

  @Get('tarifas/:anioEscolarId')
  @ApiOperation({ summary: 'Tarifas de matrícula y pensiones de un año escolar' })
  @ApiResponse({ status: 200, type: TarifasAnioEscolarEntity })
  obtenerTarifas(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
  ): Promise<TarifasAnioEscolarEntity> {
    return this.matriculasService.obtenerTarifas(anioEscolarId);
  }

  @Get('secciones-vacantes')
  @ApiOperation({ summary: 'Secciones de un año escolar con aforo y vacantes disponibles' })
  @ApiResponse({ status: 200, type: [SeccionVacantesEntity] })
  listarSeccionesConVacantes(
    @Query() filtro: FilterSeccionVacantesDto,
  ): Promise<SeccionVacantesEntity[]> {
    return this.matriculasService.listarSeccionesConVacantes(filtro.anioEscolarId, filtro.gradoId);
  }

  @Get('gestion/resumen')
  @ApiOperation({ summary: 'Indicadores del proceso de matrícula del año' })
  @ApiResponse({ status: 200, type: ResumenProcesoEntity })
  obtenerResumen(@Query() filtro: FilterAnioProcesoDto): Promise<ResumenProcesoEntity> {
    return this.gestionService.obtenerResumen(filtro.anioEscolarId);
  }

  @Post('gestion/registrar-estudiante')
  @HttpCode(HttpStatus.CREATED)
  @Auditar('REGISTRAR_ESTUDIANTE_ADMIN', 'matricula')
  @ApiOperation({
    summary: 'Registrar un estudiante nuevo desde el panel de administración',
    description:
      'Crea el estudiante y su matrícula pendiente. Crea al apoderado con su cuenta de acceso o vincula uno existente.',
  })
  @ApiResponse({ status: 201, description: 'Estudiante y matrícula inicial creados correctamente' })
  @ApiResponse({ status: 400, description: 'Datos del formulario inválidos' })
  @ApiResponse({ status: 409, description: 'El DNI o el correo de acceso ya están registrados' })
  @ApiResponse({
    status: 422,
    description: 'El año escolar no existe o está cerrado, o el apoderado no existe',
  })
  registrarEstudianteAdmin(@Body() dto: RegistrarEstudianteAdminDto) {
    return this.gestionService.registrarEstudianteAdmin(dto);
  }

  @Post('gestion/continuidad')
  @HttpCode(HttpStatus.CREATED)
  @Auditar('INICIAR_CONTINUIDAD_ADMIN', 'matricula', {
    entidadId: (_solicitud, respuesta) => (respuesta as { matriculaId?: string }).matriculaId,
  })
  @ApiOperation({
    summary: 'Iniciar la matrícula por continuidad de un estudiante (AD-H01)',
    description:
      'Crea la matrícula del año con la ficha vigente del estudiante y la deja pendiente de ' +
      'validación. Respeta el resultado de promoción de Académico (AC-H27).',
  })
  @ApiResponse({ status: 201, type: ContinuidadIniciadaEntity })
  @ApiResponse({ status: 409, description: 'El estudiante ya tiene matrícula en el año' })
  @ApiResponse({ status: 422, description: 'Impedimentos administrativos o académicos' })
  iniciarContinuidad(
    @Body() dto: IniciarContinuidadDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<ContinuidadIniciadaEntity> {
    return this.continuidadService.iniciar(dto.estudianteId, dto.anioEscolarId, usuario);
  }

  @Get('gestion/estudiantes/situacion')
  @ApiOperation({
    summary: 'Situación de matrícula de estudiantes registrados',
    description:
      'Indica si a cada estudiante le corresponde iniciar una matrícula, agregar la del otro año ' +
      'abierto o ninguna, según sus matrículas en el año en curso y en el por abrir.',
  })
  @ApiResponse({ status: 200, type: [SituacionMatriculaEstudianteEntity] })
  consultarSituacionEstudiantes(
    @Query() filtro: FilterSituacionEstudiantesDto,
  ): Promise<SituacionMatriculaEstudianteEntity[]> {
    return this.matriculaEstudianteService.consultarSituacion(filtro.ids);
  }

  @Post('gestion/estudiantes/:estudianteId/iniciar')
  @HttpCode(HttpStatus.CREATED)
  @Auditar('INICIAR_MATRICULA_ESTUDIANTE', 'matricula', {
    entidadId: (_solicitud, respuesta) => (respuesta as { matriculaId?: string }).matriculaId,
  })
  @ApiOperation({
    summary: 'Iniciar la matrícula de un estudiante ya registrado (admisión)',
    description:
      'Crea la matrícula pendiente del año y grado elegidos; la familia completa la ficha y el ' +
      'colegio la revisa como en una admisión.',
  })
  @ApiResponse({ status: 201, type: MatriculaIniciadaEntity })
  @ApiResponse({ status: 409, description: 'El estudiante ya tiene matrícula en ese año' })
  @ApiResponse({ status: 422, description: 'Año cerrado o grado sin secciones' })
  iniciarMatriculaEstudiante(
    @Param('estudianteId', ParseUUIDPipe) estudianteId: string,
    @Body() dto: IniciarMatriculaEstudianteDto,
  ): Promise<MatriculaIniciadaEntity> {
    return this.matriculaEstudianteService.iniciar(estudianteId, dto);
  }

  @Get('gestion/apoderados/buscar')
  @ApiOperation({ summary: 'Buscar apoderados existentes' })
  async buscarApoderados(@Query('q') query: string) {
    return this.gestionService.buscarApoderados(query);
  }

  @Get('gestion/pendientes')
  @ApiOperation({
    summary: 'Fichas enviadas por las familias pendientes de validación',
    description: 'Ordenadas de la más antigua a la más reciente.',
  })
  @ApiResponse({ status: 200, type: [FilaProcesoMatriculaEntity] })
  listarPendientes(
    @Query() filtro: FilterProcesoMatriculaDto,
  ): Promise<FilaProcesoMatriculaEntity[]> {
    return this.gestionService.listarPendientes(filtro.anioEscolarId, filtro.gradoId);
  }

  @Get('gestion/listado')
  @ApiOperation({ summary: 'Listado completo del proceso de matrícula con filtros y paginación' })
  @ApiResponse({ status: 200, type: ListadoProcesoEntity })
  listarProceso(@Query() filtro: FilterProcesoMatriculaDto): Promise<ListadoProcesoEntity> {
    return this.gestionService.listar(filtro);
  }

  @Get(':id/revision')
  @ApiOperation({
    summary: 'Ficha de matrícula enviada por la familia, para revisarla',
    description:
      'Incluye los cambios respecto de los datos vigentes, los sustentos PDF, las secciones ' +
      'con vacantes, las tarifas para la orden de pago y los impedimentos.',
  })
  @ApiResponse({ status: 200, type: RevisionSolicitudEntity })
  @ApiResponse({ status: 404, description: 'Matrícula no encontrada' })
  obtenerRevision(@Param('id', ParseUUIDPipe) id: string): Promise<RevisionSolicitudEntity> {
    return this.gestionService.obtenerRevision(id);
  }

  @Post(':id/aprobar')
  @HttpCode(HttpStatus.OK)
  @Auditar('APROBAR_FICHA_MATRICULA', 'matricula')
  @ApiOperation({
    summary: 'Aprobar la ficha y emitir la orden de pago (AD-H01, AD-H02, AD-H04)',
    description:
      'Aplica los datos de la familia, asigna la sección (reserva la vacante), registra el ' +
      'descuento, marca al estudiante como promovido y genera la cuota de matrícula y pensiones.',
  })
  @ApiResponse({ status: 200, type: RevisionSolicitudEntity })
  @ApiResponse({ status: 409, description: 'La ficha ya fue aprobada' })
  @ApiResponse({ status: 422, description: 'Impedimentos, sin vacantes o sección de otro grado' })
  aprobar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AprobarSolicitudDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<RevisionSolicitudEntity> {
    return this.gestionService.aprobar(id, dto, usuario);
  }

  @Patch(':id/seccion')
  @Auditar('ASIGNAR_SECCION_MATRICULA', 'matricula')
  @ApiOperation({
    summary: 'Asignar la sección antes de emitir la orden de pago',
    description:
      'El encargado elige la sección del grado que le corresponde al estudiante; se verifica la vacante. ' +
      'Solo para matrículas sin orden de pago.',
  })
  @ApiResponse({ status: 200, description: 'Sección asignada' })
  @ApiResponse({
    status: 422,
    description: 'Sin vacantes, sección de otro grado o con orden emitida',
  })
  asignarSeccion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AsignarSeccionMatriculaDto,
  ): Promise<{ matriculaId: string; seccion: { id: string; nombre: string } }> {
    return this.gestionService.asignarSeccion(id, dto.seccionGradoAnioId);
  }

  @Post(':id/observar')
  @HttpCode(HttpStatus.OK)
  @Auditar('OBSERVAR_FICHA_MATRICULA', 'matricula')
  @ApiOperation({ summary: 'Devolver la ficha a la familia con observaciones' })
  @ApiResponse({ status: 200, type: RevisionSolicitudEntity })
  @ApiResponse({ status: 422, description: 'La ficha no está pendiente de validación' })
  observar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ObservarSolicitudDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<RevisionSolicitudEntity> {
    return this.gestionService.observar(id, dto.observacion, usuario);
  }

  @Post(':id/retiro')
  @HttpCode(HttpStatus.OK)
  @Auditar('REGISTRAR_RETIRO_ESTUDIANTE', 'matricula')
  @ApiOperation({
    summary: 'Registrar el retiro del estudiante',
    description:
      'Marca la matrícula como RETIRADO para que no continúe al año siguiente, congela las ' +
      'pensiones y actividades posteriores y anula la matrícula siguiente aún no pagada.',
  })
  @ApiResponse({ status: 200, type: ResultadoRetiroEntity })
  @ApiResponse({ status: 409, description: 'El estudiante ya figura como retirado' })
  registrarRetiro(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RegistrarRetiroDto,
  ): Promise<ResultadoRetiroEntity> {
    return this.retirosService.registrar(id, dto);
  }

  @Post(':id/retiro/revertir')
  @HttpCode(HttpStatus.OK)
  @Auditar('REVERTIR_RETIRO_ESTUDIANTE', 'matricula')
  @ApiOperation({ summary: 'Revertir un retiro registrado por error' })
  @ApiResponse({ status: 200, type: ResultadoRetiroEntity })
  revertirRetiro(@Param('id', ParseUUIDPipe) id: string): Promise<ResultadoRetiroEntity> {
    return this.retirosService.revertir(id);
  }

  @Patch('descuentos-masivos')
  @Auditar('ACTUALIZAR_DESCUENTOS_MASIVOS', 'matricula')
  @ApiOperation({
    summary:
      'Actualización masiva de porcentajes de descuento en etapa PENDIENTE_VALIDACION_DESCUENTO',
    description:
      'Actualiza el porcentaje_descuento de las matrículas seleccionadas en un año POR_ABRIR.',
  })
  @ApiResponse({ status: 200, description: 'Descuentos actualizados correctamente' })
  actualizarDescuentosMasivos(@Body() dto: DescuentosMasivosDto | ItemDescuentoMasivoDto[]) {
    const items = Array.isArray(dto) ? dto : dto.items;
    return this.matriculasService.actualizarDescuentosMasivos(items);
  }

  @Post('aprobar-descuentos')
  @HttpCode(HttpStatus.OK)
  @Auditar('APROBAR_DESCUENTOS_MATRICULA', 'matricula')
  @ApiOperation({
    summary: 'Aprobar descuentos y generar órdenes de pago (avanza a PENDIENTE_PAGO)',
    description:
      'Genera los registros en obligacion_pago aplicando el descuento final para las matrículas ' +
      'en etapa PENDIENTE_VALIDACION_DESCUENTO.',
  })
  @ApiResponse({ status: 200, description: 'Órdenes de pago generadas correctamente' })
  aprobarDescuentos(@Body() dto?: AprobarDescuentosDto) {
    const ids = dto?.matricula_ids ?? dto?.matriculaIds;
    return this.matriculasService.aprobarDescuentos(ids);
  }

  @Get()
  @ApiOperation({ summary: 'Listar matrículas' })
  @ApiResponse({ status: 200, type: [MatriculaEntity] })
  listar(@Query() filtro: FilterMatriculaDto): Promise<MatriculaEntity[]> {
    return this.matriculasService.listar(filtro);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle de una matrícula con su compromiso de pago' })
  @ApiResponse({ status: 200, type: MatriculaEntity })
  @ApiResponse({ status: 404, description: 'Matrícula no encontrada' })
  obtener(@Param('id', ParseUUIDPipe) id: string): Promise<MatriculaEntity> {
    return this.matriculasService.obtener(id);
  }

  @Patch(':id/descuento')
  @Auditar('ACTUALIZAR_DESCUENTO_MATRICULA', 'matricula')
  @ApiOperation({
    summary: 'Registrar el porcentaje de descuento del estudiante (AD-H04)',
    description: 'Recalcula la cuota de matrícula y las pensiones que aún no se pagaron.',
  })
  @ApiResponse({ status: 200, type: ResultadoMatriculaEntity })
  actualizarDescuento(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDescuentoMatriculaDto,
  ): Promise<ResultadoMatriculaEntity> {
    return this.matriculasService.actualizarDescuento(
      id,
      dto.porcentajeDescuento,
      dto.motivoDescuento,
    );
  }

  @Patch(':id/confirmar-ficha')
  @Roles(Rol.APODERADO, Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @Auditar('CONFIRMAR_FICHA_APODERADO', 'matricula')
  @ApiOperation({
    summary:
      'Confirmar ficha complementaria por el apoderado (avanza a PENDIENTE_VALIDACION_DESCUENTO)',
    description:
      'Actualiza fecha_conformidad = new Date(), avanzando directamente a la etapa 3 sin revisión del admin.',
  })
  @ApiResponse({ status: 200, type: MatriculaEntity })
  confirmarFicha(@Param('id', ParseUUIDPipe) id: string): Promise<MatriculaEntity> {
    return this.matriculasService.confirmarFicha(id);
  }

  @Patch(':id/aprobar-ficha')
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @Auditar('APROBAR_FICHA_ADMIN', 'matricula')
  @ApiOperation({
    summary:
      'Aprobar ficha complementaria modificada por el apoderado (avanza a PENDIENTE_VALIDACION_DESCUENTO)',
    description: 'El admin valida los cambios de la ficha y asigna fecha_conformidad = new Date().',
  })
  @ApiResponse({ status: 200, type: MatriculaEntity })
  aprobarFicha(@Param('id', ParseUUIDPipe) id: string): Promise<MatriculaEntity> {
    return this.matriculasService.aprobarFicha(id);
  }

  @Post(':id/documentos')
  @HttpCode(HttpStatus.CREATED)
  @Auditar('ADJUNTAR_DOCUMENTOS_MATRICULA', 'matricula')
  @UseInterceptors(
    FilesInterceptor('archivos', MAXIMO_DOCUMENTOS_POR_CARGA, {
      // multer corta los archivos muy grandes sin un mensaje en español; con margen, el servicio
      // es quien rechaza los que pasan de 5 MB y explica el motivo
      limits: { fileSize: TAMANO_MAXIMO_DOCUMENTO_BYTES * 2 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        archivos: { type: 'array', items: { type: 'string', format: 'binary' } },
      },
    },
  })
  @ApiOperation({ summary: `Adjuntar documentación de la matrícula (solo ${TIPO_MIME_PDF})` })
  @ApiResponse({ status: 201, type: [DocumentoMatriculaEntity] })
  @ApiResponse({ status: 400, description: 'Algún archivo no es PDF o supera 5 MB' })
  adjuntarDocumentos(
    @Param('id', ParseUUIDPipe) id: string,
    @UploadedFiles() archivos: ArchivoSubido[],
  ): Promise<DocumentoMatriculaEntity[]> {
    return this.matriculasService.adjuntarDocumentos(id, archivos);
  }

  @Get(':id/documentos')
  @ApiOperation({ summary: 'Listar la documentación de una matrícula' })
  @ApiResponse({ status: 200, type: [DocumentoMatriculaEntity] })
  listarDocumentos(@Param('id', ParseUUIDPipe) id: string): Promise<DocumentoMatriculaEntity[]> {
    return this.matriculasService.listarDocumentos(id);
  }

  @Get(':id/documentos/:nombre')
  @ApiOperation({ summary: 'Descargar un documento PDF de la matrícula' })
  async descargarDocumento(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('nombre') nombre: string,
  ): Promise<StreamableFile> {
    const contenido = await this.matriculasService.leerDocumento(id, nombre);
    return new StreamableFile(contenido, {
      type: TIPO_MIME_PDF,
      disposition: `inline; filename="${nombre}"`,
    });
  }
}
