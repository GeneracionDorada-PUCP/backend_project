import { Controller, Get, Query, StreamableFile, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { armarLibroReporte } from '../aplicacion/armar-libro-reporte.js';
import { ReporteAsistenciaService } from '../aplicacion/reporte-asistencia.service.js';
import { escribirLibroExcel } from '../infraestructura/escribir-libro-excel.js';
import { ConsultarReporteDto } from './dto/consultar-reporte.dto.js';
import { ReporteAsistenciaRespuesta } from './respuestas/reporte-asistencia.respuesta.js';

const TIPO_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/**
 * @description Endpoints del reporte de asistencia de la sección que tutorea la cuenta autenticada. Rol:
 * Tutor. Solo lectura: la consulta resume el periodo elegido y la exportación entrega el detalle en Excel.
 */
@ApiTags('Asistencia · Tutor')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({
  description: 'No es Tutor, o no tiene una sección asignada en el año activo (SIN_SECCION_TUTOR)',
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.TUTOR)
@Controller('asistencia/mi-seccion/reporte')
export class ReporteAsistenciaController {
  constructor(private readonly reporte: ReporteAsistenciaService) {}

  @Get()
  @ApiOperation({
    summary: 'Consultar el reporte de asistencia de mi sección',
    description:
      'Resume la asistencia de todos los alumnos confirmados en un bimestre, o en todo el año con `periodoId=anio`, hasta hoy. Sin `periodoId` se usa el periodo en curso.',
  })
  @ApiOkResponse({ type: ReporteAsistenciaRespuesta })
  @ApiBadRequestResponse({
    description:
      'periodoId inválido (no es un UUID ni anio), ajeno al año activo (PERIODO_INVALIDO) o de un periodo que aún no empieza (PERIODO_SIN_INICIAR)',
  })
  consultar(
    @CurrentUser('id') cuentaId: string,
    @Query() filtro: ConsultarReporteDto,
  ): Promise<ReporteAsistenciaRespuesta> {
    return this.reporte.consultar(cuentaId, filtro.periodoId);
  }

  @Get('excel')
  @Auditar('EXPORTAR_REPORTE_ASISTENCIA', 'periodo_academico', {
    // Con «Todo el año» (`anio`) no hay un periodo concreto: el interceptor descarta lo que no es un UUID.
    entidadId: (solicitud) => solicitud.query.periodoId,
  })
  @ApiProduces(TIPO_XLSX)
  @ApiOperation({
    summary: 'Exportar el reporte de asistencia a Excel',
    description:
      'Descarga un .xlsx con una hoja de resumen y una hoja por alumno con su registro día por día, del mismo periodo que la consulta.',
  })
  @ApiOkResponse({ description: 'Archivo .xlsx', schema: { type: 'string', format: 'binary' } })
  @ApiBadRequestResponse({
    description:
      'periodoId inválido, ajeno al año activo (PERIODO_INVALIDO) o sin periodos iniciados (PERIODO_SIN_INICIAR)',
  })
  async exportarExcel(
    @CurrentUser('id') cuentaId: string,
    @Query() filtro: ConsultarReporteDto,
  ): Promise<StreamableFile> {
    const { reporte, detalle } = await this.reporte.prepararExcel(cuentaId, filtro.periodoId);
    const libro = armarLibroReporte(reporte, detalle);
    return new StreamableFile(await escribirLibroExcel(libro), {
      type: TIPO_XLSX,
      disposition: `attachment; filename="${libro.nombreArchivo}"`,
    });
  }
}
