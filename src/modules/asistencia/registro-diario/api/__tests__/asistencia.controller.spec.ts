import 'reflect-metadata';
import { GUARDS_METADATA } from '@nestjs/common/constants.js';
import { describe, expect, it } from 'vitest';
import { Rol } from '../../../../../common/constants/roles.constants.js';
import { ROLES_KEY } from '../../../../../common/decorators/roles.decorator.js';
import { JwtAuthGuard } from '../../../../../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../../../../../common/guards/roles.guard.js';
import type { MetadatosAuditoria } from '../../../../auditoria/api/auditar.decorator.js';
import { AUDITAR_KEY } from '../../../../auditoria/auditoria.constants.js';
import { AsistenciaController } from '../asistencia.controller.js';

function auditoriaDe(metodo: 'registrarHoy' | 'corregirHoy'): MetadatosAuditoria | undefined {
  const { value } = Object.getOwnPropertyDescriptor(AsistenciaController.prototype, metodo)!;
  return Reflect.getMetadata(AUDITAR_KEY, value as object);
}

describe('AsistenciaController (metadatos)', () => {
  it('exige sesión y el rol Tutor en todo el controlador', () => {
    expect(Reflect.getMetadata(GUARDS_METADATA, AsistenciaController)).toEqual([
      JwtAuthGuard,
      RolesGuard,
    ]);
    expect(Reflect.getMetadata(ROLES_KEY, AsistenciaController)).toEqual([Rol.TUTOR]);
  });

  const SECCION_ID = '89353a62-77d5-4149-a735-03c4315eb02f';
  const RESPUESTA = { seccion: { id: SECCION_ID }, alumnos: [] };

  it.each([
    ['registrarHoy', 'REGISTRAR_ASISTENCIA_DIARIA'],
    ['corregirHoy', 'MODIFICAR_ASISTENCIA_DIARIA'],
  ] as const)(
    'audita %s sobre la sección, cuyo id sale de la respuesta porque la ruta no lo trae',
    (metodo, accion) => {
      const auditoria = auditoriaDe(metodo);

      expect(auditoria).toMatchObject({ accion, entidad: 'seccion_grado_anio' });
      expect(auditoria?.entidadId?.({} as never, RESPUESTA)).toBe(SECCION_ID);
    },
  );
});
