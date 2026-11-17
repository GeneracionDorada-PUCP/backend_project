import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { ReportePagosService } from '../aplicacion/reporte-pagos.service.js';
import {
  AnioFinancieroEntity,
  DetalleFinancieroEstudianteEntity,
  ReportePagosEntity,
} from '../dominio/reporte-pagos.entity.js';
import { TIPO_MIME_XLSX } from '../reporte-pagos.constants.js';
import { FilterReportePagosDto } from './dto/filter-reporte-pagos.dto.js';

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Reporte de pagos de pensiones y actividades (AD-H12) para el Director y el
 * Administrador: consulta con filtros, detalle financiero por estudiante y exportación a Excel.
 */
@ApiTags('reporte-pagos')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({ description: 'Solo Director y Administrador' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
@Controller('reporte-pagos')
export class ReportePagosController {
  constructor(private readonly reporteService: ReportePagosService) {}

  @Get()
  @ApiOperation({ summary: 'Montos recaudados, pendientes, vencidos y mora por estudiante' })
  @ApiResponse({ status: 200, type: ReportePagosEntity })
  generar(@Query() filtro: FilterReportePagosDto): Promise<ReportePagosEntity> {
    return this.reporteService.generar(filtro);
  }

  @Get('anios')
  @ApiOperation({ summary: 'Años escolares que se pueden consultar' })
  @ApiResponse({ status: 200, type: [AnioFinancieroEntity] })
  listarAnios(): Promise<AnioFinancieroEntity[]> {
    return this.reporteService.listarAnios();
  }

  @Get('exportar')
  @ApiProduces(TIPO_MIME_XLSX)
  @ApiOperation({ summary: 'Exportar el reporte a Excel con los filtros seleccionados' })
  async exportar(@Query() filtro: FilterReportePagosDto): Promise<StreamableFile> {
    const { archivo, nombre } = await this.reporteService.exportar(filtro);
    return new StreamableFile(archivo, {
      type: TIPO_MIME_XLSX,
      disposition: `attachment; filename="${nombre}"`,
    });
  }

  @Get('matriculas/:matriculaId')
  @ApiOperation({ summary: 'Detalle financiero de un estudiante en el año' })
  @ApiResponse({ status: 200, type: DetalleFinancieroEstudianteEntity })
  @ApiResponse({ status: 404, description: 'Matrícula no encontrada' })
  obtenerDetalle(
    @Param('matriculaId', ParseUUIDPipe) matriculaId: string,
  ): Promise<DetalleFinancieroEstudianteEntity> {
    return this.reporteService.obtenerDetalle(matriculaId);
  }
}
