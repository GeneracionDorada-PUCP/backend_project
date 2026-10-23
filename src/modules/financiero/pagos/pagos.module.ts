import { Module } from '@nestjs/common';
import { MatriculaModule } from '../../matricula/matricula.module.js';
import { PagosController } from './api/pagos.controller.js';
import { PagosService } from './aplicacion/pagos.service.js';
import { PasarelaPagos } from './dominio/pasarela-pagos.js';
import { PasarelaStripe } from './infraestructura/pasarela-stripe.js';

/**
 * @description Submódulo de pagos: pago del derecho de matrícula con Stripe (AD-H06)
 */
@Module({
  imports: [MatriculaModule],
  controllers: [PagosController],
  providers: [PagosService, { provide: PasarelaPagos, useClass: PasarelaStripe }],
  exports: [PagosService],
})
export class PagosModule {}
