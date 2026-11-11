import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ExoneracionesService } from '../aplicacion/exoneraciones.service.js';
import { CoberturaExoneracionDto } from './dto/cobertura-exoneracion.dto.js';
import { CrearExoneracionDto } from './dto/crear-exoneracion.dto.js';

@ApiTags('exoneraciones')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
@Controller('exoneraciones')
export class ExoneracionesController {
  constructor(private readonly service: ExoneracionesService) {}

  @Post()
  @Auditar('CREAR_SOLICITUD_EXONERACION', 'exoneracion')
  @ApiOperation({ summary: 'Crear una solicitud de exoneración en estado PENDIENTE' })
  crear(@Body() dto: CrearExoneracionDto, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.service.crearSolicitud(dto, usuario.id);
  }

  @Get('matricula/:matriculaId')
  @ApiOperation({ summary: 'Listar solicitudes y autorizaciones de una matrícula' })
  listar(@Param('matriculaId', ParseUUIDPipe) matriculaId: string) {
    return this.service.listarPorMatricula(matriculaId);
  }

  @Get('cobertura')
  @ApiOperation({ summary: 'Verificar cobertura administrativa de una exoneración' })
  cobertura(@Query() dto: CoberturaExoneracionDto) {
    return this.service.verificarCoberturaExoneracion(
      dto.matriculaId,
      dto.entregableId,
      dto.periodoAcademicoId,
    );
  }

  @Patch(':id/autorizar')
  @Auditar('AUTORIZAR_EXONERACION', 'exoneracion')
  autorizar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.service.autorizar(id, usuario.id);
  }

  @Patch(':id/rechazar')
  @Auditar('RECHAZAR_EXONERACION', 'exoneracion')
  rechazar(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.rechazar(id);
  }

  @Patch(':id/revocar')
  @Auditar('REVOCAR_EXONERACION', 'exoneracion')
  revocar(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.service.revocar(id, usuario.id);
  }
}
