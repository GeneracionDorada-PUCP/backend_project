import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MailService } from './mail.service.js';
import { LoggerService } from '../logger/logger.service.js';

/**
 * @fileoverview Módulo transversal para el servicio de envío de correos.
 * @author Claudia Fernanda Chauca Polanco / Generación Dorada
 * @date 25/10/2026
 * @description Exporta MailService para su uso en módulos de aplicación.
 */
@Global()
@Module({
  imports: [ConfigModule],
  providers: [MailService, LoggerService],
  exports: [MailService],
})
export class MailModule {}
