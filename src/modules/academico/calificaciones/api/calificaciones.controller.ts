import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { CurrentUser, type UsuarioAutenticado } from '../../../../common/decorators/current-user.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CalificacionesService } from '../aplicacion/calificaciones.service.js';
import { GuardarCalificacionesDto } from './dto/guardar-calificaciones.dto.js';

@ApiTags('calificaciones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DOCENTE)
@Controller('calificaciones')
export class CalificacionesController {
  constructor(private readonly service: CalificacionesService) {}
  @Get('docente/entregables') @ApiOperation({ summary: 'Listar entregables hoja asignados al docente' })
  listar(@CurrentUser() usuario: UsuarioAutenticado) { return this.service.listar(usuario.id); }
  @Get('entregable/:id') @ApiOperation({ summary: 'Obtener estudiantes y resultados de un entregable hoja' })
  obtener(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) { return this.service.obtener(id, usuario.id); }
  @Put('entregable/:id') @ApiOperation({ summary: 'Registrar o modificar resultados de una sección' })
  guardar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GuardarCalificacionesDto, @CurrentUser() usuario: UsuarioAutenticado) { return this.service.guardar(id, usuario.id, dto); }
}
