import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { NivelesLogroService } from '../aplicacion/niveles-logro.service.js';
import { NivelLogroEntity } from '../dominio/nivel-logro.entity.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';

@ApiTags('nivel-logro')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('nivel-logro')
export class NivelesLogroController {
  constructor(private readonly nivelesLogroService: NivelesLogroService) {}

  @Get()
  @ApiOperation({ summary: 'Listar los niveles de logro oficiales (AD, A, B, C)' })
  @ApiResponse({
    status: 200,
    description: 'Catálogo de niveles de logro',
    type: [NivelLogroEntity],
  })
  findAll(): Promise<NivelLogroEntity[]> {
    return this.nivelesLogroService.findAll();
  }
}
