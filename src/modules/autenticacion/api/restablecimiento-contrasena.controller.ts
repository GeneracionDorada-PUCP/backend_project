import { Body, Controller, HttpCode, HttpStatus, Ip, Post, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import {
  LIMITE_RESTABLECIMIENTOS_POR_IP,
  LIMITE_SOLICITUDES_POR_IP,
  MENSAJE_SOLICITUD_ENLACE,
  VENTANA_LIMITE_POR_IP_MS,
} from '../autenticacion.constants.js';
import { RestablecimientoContrasenaService } from '../aplicacion/restablecimiento-contrasena.service.js';
import { RecuperarContrasenaDto } from './dto/recuperar-contrasena.dto.js';
import { RestablecerContrasenaDto } from './dto/restablecer-contrasena.dto.js';
import { ValidarEnlaceDto } from './dto/validar-enlace.dto.js';

/**
 * @description Recuperación de la contraseña desde el login (TR-H15). Los tres endpoints son públicos: la
 * persona no tiene sesión. Cada uno limita las peticiones por IP, y la solicitud responde siempre lo mismo.
 */
@ApiTags('autenticacion')
@Controller('auth')
export class RestablecimientoContrasenaController {
  constructor(private readonly servicio: RestablecimientoContrasenaService) {}

  @Post('recuperar-contrasena')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: LIMITE_SOLICITUDES_POR_IP, ttl: VENTANA_LIMITE_POR_IP_MS } })
  @ApiOperation({
    summary: 'Pedir el enlace para restablecer la contraseña',
    description:
      'Responde siempre lo mismo, exista o no la cuenta. Si la cuenta existe y está habilitada, envía al correo un enlace de un solo uso y de vigencia limitada.',
  })
  @ApiResponse({ status: 200, description: 'Solicitud recibida' })
  @ApiResponse({ status: 400, description: 'Correo con formato inválido' })
  @ApiResponse({ status: 429, description: 'Demasiadas solicitudes desde esta IP' })
  async recuperar(
    @Body() dto: RecuperarContrasenaDto,
    @Ip() ip: string,
  ): Promise<{ mensaje: string }> {
    await this.servicio.solicitar(dto.correoAcceso, ip);
    return { mensaje: MENSAJE_SOLICITUD_ENLACE };
  }

  @Post('restablecer-contrasena/validar')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: LIMITE_RESTABLECIMIENTOS_POR_IP, ttl: VENTANA_LIMITE_POR_IP_MS } })
  @ApiOperation({
    summary: 'Comprobar que el enlace de restablecimiento sirve',
    description:
      'No consume el enlace: permite avisar antes de que la persona escriba su contraseña.',
  })
  @ApiResponse({ status: 200, description: 'El campo valido indica si el enlace sirve' })
  @ApiResponse({ status: 429, description: 'Demasiadas solicitudes desde esta IP' })
  async validar(@Body() dto: ValidarEnlaceDto): Promise<{ valido: boolean }> {
    return { valido: await this.servicio.validar(dto.token) };
  }

  @Post('restablecer-contrasena')
  @HttpCode(HttpStatus.OK)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: LIMITE_RESTABLECIMIENTOS_POR_IP, ttl: VENTANA_LIMITE_POR_IP_MS } })
  @ApiOperation({
    summary: 'Definir la contraseña nueva con el enlace de restablecimiento',
    description:
      'Consume el enlace, cierra las demás sesiones de la cuenta y deja la contraseña nueva. Una cuenta pendiente queda activa.',
  })
  @ApiResponse({ status: 200, description: 'Contraseña cambiada' })
  @ApiResponse({
    status: 400,
    description: 'Enlace vencido, ya usado o inválido, o contraseña que incumple la política',
  })
  @ApiResponse({ status: 429, description: 'Demasiadas solicitudes desde esta IP' })
  async restablecer(
    @Body() dto: RestablecerContrasenaDto,
    @Ip() ip: string,
  ): Promise<{ mensaje: string }> {
    await this.servicio.restablecer(dto.token, dto.nuevaContrasena, ip);
    return { mensaje: 'Contraseña cambiada correctamente' };
  }
}
