import {
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import {
  CierreGeneralService,
  type VerificacionCierreGeneral,
} from '../aplicacion/cierre-general.service.js';

/**
 * Cierre general de un bimestre, acción exclusiva del Director (A5).
 *
 * @author Sergio Ingunza (A4/A5)
 * @since 2026-11-03
 */
@ApiTags('cierre-general')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('cierre-general/periodos')
export class CierreGeneralController {
  constructor(private readonly service: CierreGeneralService) {}

  @Post(':periodoAcademicoId/abrir')
  @HttpCode(200)
  @ApiOperation({ summary: 'Abrir el siguiente periodo sin cambiar las fechas configuradas' })
  abrir(
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.service.abrir(periodoAcademicoId, usuario.id);
  }

  @Get(':periodoAcademicoId')
  @ApiOperation({ summary: 'Verificar qué cursos impiden cerrar un bimestre' })
  @ApiParam({ name: 'periodoAcademicoId', description: 'ID del periodo académico' })
  verificar(
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @Query('seccionGradoAnioId', new ParseUUIDPipe({ optional: true }))
    seccionGradoAnioId?: string,
  ): Promise<VerificacionCierreGeneral> {
    return this.service.verificar(periodoAcademicoId, seccionGradoAnioId);
  }

  @Post(':periodoAcademicoId/cerrar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cerrar un bimestre si todos sus cursos requeridos están finalizados' })
  @ApiParam({ name: 'periodoAcademicoId', description: 'ID del periodo académico' })
  cerrar(
    @Param('periodoAcademicoId', ParseUUIDPipe) periodoAcademicoId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<VerificacionCierreGeneral> {
    return this.service.cerrar(periodoAcademicoId, usuario.id);
  }
}
