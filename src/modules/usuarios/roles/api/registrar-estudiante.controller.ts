import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ErrorApiRespuesta } from '../../../horarios/armado-horarios/api/respuestas/error-api.respuesta.js';
import {
  RegistrarEstudianteService,
  type EstudianteRegistrado,
} from '../aplicacion/registrar-estudiante.service.js';
import { RegistrarEstudianteDto } from './dto/registrar-estudiante.dto.js';
import { EstudianteRegistradoRespuesta } from './respuestas/estudiante-registrado.respuesta.js';

/**
 * @description Alta de un estudiante con sus apoderados desde «Registrar persona» (TR-H09). El estudiante
 * no tiene cuenta ni matrícula. Solo el Administrador registra.
 */
@ApiTags('Usuarios · Roles')
@ApiBearerAuth()
@ApiUnauthorizedResponse({
  description: 'No autenticado o token inválido',
  type: ErrorApiRespuesta,
})
@ApiForbiddenResponse({
  description: 'El rol del usuario no permite esta operación',
  type: ErrorApiRespuesta,
})
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('usuarios/estudiantes')
export class RegistrarEstudianteController {
  constructor(private readonly registrarEstudiante: RegistrarEstudianteService) {}

  @Post()
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('REGISTRAR_ESTUDIANTE', 'estudiante', {
    entidadId: (_, respuesta) => (respuesta as { estudianteId?: string }).estudianteId,
  })
  @ApiOperation({
    summary: 'Registrar un estudiante con sus apoderados',
    description:
      'Crea la persona y el estudiante (código EST-{dni}, sin cuenta de acceso ni matrícula) y lo vincula con de uno a seis apoderados, existentes o nuevos, con su parentesco y un solo principal. Cada apoderado nuevo recibe su perfil y una cuenta PENDIENTE con contraseña temporal por correo. Todo se escribe en una sola transacción; si la cuenta de un apoderado nuevo falla, el alta se conserva y su correo viene en cuentasPendientes. Rol: Administrador.',
  })
  @ApiCreatedResponse({ type: EstudianteRegistradoRespuesta })
  @ApiBadRequestResponse({
    description:
      'Cuerpo inválido, sin apoderados, sin un único principal o con apoderados, DNI o correos repetidos',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description: 'Un DNI o un correo de acceso ya están en uso',
    type: ErrorApiRespuesta,
  })
  @ApiUnprocessableEntityResponse({
    description: 'Un apoderado existente no existe o está dado de baja',
    type: ErrorApiRespuesta,
  })
  registrar(@Body() cuerpo: RegistrarEstudianteDto): Promise<EstudianteRegistrado> {
    return this.registrarEstudiante.registrar({
      estudiante: cuerpo.estudiante,
      apoderados: cuerpo.apoderados,
    });
  }
}
