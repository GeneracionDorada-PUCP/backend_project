import { Body, Controller, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { ErrorApiRespuesta } from '../../../horarios/armado-horarios/api/respuestas/error-api.respuesta.js';
import { ActualizarPersonaService } from '../aplicacion/actualizar-persona.service.js';
import type { DatosFichaPersona } from '../dominio/puertos/repositorio-roles.js';
import { ActualizarPersonaDto } from './dto/actualizar-persona.dto.js';
import { FichaPersonaRespuesta } from './respuestas/ficha-persona.respuesta.js';

/**
 * @description Edición de los datos personales de una persona sin perfil (TR-H09). Comparte la ruta
 * `usuarios/personas` con el alta y la gestión de roles, pero va en su propio controlador para no mezclar
 * responsabilidades. Solo el Administrador edita.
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
@Controller('usuarios/personas')
export class PersonasDatosController {
  constructor(private readonly actualizarPersona: ActualizarPersonaService) {}

  @Patch(':personaId')
  @Roles(Rol.ADMINISTRADOR)
  @Auditar('MODIFICAR_PERSONA', 'persona')
  @ApiOperation({
    summary: 'Editar los datos de una persona sin perfil',
    description:
      'Actualiza solo los datos enviados: nombres, apellidos, DNI, fecha de nacimiento, género, teléfono y dirección. Puede cambiar el DNI (8 dígitos; 409 si lo tiene otra persona vigente) y el correo de acceso (cambia a la vez el usuario de inicio de sesión y el correo de contacto; 409 si ya es de otra persona o cuenta). Solo se permite en personas sin perfil vigente de docente, estudiante o apoderado; esas se editan desde su pestaña. Devuelve la ficha actualizada. Rol: Administrador.',
  })
  @ApiParam({ name: 'personaId', description: 'Identificador de la persona (UUID)' })
  @ApiOkResponse({ description: 'Ficha actualizada', type: FichaPersonaRespuesta })
  @ApiBadRequestResponse({
    description: 'Cuerpo vacío o inválido',
    type: ErrorApiRespuesta,
  })
  @ApiNotFoundResponse({
    description: 'La persona no existe o está eliminada',
    type: ErrorApiRespuesta,
  })
  @ApiConflictResponse({
    description:
      'La persona tiene un perfil vigente de docente, estudiante o apoderado, o el DNI o el correo de acceso ya son de otra persona',
    type: ErrorApiRespuesta,
  })
  actualizar(
    @Param('personaId', ParseUUIDPipe) personaId: string,
    @Body() cuerpo: ActualizarPersonaDto,
  ): Promise<DatosFichaPersona> {
    return this.actualizarPersona.actualizar(personaId, cuerpo);
  }
}
