import { Module } from '@nestjs/common';
import { AutenticacionModule } from '../../autenticacion/autenticacion.module.js';
import { BuscarVinculosService } from './aplicacion/buscar-vinculos.service.js';
import { EditarVinculosService } from './aplicacion/editar-vinculos.service.js';
import { RepositorioVinculos } from './dominio/puertos/repositorio-vinculos.js';
import { RepositorioVinculosPrisma } from './infraestructura/repositorio-vinculos.prisma.js';

/**
 * @description Submódulo interno de vínculos entre estudiantes y apoderados (TR-H09): búsqueda de personas para
 * vincular, reemplazo de los vínculos desde cualquiera de los dos lados y las reglas de mínimo. No tiene rutas
 * propias: las exponen los recursos de estudiantes y apoderados. Importa Autenticación para dar cuenta a los
 * apoderados nuevos.
 */
@Module({
  imports: [AutenticacionModule],
  providers: [
    BuscarVinculosService,
    EditarVinculosService,
    { provide: RepositorioVinculos, useClass: RepositorioVinculosPrisma },
  ],
  exports: [BuscarVinculosService, EditarVinculosService, RepositorioVinculos],
})
export class VinculosModule {}
