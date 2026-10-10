import { Module } from '@nestjs/common';

/**
 * @description Módulo de Auditoría (TR-H05). Registrará las acciones sobre datos críticos y
 * ofrecerá a los demás módulos únicamente operaciones de registro, nunca de modificación ni borrado.
 * Por ahora solo reserva el lugar del módulo en la estructura.
 */
@Module({})
export class AuditoriaModule {}
