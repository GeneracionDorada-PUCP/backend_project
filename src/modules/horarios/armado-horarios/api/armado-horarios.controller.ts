import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { AprobacionHorarioService } from '../aplicacion/aprobacion-horario.service.js';
import { ArmadoHorarioService } from '../aplicacion/armado-horario.service.js';
import { ConsultaHorarioService } from '../aplicacion/consulta-horario.service.js';
import type { VistaEspacios } from '../aplicacion/vista-horario.types.js';
import { CambiarEspacioClaseDto } from './dto/cambiar-espacio-clase.dto.js';
import { ColocarClaseDto } from './dto/colocar-clase.dto.js';
import { FiltroDisponibilidadDto } from './dto/filtro-disponibilidad.dto.js';
import { FiltroEspaciosDisponiblesDto } from './dto/filtro-espacios-disponibles.dto.js';
import { FiltroSeccionesDto } from './dto/filtro-secciones.dto.js';
import { LiberarClaseDto } from './dto/liberar-clase.dto.js';
import { ReasignarDocenteDto } from './dto/reasignar-docente.dto.js';
import { ErrorApiRespuesta } from '../../../../common/filtros/error-api.respuesta.js';
import { SeccionConEstadoHorarioRespuesta } from './respuestas/seccion-con-estado-horario.respuesta.js';
import { VistaDisponibilidadRespuesta } from './respuestas/vista-disponibilidad.respuesta.js';
import { VistaDocentesCursoRespuesta } from './respuestas/vista-docentes-curso.respuesta.js';
import { VistaEspaciosRespuesta } from './respuestas/vista-espacios.respuesta.js';
import { VistaHorarioRespuesta } from './respuestas/vista-horario.respuesta.js';

const ENTIDAD_AUDITADA = 'horario_seccion';

const PARAMETRO_SECCION = {
  name: 'id',
  description: 'Identificador de la sección (UUID)',
  format: 'uuid',
};

/**
 * @description Endpoints para armar el horario semanal de cada sección. Todos son del Administrador.
 * El `:id` de las rutas es el de la sección. Cada operación que modifica devuelve el horario actualizado, y se registra en
 * la bitácora de auditoría con el resultado (éxito, rechazado o error).
 */
