import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { AutenticacionService } from '../aplicacion/autenticacion.service.js';
import { LoginDto } from './dto/login.dto.js';
import type {
  LoginResponse,
  UsuarioAutenticado,
} from '../dominio/autenticacion.types.js';
import { JwtAuthGuard } from '../infraestructura/jwt-auth.guard.js';
import { CurrentUser } from './decorators/current-user.decorator.js';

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
  login(@Body() dto: LoginDto): Promise<LoginResponse> {
    return this.autenticacionService.login(dto.correoAcceso, dto.contrasena);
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
  me(@CurrentUser() user: UsuarioAutenticado): Promise<UsuarioAutenticado> {
    return this.autenticacionService.me(user.id);
  }
}
