import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { PromocionService } from '../aplicacion/promocion.service.js';
import { DecidirPromocionDto } from './dto/decidir-promocion.dto.js';
import { ListarPromocionDto } from './dto/listar-promocion.dto.js';

@ApiTags('promocion-academica')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('promocion-academica')
export class PromocionController {
  constructor(private readonly promocion: PromocionService) {}

  @Get('anios')
  @ApiOperation({ summary: 'Listar años escolares disponibles para promoción' })
  anios() { return this.promocion.anios(); }

  @Get('secciones')
  @ApiOperation({ summary: 'Listar secciones de un año escolar' })
  secciones(@Query('anioEscolarId', ParseUUIDPipe) anioEscolarId: string) {
    return this.promocion.secciones(anioEscolarId);
  }

  @Get()
  @ApiOperation({ summary: 'Listar y determinar la situación académica de la nómina' })
  listar(@Query() query: ListarPromocionDto) {
    return this.promocion.listar(query.anioEscolarId, query.seccionGradoAnioId, query.busqueda);
  }

  @Get('matriculas/:matriculaId')
  consultar(@Param('matriculaId', ParseUUIDPipe) matriculaId: string) {
    return this.promocion.consultar(matriculaId);
  }

  @Post('matriculas/:matriculaId/calcular')
  calcular(@Param('matriculaId', ParseUUIDPipe) matriculaId: string) {
    return this.promocion.calcular(matriculaId);
  }

  @Post('matriculas/:matriculaId/decidir')
  @ApiOperation({ summary: 'Decidir si el estudiante pasa de año o determinar según competencias' })
  decidir(
    @Param('matriculaId', ParseUUIDPipe) matriculaId: string,
    @Body() dto?: DecidirPromocionDto,
  ) {
    return this.promocion.decidir(matriculaId, dto?.decision);
  }
}
