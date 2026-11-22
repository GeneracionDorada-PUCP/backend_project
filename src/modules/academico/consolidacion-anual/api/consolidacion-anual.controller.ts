import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { ConsolidacionAnualService } from '../aplicacion/consolidacion-anual.service.js';

@ApiTags('consolidacion-anual')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DIRECTOR)
@Controller('consolidacion-anual')
export class ConsolidacionAnualController {
  constructor(private readonly service: ConsolidacionAnualService) {}

  @Get(':anioEscolarId')
  @ApiOperation({ summary: 'Previsualizar la consolidación anual' })
  previsualizar(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
    @Query('seccionGradoAnioId', new ParseUUIDPipe({ optional: true })) seccionGradoAnioId?: string,
  ) {
    return this.service.previsualizar(anioEscolarId, { seccionGradoAnioId });
  }

  @Post(':anioEscolarId/consolidar')
  @ApiOperation({ summary: 'Consolidar las notas anuales después del cierre del último periodo' })
  consolidar(
    @Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.service.consolidar(anioEscolarId, usuario.id);
  }
}
