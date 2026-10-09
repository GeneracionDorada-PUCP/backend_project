import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { AutenticacionService } from '../aplicacion/autenticacion.service.js';
import { LoginDto } from './dto/login.dto.js';
import { LoginResponse } from '../dominio/autenticacion.types.js';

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
}
