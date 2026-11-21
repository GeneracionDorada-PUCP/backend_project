import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { LibretaNotasService } from '../aplicacion/libreta-notas.service.js';
import type {
  AnioLibreta,
  EstudianteLibreta,
  LibretaNotasRespuesta,
} from '../dominio/libreta-notas.types.js';
import { EstudiantesLibretaQueryDto } from './dto/estudiantes-libreta-query.dto.js';

/**
 * Consulta de la libreta de notas (AC-H07). El rol habilita la ruta y el servicio restringe las
 * matrículas y el detalle según quién consulta.
 *
 * @author Sergio Ingunza (A4/A5)
 * @since 2026-11-03
 */
@ApiTags('libreta-notas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DOCENTE, Rol.TUTOR, Rol.APODERADO, Rol.ADMINISTRADOR, Rol.DIRECTOR)
@Controller('libreta-notas')
export class LibretaNotasController {
  constructor(private readonly service: LibretaNotasService) {}

  @Get('anios')
  @ApiOperation({ summary: 'Listar los años escolares con libretas accesibles' })
  listarAnios(@CurrentUser() usuario: UsuarioAutenticado): Promise<AnioLibreta[]> {
    return this.service.listarAnios(usuario);
  }

  @Get('estudiantes')
  @ApiOperation({ summary: 'Listar los estudiantes accesibles de un año escolar' })
  listarEstudiantes(
    @Query() query: EstudiantesLibretaQueryDto,
    @CurrentUser() usuario: UsuarioAutenticado,
  ): Promise<EstudianteLibreta[]> {
    return this.service.listarEstudiantes(
      usuario,
      query.anioEscolarId,
      query.asignacionCursoId,
      query.seccionGradoAnioId,
    );
  }

  @Get('secciones')
  @ApiOperation({ summary: 'Listar las secciones accesibles de un año escolar' })
  listarSecciones(
    @Query('anioEscolarId', ParseUUIDPipe) anioEscolarId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.service.listarSecciones(usuario, anioEscolarId);
  }

  @Get('matriculas/:matriculaId')
  @ApiOperation({ summary: 'Consultar la libreta de una matrícula accesible' })
  @ApiParam({ name: 'matriculaId', description: 'ID de la matrícula' })
  consultar(
    @Param('matriculaId', ParseUUIDPipe) matriculaId: string,
    @CurrentUser() usuario: UsuarioAutenticado,
    @Query('asignacionCursoId', new ParseUUIDPipe({ optional: true })) asignacionCursoId?: string,
  ): Promise<LibretaNotasRespuesta> {
    return this.service.consultar(usuario, matriculaId, asignacionCursoId);
  }
}
