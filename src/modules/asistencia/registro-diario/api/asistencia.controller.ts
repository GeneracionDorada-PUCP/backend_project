import { Body, Controller, Get, HttpCode, Patch, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ConsultaAsistenciaService } from '../aplicacion/consulta-asistencia.service.js';
import { RegistroAsistenciaService } from '../aplicacion/registro-asistencia.service.js';
import { ConsultarAsistenciaDto } from './dto/consultar-asistencia.dto.js';
import { CorregirAsistenciaDto } from './dto/corregir-asistencia.dto.js';
import { RegistrarAsistenciaDto } from './dto/registrar-asistencia.dto.js';
import { DiaAsistenciaRespuesta } from './respuestas/dia-asistencia.respuesta.js';

/** La ruta no trae el id de la sección (sale de la cuenta del tutor): se toma de la respuesta. */
const idDeLaSeccion = (_solicitud: unknown, respuesta: unknown): unknown =>
  (respuesta as DiaAsistenciaRespuesta).seccion.id;

/**
 * @description Endpoints de la asistencia diaria de la sección que tutorea la cuenta autenticada.
 * Rol: Tutor. Se puede consultar cualquier día; registrar y corregir solo aplican al día de hoy.
 */
@ApiTags('Asistencia · Tutor')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({
  description: 'No es Tutor, o no tiene una sección asignada en el año activo (SIN_SECCION_TUTOR)',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.TUTOR)
@Controller('asistencia/mi-seccion')
export class AsistenciaController {
  constructor(
    private readonly consulta: ConsultaAsistenciaService,
    private readonly registro: RegistroAsistenciaService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar la asistencia de mi sección en un día',
    description:
      'Devuelve los alumnos confirmados con su asistencia del día. Los fines de semana y los días futuros responden sin alumnos. Solo el día de hoy es editable.',
  })
  @ApiOkResponse({ type: DiaAsistenciaRespuesta })
  @ApiBadRequestResponse({ description: 'La fecha no tiene el formato AAAA-MM-DD o no existe' })
  consultar(
    @CurrentUser('id') cuentaId: string,
    @Query() filtro: ConsultarAsistenciaDto,
  ): Promise<DiaAsistenciaRespuesta> {
    return this.consulta.consultar(cuentaId, filtro.fecha);
  }

  @Post('hoy')
  @Auditar('REGISTRAR_ASISTENCIA_DIARIA', 'seccion_grado_anio', { entidadId: idDeLaSeccion })
  @ApiOperation({
    summary: 'Registrar la asistencia de hoy',
    description:
      'Guarda de una vez la asistencia de todos los alumnos confirmados de la sección. Solo se puede hacer una vez al día; después se corrige con PATCH.',
  })
  @ApiCreatedResponse({ type: DiaAsistenciaRespuesta })
  @ApiBadRequestResponse({
    description:
      'Fin de semana (SIN_CLASES_HOY), sección sin alumnos (SECCION_SIN_ALUMNOS), lista incompleta (ALUMNOS_INCOMPLETOS) o cuerpo inválido',
  })
  @ApiConflictResponse({ description: 'Hoy ya se registró la asistencia (REGISTRO_YA_EXISTE)' })
  registrarHoy(
    @CurrentUser('id') cuentaId: string,
    @Body() dto: RegistrarAsistenciaDto,
  ): Promise<DiaAsistenciaRespuesta> {
    return this.registro.registrarHoy(cuentaId, dto.registros);
  }

  @Patch('hoy')
  @HttpCode(200)
  @Auditar('MODIFICAR_ASISTENCIA_DIARIA', 'seccion_grado_anio', { entidadId: idDeLaSeccion })
  @ApiOperation({
    summary: 'Corregir la asistencia de hoy',
    description:
      'Cambia el estado u observación de los alumnos indicados y agrega a quienes se confirmaron después de registrar. Solo se escriben las filas que cambian.',
  })
  @ApiOkResponse({ type: DiaAsistenciaRespuesta })
  @ApiBadRequestResponse({
    description:
      'Fin de semana (SIN_CLASES_HOY), matrícula repetida o ajena a la sección (ALUMNOS_INCOMPLETOS, MATRICULA_AJENA), alumno nuevo sin estado (ESTADO_OBLIGATORIO) o cuerpo inválido',
  })
  @ApiConflictResponse({
    description: 'Hoy todavía no se registró la asistencia (REGISTRO_NO_EXISTE)',
  })
  corregirHoy(
    @CurrentUser('id') cuentaId: string,
    @Body() dto: CorregirAsistenciaDto,
  ): Promise<DiaAsistenciaRespuesta> {
    return this.registro.corregirHoy(cuentaId, dto.cambios);
  }
}
