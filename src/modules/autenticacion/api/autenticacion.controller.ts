import { Body, Controller, Get, HttpCode, HttpStatus, Ip, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AutenticacionService } from '../aplicacion/autenticacion.service.js';
import { LoginDto } from './dto/login.dto.js';
import { GenerarCredencialesApoderadoDto } from './dto/generar-credenciales-apoderado.dto.js';
import { GenerarCredencialesPersonaDto } from './dto/generar-credenciales-persona.dto.js';
import { CambiarPasswordInicialDto } from './dto/cambiar-password-inicial.dto.js';
import { CambiarContrasenaDto } from './dto/cambiar-contrasena.dto.js';
import { Auditar } from '../../auditoria/api/auditar.decorator.js';
import type {
  CambioContrasenaResponse,
  CredencialesApoderadoResponse,
  CredencialesPersonaResponse,
  LoginResponse,
  UsuarioAutenticado,
} from '../dominio/autenticacion.types.js';
import { JwtAuthGuard } from '../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../common/guards/roles.guard.js';
import { CurrentUser } from '../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../common/decorators/roles.decorator.js';
import { Rol } from '../../../common/constants/roles.constants.js';

@ApiTags('autenticacion')
@Controller('auth')
export class AutenticacionController {
  constructor(private readonly autenticacionService: AutenticacionService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Iniciar sesión con correo y contraseña' })
  @ApiResponse({
    status: 200,
    description: 'Login exitoso. Retorna access_token y datos del usuario',
  })
  @ApiResponse({ status: 400, description: 'Datos de entrada inválidos' })
  @ApiResponse({
    status: 401,
    description: 'Credenciales incorrectas, cuenta no activa o bloqueada',
  })
  login(@Body() dto: LoginDto, @Ip() ip: string): Promise<LoginResponse> {
    return this.autenticacionService.login(dto.correoAcceso, dto.contrasena, ip);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener información del usuario autenticado' })
  @ApiResponse({
    status: 200,
    description: 'Datos del usuario autenticado obtenidos correctamente',
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado, token ausente, inválido o expirado',
  })
  me(@CurrentUser() user: UsuarioAutenticado): UsuarioAutenticado {
    // La estrategia JWT ya validó la cuenta en esta petición: se devuelve ese usuario sin volver a
    // consultar la base. El identificador y las fechas del token son internos y no se exponen.
    const { sesion: _sesion, ...usuario } = user;
    return usuario;
  }

  /**
   * Cierre de sesión.
   * NOTA DE DISEÑO (TR-H07): JWT es un mecanismo de autenticación stateless.
   * Para este MVP, el logout efectivo ocurre en el cliente al descartar y eliminar
   * el access_token almacenado (en localStorage, cookies o memoria).
   * En el backend se implementa y protege este endpoint como contrato formal de API.
   * La invalidación activa mediante lista negra de tokens (token blacklist)
   * queda programada para el Sprint 2 junto con el ciclo de vida completo de sesiones.
   */
  /**
   * Extiende la sesión una sola vez, cuando la persona acepta el aviso de sesión por vencer.
   */
  @Post('extender-sesion')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Extender la sesión una vez, con un token nuevo' })
  @ApiResponse({ status: 200, description: 'Token nuevo con la misma duración' })
  @ApiResponse({ status: 401, description: 'No autenticado, token ausente o vencido' })
  @ApiResponse({
    status: 409,
    description: 'La sesión ya se extendió el máximo de veces: hay que iniciar sesión de nuevo',
  })
  extenderSesion(
    @CurrentUser() user: UsuarioAutenticado,
    @Ip() ip: string,
  ): { access_token: string } {
    return this.autenticacionService.extenderSesion(user, ip);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Cerrar sesión (invalidación del lado del cliente)' })
  @ApiResponse({
    status: 200,
    description: 'Sesión cerrada correctamente',
    schema: {
      type: 'object',
      properties: {
        message: {
          type: 'string',
          example: 'Sesión cerrada correctamente',
        },
      },
    },
  })
  @ApiResponse({
    status: 401,
    description: 'No autenticado, token ausente o inválido',
  })
  logout(@CurrentUser() user: UsuarioAutenticado, @Ip() ip: string): { message: string } {
    return this.autenticacionService.cerrarSesion(user.id, ip, user.sesion);
  }

  /**
   * Generación de credenciales para apoderados (TR-H10).
   * Restringido a roles con facultades de administración escolar (Director, Administrador).
   */
  @Post('credenciales-apoderado')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Generar credenciales de acceso para un apoderado',
    description:
      'Crea una cuenta de acceso para un apoderado existente, asigna el rol Apoderado y envía las credenciales por correo electrónico.',
  })
  @ApiResponse({
    status: 201,
    description: 'Credenciales generadas exitosamente y enviadas por correo',
    schema: {
      type: 'object',
      properties: {
        mensaje: {
          type: 'string',
          example:
            'Credenciales generadas y enviadas exitosamente al correo apoderado.perez@correo.com',
        },
        correoAcceso: {
          type: 'string',
          example: 'apoderado.perez@correo.com',
        },
        cuentaUsuarioId: {
          type: 'string',
          example: '123e4567-e89b-12d3-a456-426614174000',
        },
      },
    },
  })
  @ApiResponse({ status: 400, description: 'Persona no es apoderado' })
  @ApiResponse({
    status: 401,
    description: 'No autenticado o token inválido',
  })
  @ApiResponse({
    status: 403,
    description: 'Sin permisos (solo Director y Administrador)',
  })
  @ApiResponse({ status: 404, description: 'Persona no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'Persona ya tiene cuenta o correo en uso',
  })
  async generarCredenciales(
    @Body() dto: GenerarCredencialesApoderadoDto,
  ): Promise<CredencialesApoderadoResponse> {
    return this.autenticacionService.generarCredencialesApoderado(dto);
  }

  /**
   * Generación de credenciales para un docente o un apoderado (el DTO solo admite esos dos roles).
   * Restringido a roles con facultades de administración escolar (Director, Administrador).
   */
  @Post('credenciales-persona')
  @HttpCode(HttpStatus.CREATED)
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.DIRECTOR, Rol.ADMINISTRADOR)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Generar credenciales de acceso para una persona',
    description: 'Crea cuenta en estado PENDIENTE, clave temporal y envía correo de bienvenida.',
  })
  @ApiResponse({
    status: 201,
    description: 'Credenciales generadas exitosamente',
  })
  @ApiResponse({ status: 400, description: 'Datos inválidos' })
  @ApiResponse({ status: 404, description: 'Persona no encontrada' })
  @ApiResponse({
    status: 409,
    description: 'La persona ya tiene cuenta o el correo ya está en uso',
  })
  async generarCredencialesPersona(
    @Body() dto: GenerarCredencialesPersonaDto,
  ): Promise<CredencialesPersonaResponse> {
    return this.autenticacionService.generarCredencialesPersona({
      personaId: dto.personaId,
      correoAcceso: dto.correoAcceso,
      rolNombre: dto.rol,
      nombresPersona: dto.nombrePersona,
    });
  }

  /**
   * Cambio obligatorio de contraseña en el primer acceso (TR-H08).
   * Activa la cuenta de usuario de PENDIENTE a ACTIVA.
   */
  @Post('cambiar-password-inicial')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Establecer la contraseña definitiva en el primer acceso',
    description:
      'Permite a un usuario con estado PENDIENTE cambiar su clave temporal y activar su cuenta.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Contraseña actualizada y cuenta activada. Devuelve un token nuevo que reemplaza al de la sesión',
  })
  @ApiResponse({
    status: 400,
    description:
      'Contraseña no cumple requisitos, es igual a la temporal o la cuenta ya no está pendiente',
  })
  @ApiResponse({ status: 401, description: 'No autenticado o cuenta no válida' })
  async cambiarPasswordInicial(
    @CurrentUser() user: UsuarioAutenticado,
    @Body() dto: CambiarPasswordInicialDto,
  ): Promise<CambioContrasenaResponse> {
    return this.autenticacionService.cambiarPasswordInicial(user.id, dto.nuevaContrasena);
  }

  /**
   * Cambio de contraseña con la sesión iniciada (TR-H16). Exige la contraseña actual y cierra las demás
   * sesiones de la cuenta. Una contraseña actual incorrecta responde 400 y no 401, porque el cliente trata
   * un 401 como sesión inválida y la cerraría.
   */
  @Post('cambiar-contrasena')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @Auditar('CAMBIAR_CONTRASENA', 'cuenta_usuario', {
    entidadId: (solicitud) => (solicitud.user as UsuarioAutenticado | undefined)?.id,
  })
  @ApiOperation({
    summary: 'Cambiar la contraseña con la sesión iniciada',
    description:
      'Exige la contraseña actual y una nueva que cumpla la política. Cierra las demás sesiones de la cuenta y devuelve un token nuevo para la sesión en curso. La contraseña actual incorrecta suma un intento fallido y puede bloquear la cuenta.',
  })
  @ApiResponse({
    status: 200,
    description: 'Contraseña cambiada. Devuelve un token nuevo que reemplaza al de la sesión',
  })
  @ApiResponse({
    status: 400,
    description:
      'Contraseña actual incorrecta, nueva igual a la actual, política incumplida o cuenta pendiente de su contraseña inicial',
  })
  @ApiResponse({ status: 401, description: 'No autenticado o cuenta no válida' })
  async cambiarContrasena(
    @CurrentUser() user: UsuarioAutenticado,
    @Body() dto: CambiarContrasenaDto,
    @Ip() ip: string,
  ): Promise<CambioContrasenaResponse> {
    return this.autenticacionService.cambiarContrasena(user.id, dto, ip);
  }
}
