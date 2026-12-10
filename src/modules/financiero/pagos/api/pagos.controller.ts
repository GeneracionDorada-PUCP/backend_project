import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { Rol } from '../../../../common/constants/roles.constants.js';
import { CurrentUser } from '../../../../common/decorators/current-user.decorator.js';
import { Roles } from '../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../common/guards/roles.guard.js';
import type { UsuarioAutenticado } from '../../../../common/types/usuario-autenticado.js';
import { Auditar } from '../../../auditoria/api/auditar.decorator.js';
import { PagosService } from '../aplicacion/pagos.service.js';
import { ComprobantePagoEntity } from '../dominio/comprobante-pago.entity.js';
import { ConfirmacionPagoEntity } from '../dominio/confirmacion-pago.entity.js';
import { SesionPagoEntity } from '../dominio/sesion-pago.entity.js';
import { RegistrarPagoManualDto } from './dto/registrar-pago-manual.dto.js';
import { SesionPagoParamDto } from './dto/sesion-pago-param.dto.js';

/**
 * @description Pago en línea por la pasarela de pagos (AD-H06, AD-H09) y consulta del
 * comprobante digital. El webhook es público porque lo llama la pasarela; se protege
 * verificando la firma de cada petición.
 */
@ApiTags('pagos')
@Controller('pagos')
export class PagosController {
  constructor(private readonly pagosService: PagosService) {}

  @Post('cobros/:obligacionId/sesion')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.APODERADO)
  @ApiBearerAuth()
  @Auditar('INICIAR_PAGO', 'obligacion_pago')
  @ApiOperation({
    summary: 'Iniciar el pago en línea de un cobro (AD-H06, AD-H09)',
    description:
      'Devuelve la URL de la pasarela segura con el monto final a pagar. El derecho de ' +
      'matrícula se paga cuando el colegio aprobó la ficha; las pensiones y actividades, ' +
      'cuando el estudiante ya está matriculado.',
  })
  @ApiResponse({ status: 201, type: SesionPagoEntity })
  @ApiResponse({ status: 404, description: 'Cobro no encontrado o de otra familia' })
  @ApiResponse({ status: 422, description: 'El cobro ya se pagó o aún no se puede pagar' })
  @ApiUnauthorizedResponse({ description: 'No autenticado' })
  iniciarPago(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('obligacionId', ParseUUIDPipe) obligacionId: string,
  ): Promise<SesionPagoEntity> {
    return this.pagosService.iniciarPago(usuario, obligacionId);
  }

  @Post('cobros/:obligacionId/pago-manual')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.ADMINISTRADOR, Rol.DIRECTOR)
  @ApiBearerAuth()
  @Auditar('REGISTRAR_PAGO_MANUAL', 'obligacion_pago')
  @ApiOperation({
    summary: 'Registrar el pago de una cuota hecho en el colegio',
    description:
      'Para pagos en efectivo, por transferencia o depósito. Emite el comprobante y, si es el ' +
      'derecho de matrícula, deja al estudiante matriculado.',
  })
  @ApiResponse({ status: 201, type: ComprobantePagoEntity })
  @ApiResponse({ status: 404, description: 'Cobro no encontrado' })
  @ApiResponse({ status: 422, description: 'El cobro ya se pagó o aún no se puede pagar' })
  registrarPagoManual(
    @Param('obligacionId', ParseUUIDPipe) obligacionId: string,
    @Body() dto: RegistrarPagoManualDto,
  ): Promise<ComprobantePagoEntity> {
    return this.pagosService.registrarPagoManual(obligacionId, dto.medioPago, dto.numeroOperacion);
  }

  @Get('sesiones/:sesionId/confirmacion')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.APODERADO)
  @ApiBearerAuth()
  @Auditar('CONFIRMAR_PAGO', 'pago_transaccion')
  @ApiOperation({
    summary: 'Confirmar el pago al volver de la pasarela y obtener el comprobante',
  })
  @ApiResponse({ status: 200, type: ConfirmacionPagoEntity })
  confirmarPago(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param() params: SesionPagoParamDto,
  ): Promise<ConfirmacionPagoEntity> {
    return this.pagosService.confirmarPago(usuario, params.sesionId);
  }

  @Get('comprobantes/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Rol.APODERADO, Rol.ADMINISTRADOR, Rol.DIRECTOR)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar un comprobante de pago digital' })
  @ApiResponse({ status: 200, type: ComprobantePagoEntity })
  @ApiResponse({ status: 404, description: 'Comprobante no encontrado' })
  obtenerComprobante(
    @CurrentUser() usuario: UsuarioAutenticado,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ComprobantePagoEntity> {
    return this.pagosService.obtenerComprobante(usuario, id);
  }

  @Post('webhook/stripe')
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  async recibirWebhook(
    @Req() solicitud: RawBodyRequest<Request>,
    @Headers('stripe-signature') firma: string | undefined,
  ): Promise<{ recibido: boolean }> {
    await this.pagosService.procesarWebhook(solicitud.rawBody, firma);
    return { recibido: true };
  }
}
