import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiForbiddenResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { CobrosAdicionalesService } from '../aplicacion/cobros-adicionales.service.js';
import {
  CandidatoCobroEntity,
  CobroAdicionalEntity,
  DetalleCobroAdicionalEntity,
} from '../dominio/cobro-adicional.entity.js';
import { CreateCobroAdicionalDto } from './dto/create-cobro-adicional.dto.js';
import { FilterCandidatosCobroDto } from './dto/filter-candidatos-cobro.dto.js';
import { FilterCobrosAdicionalesDto } from './dto/filter-cobros-adicionales.dto.js';

/**
 * @author Equipo Administración
 * @date 2026-11-16
 * @description Cobros adicionales por actividades (AD-H11). Solo los usan el Director y el
 * Administrador; el apoderado paga estos cobros desde "Pagos y pensiones".
 */
@ApiTags('cobros-adicionales')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'No autenticado o token inválido' })
@ApiForbiddenResponse({ description: 'Solo Director y Administrador' })
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
@Controller('cobros-adicionales')
export class CobrosAdicionalesController {
  constructor(private readonly cobrosService: CobrosAdicionalesService) {}

  @Get()
  @ApiOperation({ summary: 'Cobros adicionales del año con cuántos alumnos pagaron' })
  @ApiResponse({ status: 200, type: [CobroAdicionalEntity] })
  listar(@Query() filtro: FilterCobrosAdicionalesDto): Promise<CobroAdicionalEntity[]> {
    return this.cobrosService.listar(filtro.anioEscolarId);
  }

  @Get('candidatos')
  @ApiOperation({ summary: 'Alumnos con matrícula confirmada en las secciones elegidas' })
  @ApiResponse({ status: 200, type: [CandidatoCobroEntity] })
  listarCandidatos(@Query() filtro: FilterCandidatosCobroDto): Promise<CandidatoCobroEntity[]> {
    return this.cobrosService.listarCandidatos(filtro.anioEscolarId, filtro.seccionIds);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Detalle del cobro: alumnos que pagaron y que no' })
  @ApiResponse({ status: 200, type: DetalleCobroAdicionalEntity })
  @ApiResponse({ status: 404, description: 'Cobro no encontrado' })
  obtener(@Param('id', ParseUUIDPipe) id: string): Promise<DetalleCobroAdicionalEntity> {
    return this.cobrosService.obtener(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @Auditar('PUBLICAR_COBRO_ADICIONAL', 'cobro_extracurricular')
  @ApiOperation({
    summary: 'Registrar y publicar un cobro adicional',
    description:
      'Genera una obligación de pago por cada alumno seleccionado; los apoderados la ven en ' +
      '"Pagos y pensiones". Al vencer sin pago, el alumno queda como no participante (sin mora).',
  })
  @ApiResponse({ status: 201, type: DetalleCobroAdicionalEntity })
  @ApiResponse({ status: 400, description: 'Datos del formulario inválidos' })
  @ApiResponse({ status: 422, description: 'Fechas inválidas, año cerrado o sin alumnos' })
  crear(@Body() dto: CreateCobroAdicionalDto): Promise<DetalleCobroAdicionalEntity> {
    return this.cobrosService.crear(dto);
  }
}
