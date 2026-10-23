import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { RequestMethod, ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { LoggerService } from './common/logger/logger.service.js';
import {
  agruparEsquemasPorEtiqueta,
  ordenarEsquemasPorGrupos,
} from './common/swagger/agrupar-esquemas.js';
import { crearScriptAgrupacion } from './common/swagger/crear-script-agrupacion.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new LoggerService(),
    // Conserva el cuerpo crudo para verificar la firma de los webhooks de Stripe (AD-H06)
    rawBody: true,
  });

  app.setGlobalPrefix('api', {
    exclude: [{ path: 'docs', method: RequestMethod.ALL }],
  });

  const config = new DocumentBuilder()
    .setTitle('API del Sistema de Gestión Escolar')
    .setDescription(
      'API REST del colegio de secundaria. Para probar los endpoints, inicie sesión en POST /api/auth/login y pegue el access_token en el botón Authorize. Los errores de negocio incluyen un codigo estable y, cuando aplica, un detalle del conflicto.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  const documento = SwaggerModule.createDocument(app, config);
  const gruposDeEsquemas = agruparEsquemasPorEtiqueta(documento);
  if (documento.components?.schemas) {
    documento.components.schemas = ordenarEsquemasPorGrupos(
      documento.components.schemas,
      gruposDeEsquemas,
    );
  }
  SwaggerModule.setup('docs', app, documento, {
    swaggerOptions: { tagsSorter: 'alpha', docExpansion: 'none', filter: true },
    customJsStr: crearScriptAgrupacion(gruposDeEsquemas),
  });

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
