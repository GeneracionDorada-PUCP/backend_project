import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { agruparEsquemasPorEtiqueta, ordenarEsquemasPorGrupos } from './agrupar-esquemas.js';
import { crearScriptAgrupacion } from './crear-script-agrupacion.js';

/**
 * Publica la documentación de la API en `/docs`: arma el documento OpenAPI, agrupa sus esquemas
 * bajo la etiqueta de los endpoints que los usan y agrega el script que los muestra plegables.
 */
export function configurarSwagger(app: INestApplication): void {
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
}
