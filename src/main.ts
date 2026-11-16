import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { LoggerService } from './common/logger/logger.service.js';
import { configurarSwagger } from './common/swagger/configurar-swagger.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    logger: new LoggerService(),
    // Conserva el cuerpo crudo para verificar la firma de los webhooks de Stripe (AD-H06)
    rawBody: true,
  });

  app.setGlobalPrefix('api', {
    exclude: [{ path: 'docs', method: RequestMethod.ALL }],
  });

  configurarSwagger(app);

  app.useGlobalPipes(
    new ValidationPipe({
      transform: true, // Habilita la conversión automática de tipos
      whitelist: true,
    }),
  );
  await app.listen(process.env.PORT ?? 3000);

  /* console.log("La aplicación se ha arrancado");
    console.error("La aplicación no se ha arrancado");
    console.warn("La aplicación se ha arrancado pero con warnings"); */
}
await bootstrap();
