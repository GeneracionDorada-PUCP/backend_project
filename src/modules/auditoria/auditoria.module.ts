import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditoriaInterceptor } from './api/auditoria.interceptor.js';
import { AuditoriaService } from './aplicacion/auditoria.service.js';
import { RepositorioAuditoria } from './dominio/repositorio-auditoria.js';
import { RepositorioAuditoriaPrisma } from './infraestructura/repositorio-auditoria.prisma.js';

/**
 * @description Módulo de Auditoría (TR-H05). Registra las acciones sobre datos críticos y ofrece
 * a los demás módulos únicamente operaciones de registro, nunca de modificación ni borrado.
 *
 * Los módulos que necesiten registrar un evento importan este módulo e inyectan
 * `AuditoriaService`. Los endpoints se auditan con el decorador `@Auditar()`, sin importar nada.
 */
@Module({
  providers: [
    AuditoriaService,
    { provide: RepositorioAuditoria, useClass: RepositorioAuditoriaPrisma },
    { provide: APP_INTERCEPTOR, useClass: AuditoriaInterceptor },
  ],
  exports: [AuditoriaService],
})
export class AuditoriaModule {}
