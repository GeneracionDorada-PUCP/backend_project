import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { LibretaNotasService } from '../aplicacion/libreta-notas.service.js';

@ApiTags('libreta-notas')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Rol.DOCENTE, Rol.APODERADO, Rol.ADMINISTRADOR, Rol.TUTOR, Rol.DIRECTOR)
@Controller('libreta-notas')
export class LibretaNotasController {
  constructor(private readonly service: LibretaNotasService) {}

  @Get('anios')
  @ApiOperation({ summary: 'Listar años escolares accesibles para consulta de libreta' })
  listarAnios(@CurrentUser() usuario: UsuarioAutenticado) {
    return this.service.listarAnios(usuario);
  }

  @Get('cursos')
  @ApiOperation({ summary: 'Listar cursos y secciones accesibles en un año escolar' })
  listarCursos(@Query('anioEscolarId', new ParseUUIDPipe()) anioEscolarId: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.service.listarCursos(anioEscolarId, usuario);
  }

  @Get('estudiantes')
  @ApiOperation({ summary: 'Listar estudiantes matriculados accesibles en un año escolar' })
  listarEstudiantes(
    @Query('anioEscolarId', new ParseUUIDPipe()) anioEscolarId: string,
    @Query('asignacionCursoId', new ParseUUIDPipe({ optional: true })) asignacionCursoId: string | undefined,
    @CurrentUser() usuario: UsuarioAutenticado,
  ) {
    return this.service.listarEstudiantes(anioEscolarId, usuario, asignacionCursoId);
  }

  @Get(':anioEscolarId/estudiantes/:matriculaId')
  @ApiOperation({ summary: 'Consultar calificaciones y entregables de una matrícula accesible' })
  consultar(@Param('anioEscolarId', ParseUUIDPipe) anioEscolarId: string, @Param('matriculaId', ParseUUIDPipe) matriculaId: string, @CurrentUser() usuario: UsuarioAutenticado) {
    return this.service.consultar(anioEscolarId, matriculaId, usuario);
  }
}