@ApiTags('Horarios · Armado de horarios')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'No autenticado o token inválido',
  type: ErrorApiRespuesta,
})
@ApiForbiddenResponse({
  description: 'El rol del usuario no permite esta operación',
  type: ErrorApiRespuesta,
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('horarios/secciones')
export class ArmadoHorariosController {
  constructor(
    private readonly consulta: ConsultaHorarioService,
    private readonly armado: ArmadoHorarioService,
    private readonly aprobacion: AprobacionHorarioService,
  ) {}

  @Get()
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Listar las secciones de un año con el estado de su horario',
    description:
      'Sirve para elegir la sección antes de abrir su matriz. `estadoHorario` es null cuando la sección aún no tiene horario. Rol: Administrador.',
  })
  @ApiOkResponse({ description: 'Secciones del año', type: [SeccionConEstadoHorarioRespuesta] })
  @ApiBadRequestResponse({
    description: 'Falta anioEscolarId o algún identificador no es un UUID',
    type: ErrorApiRespuesta,
  })
  listarSecciones(
    @Query() filtro: FiltroSeccionesDto,
  ): Promise<SeccionConEstadoHorarioRespuesta[]> {
    return this.consulta.listarSecciones(filtro.anioEscolarId, filtro.gradoId);
  }

  @Get(':id')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Obtener el horario de una sección',
    description:
      'Devuelve la matriz semanal (una fila por franja y una por receso), el avance de cada curso frente a sus horas semanales y los nombres de los docentes. Si la sección aún no tiene horario, `existe` es false. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Horario de la sección', type: VistaHorarioRespuesta })
  @ApiBadRequestResponse({ description: 'El id no es un UUID', type: ErrorApiRespuesta })
  @ApiNotFoundResponse({ description: 'La sección no existe', type: ErrorApiRespuesta })
  @ApiConflictResponse({
    description: 'El año escolar aún no tiene la jornada configurada (la configura el Director)',
    type: ErrorApiRespuesta,
  })
  obtener(@Param('id', ParseUUIDPipe) id: string): Promise<VistaHorarioRespuesta> {
    return this.consulta.obtenerMatriz(id);
  }

  @Get(':id/espacios')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar qué espacios se pueden elegir para una clase',
    description:
      'Lista los espacios activos que alcanzan para el aforo de la sección y que ninguna otra sección ocupa en las franjas indicadas (con el aula base de las demás secciones contada solo cuando tienen clase a esa hora). Aparte devuelve los que no se pueden elegir, con su motivo, y el aula base de la sección, que es la opción por defecto. Las franjas se envían separadas por comas. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Espacios para la clase', type: VistaEspaciosRespuesta })
  @ApiBadRequestResponse({
    description: 'Algún parámetro falta o no es válido',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({ description: 'La sección no existe', type: ErrorApiRespuesta })
  espaciosDisponibles(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() filtro: FiltroEspaciosDisponiblesDto,
  ): Promise<VistaEspacios> {
    return this.consulta.espaciosDisponibles(id, filtro.dia, filtro.franjaIds);
  }

  @Get(':id/disponibilidad')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar qué docentes pueden dictar un curso en unas franjas',
    description:
      'Lista los docentes habilitados para el curso e indica, por cada uno, en qué franjas ya está ocupado en otra sección. También informa las franjas que la sección ya tiene ocupadas. Si el curso ya tiene clases en este horario, solo se ofrece su docente; sin clases, se ofrecen todos los habilitados. Las franjas se envían separadas por comas. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Disponibilidad de docentes', type: VistaDisponibilidadRespuesta })
  @ApiBadRequestResponse({
    description: 'Algún parámetro falta o no es válido',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description: 'El año está cerrado o no tiene la jornada configurada',
    type: ErrorApiRespuesta,
  })
  disponibilidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() filtro: FiltroDisponibilidadDto,
  ): Promise<VistaDisponibilidadRespuesta> {
    return this.consulta.consultarDisponibilidad(
      id,
      filtro.componenteId,
      filtro.dia,
      filtro.franjaIds,
    );
  }

  @Get(':id/cursos/:componenteId/docentes')
  @Roles(Rol.ADMINISTRADOR)
  @ApiOperation({
    summary: 'Consultar los docentes a los que se puede cambiar un curso',
    description:
      'Lista los docentes habilitados para el curso e indica, por cada uno, los cruces que tendría en todas las clases que el curso ya tiene en esta sección. A diferencia de la disponibilidad para una clase nueva, no se limita al docente actual. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiParam({
    name: 'componenteId',
    description: 'Identificador del curso (componente curricular, UUID)',
    format: 'uuid',
  })
  @ApiOkResponse({ description: 'Docentes del curso', type: VistaDocentesCursoRespuesta })
  @ApiBadRequestResponse({ description: 'Algún id no es un UUID', type: ErrorApiRespuesta })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description: 'El año está cerrado o no tiene la jornada configurada',
    type: ErrorApiRespuesta,
  })
  docentesDeCurso(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('componenteId', ParseUUIDPipe) componenteId: string,
  ): Promise<VistaDocentesCursoRespuesta> {
    return this.consulta.consultarDocentesDeCurso(id, componenteId);
  }

  @Post(':id')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('CREAR_HORARIO', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Crear el horario (borrador) de una sección',
    description:
      'Crea un horario vacío en borrador. Exige que el año tenga la jornada configurada y no esté cerrado. Se registra en auditoría como CREAR_HORARIO. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiCreatedResponse({ description: 'Horario creado', type: VistaHorarioRespuesta })
  @ApiNotFoundResponse({ description: 'La sección no existe', type: ErrorApiRespuesta })
  @ApiConflictResponse({
    description: 'La sección ya tiene horario, el año está cerrado o falta la jornada',
    type: ErrorApiRespuesta,
  })
  async crear(@Param('id', ParseUUIDPipe) id: string): Promise<VistaHorarioRespuesta> {
    await this.armado.crearBorrador(id);
    return this.consulta.obtenerMatriz(id);
  }

  @Put(':id/clases')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('COLOCAR_CLASE', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Colocar una clase (curso, docente, día y franjas consecutivas)',
    description:
      'Coloca un curso con su docente en una o más franjas consecutivas de un día (el receso no las separa). Valida que el curso sea del grado, que el docente esté habilitado, que no haya cruces de sección ni de docente y que no se pasen las horas semanales del curso. Un curso tiene un solo docente por horario. Solo se edita un horario en borrador. Se registra en auditoría como COLOCAR_CLASE. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Horario actualizado', type: VistaHorarioRespuesta })
  @ApiBadRequestResponse({
    description:
      'Cuerpo inválido, curso ajeno al grado, docente no habilitado, franja inexistente o repetida (FRANJA_INVALIDA) o franjas no consecutivas (BLOQUES_NO_CONTIGUOS)',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description:
      'CRUCE (el detalle lista los cruces), HORAS_EXCEDIDAS, DOCENTE_DISTINTO, HORARIO_NO_EDITABLE (ya aprobado), HORARIO_MODIFICADO (otra persona lo editó), o el año está cerrado',
    type: ErrorApiRespuesta,
  })
  async colocarClase(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ColocarClaseDto,
  ): Promise<VistaHorarioRespuesta> {
    return this.consulta.vistaDe(await this.armado.colocarClase(id, dto));
  }

  @Patch(':id/clases/espacio')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('CAMBIAR_ESPACIO_CLASE', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Cambiar el espacio de una clase',
    description:
      'Cambia el espacio propio de las franjas indicadas de un día; con null la clase vuelve a usar el aula base de la sección. Valida que el espacio exista, esté activo, alcance para el aforo y no choque con otra sección. Solo se edita un horario en borrador. Se registra en auditoría como CAMBIAR_ESPACIO_CLASE. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Horario actualizado', type: VistaHorarioRespuesta })
  @ApiBadRequestResponse({
    description:
      'Cuerpo inválido, alguna franja sin clase (CELDA_VACIA), espacio inexistente (ESPACIO_NO_ENCONTRADO), inactivo (ESPACIO_INACTIVO) o chico para la sección (ESPACIO_CAPACIDAD_INSUFICIENTE)',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description:
      'CRUCE de espacio, HORARIO_NO_EDITABLE (ya aprobado), HORARIO_MODIFICADO o el año está cerrado',
    type: ErrorApiRespuesta,
  })
  async cambiarEspacioClase(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CambiarEspacioClaseDto,
  ): Promise<VistaHorarioRespuesta> {
    return this.consulta.vistaDe(
      await this.armado.cambiarEspacioClase(id, dto.dia, dto.franjaIds, dto.espacioId),
    );
  }

  @Post(':id/clases/liberar')
  @HttpCode(HttpStatus.OK)
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('LIBERAR_CLASE', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Liberar franjas de un día del horario',
    description:
      'Quita la clase de las franjas indicadas de un día. Falla si alguna ya estaba vacía. Mientras al curso le queden clases conserva su docente; al liberar la última, queda libre para elegir otro. Se registra en auditoría como LIBERAR_CLASE. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Horario actualizado', type: VistaHorarioRespuesta })
  @ApiBadRequestResponse({
    description: 'Cuerpo inválido o alguna franja ya estaba vacía (CELDA_VACIA)',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description: 'HORARIO_NO_EDITABLE (ya aprobado), HORARIO_MODIFICADO o el año está cerrado',
    type: ErrorApiRespuesta,
  })
  async liberarClase(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LiberarClaseDto,
  ): Promise<VistaHorarioRespuesta> {
    return this.consulta.vistaDe(await this.armado.quitarClase(id, dto.dia, dto.franjaIds));
  }

  @Patch(':id/cursos/:componenteId/docente')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('REASIGNAR_DOCENTE', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Cambiar el docente de un curso en todas sus clases de la sección',
    description:
      'El docente es un dato del curso en la sección, no de cada celda: el cambio aplica a todas las clases del curso, y se revisan los cruces del nuevo docente en cada una. Se registra en auditoría como REASIGNAR_DOCENTE. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiParam({
    name: 'componenteId',
    description: 'Identificador del curso (componente curricular, UUID)',
    format: 'uuid',
  })
  @ApiOkResponse({ description: 'Horario actualizado', type: VistaHorarioRespuesta })
  @ApiBadRequestResponse({
    description: 'Cuerpo inválido o el docente no está habilitado para el curso',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description:
      'La sección no existe, no tiene horario, o el curso no está asignado en el horario (ASIGNACION_INEXISTENTE)',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description:
      'CRUCE del nuevo docente, HORARIO_NO_EDITABLE, HORARIO_MODIFICADO o el año está cerrado',
    type: ErrorApiRespuesta,
  })
  async reasignarDocente(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('componenteId', ParseUUIDPipe) componenteId: string,
    @Body() dto: ReasignarDocenteDto,
  ): Promise<VistaHorarioRespuesta> {
    return this.consulta.vistaDe(
      await this.armado.reasignarDocente(id, componenteId, dto.docenteId),
    );
  }

  @Post(':id/aprobacion')
  @HttpCode(HttpStatus.OK)
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('APROBAR_HORARIO', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Aprobar el horario',
    description:
      'Solo se aprueba un horario en borrador que esté al día con la configuración (sin docentes no disponibles ni cursos que ya no son del grado) y completo: cada curso del grado debe tener exactamente sus horas semanales, y un curso sin horas definidas lo impide. También vuelve a revisar los cruces de docente. Guarda quién aprobó y cuándo; el estado pasa a PUBLICADO. Se registra en auditoría como APROBAR_HORARIO. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Horario aprobado', type: VistaHorarioRespuesta })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description:
      'HORARIO_INCOMPLETO (el detalle lista los cursos que faltan), HORARIO_INCONSISTENTE (el detalle lista los docentes no disponibles o cursos fuera del grado), CRUCE, ESTADO_INVALIDO (ya está aprobado), HORARIO_MODIFICADO o el año está cerrado',
    type: ErrorApiRespuesta,
  })
  async aprobar(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') usuarioId: string,
  ): Promise<VistaHorarioRespuesta> {
    return this.consulta.vistaDe(await this.aprobacion.aprobar(id, usuarioId));
  }

  @Delete(':id/aprobacion')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('REABRIR_HORARIO', ENTIDAD_AUDITADA)
  @ApiOperation({
    summary: 'Reabrir un horario aprobado para editarlo',
    description:
      'Devuelve el horario a borrador y limpia quién y cuándo lo aprobó. Se puede hacer en cualquier momento del año, salvo que el año esté cerrado. Se registra en auditoría como REABRIR_HORARIO. Rol: Administrador.',
  })
  @ApiParam(PARAMETRO_SECCION)
  @ApiOkResponse({ description: 'Horario reabierto, en borrador', type: VistaHorarioRespuesta })
  @ApiNotFoundResponse({
    description: 'La sección no existe o aún no tiene horario',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description:
      'ESTADO_INVALIDO (el horario no está aprobado), HORARIO_MODIFICADO o el año está cerrado',
    type: ErrorApiRespuesta,
  })
  async reabrir(@Param('id', ParseUUIDPipe) id: string): Promise<VistaHorarioRespuesta> {
    return this.consulta.vistaDe(await this.aprobacion.reabrir(id));
  }
}
