import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { LoggerService } from './common/logger/logger.service.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new LoggerService(),
  });

  app.setGlobalPrefix('api', {
    exclude: [{ path: 'docs', method: RequestMethod.ALL }],
  });

  const config = new DocumentBuilder()
    .setTitle('Peticiones Colegio')
    .setDescription('Colegio API description')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const documentFactory = () => SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, documentFactory);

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
