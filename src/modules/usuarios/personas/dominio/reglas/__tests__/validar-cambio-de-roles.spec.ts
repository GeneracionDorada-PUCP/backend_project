/**
 * @description Pruebas de las reglas puras de asignación de roles: qué cambios de roles se rechazan,
 * qué advertencias de Director se emiten y qué opciones puede editar la ventana de roles.
 */
import { describe, expect, it } from 'vitest';
import { Rol } from '../../../../../../common/constants/roles.constants.js';
import { CodigoAdvertencia, MotivoRechazo, type ContextoRoles } from '../../tipos/roles.types.js';
import {
  advertenciasDeDirector,
  calcularOpciones,
  validarCambioDeRoles,
} from '../validar-cambio-de-roles.js';

/** Docente con cuenta, otro administrador existe y hay un director en la institución. */
function contexto(cambios: Partial<ContextoRoles> = {}): ContextoRoles {
  return {
    actorEsLaPersona: false,
    rolesActuales: [Rol.DOCENTE],
    tienePerfilDocente: true,
    tienePerfilApoderado: false,
    tienePerfilEstudiante: false,
    esTutorVigente: false,
    estudiantesSoloConEsteApoderado: 0,
    clasesAsignadasVigentes: 0,
    administradoresActivosOtros: 1,
    directoresActivosOtros: 1,
    ...cambios,
  };
}

describe('validarCambioDeRoles', () => {
  it('CA-01: asigna Administrador a un docente y conserva Docente, sin rechazos ni advertencias', () => {
    const resultado = validarCambioDeRoles([Rol.DOCENTE, Rol.ADMINISTRADOR], contexto());

    expect(resultado.roles).toEqual([Rol.DOCENTE, Rol.ADMINISTRADOR]);
    expect(resultado.rechazos).toEqual([]);
    expect(resultado.advertencias).toEqual([]);
  });

  it('CA-02: solicitar Director habiendo otro director advierte VARIOS_DIRECTORES sin rechazar', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE, Rol.DIRECTOR],
      contexto({ directoresActivosOtros: 1 }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.advertencias).toEqual([CodigoAdvertencia.VARIOS_DIRECTORES]);
  });

  it('CA-03: quitar Director a quien es el único advierte SIN_DIRECTOR sin rechazar', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.DIRECTOR], directoresActivosOtros: 0 }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.advertencias).toEqual([CodigoAdvertencia.SIN_DIRECTOR]);
  });

  it('CA-04: quien se quita Administrador a sí mismo recibe AUTOQUITAR_ADMINISTRADOR', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.ADMINISTRADOR], actorEsLaPersona: true }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.AUTOQUITAR_ADMINISTRADOR },
    ]);
  });

  it('CA-05: quitar Administrador sin otros administradores rechaza ULTIMO_ADMINISTRADOR', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.ADMINISTRADOR], administradoresActivosOtros: 0 }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.ULTIMO_ADMINISTRADOR },
    ]);
  });

  it('CA-05: quitar Administrador habiendo otro administrador lo permite', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.ADMINISTRADOR], administradoresActivosOtros: 1 }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.DOCENTE]);
  });

  it('CA-06: quitar Docente a quien tiene tutoría vigente rechaza DOCENTE_ES_TUTOR', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR], esTutorVigente: true }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_ES_TUTOR },
    ]);
  });

  it('CA-06: solicitar Tutor a quien no lo tiene rechaza TUTOR_GESTIONADO_POR_TUTORIA', () => {
    const resultado = validarCambioDeRoles([Rol.DOCENTE, Rol.TUTOR], contexto());

    expect(resultado.rechazos).toEqual([
      { rol: Rol.TUTOR, motivo: MotivoRechazo.TUTOR_GESTIONADO_POR_TUTORIA },
    ]);
  });

  it('CA-06: un pedido que no menciona Tutor lo conserva en roles', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE, Rol.ADMINISTRADOR],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR] }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.DOCENTE, Rol.ADMINISTRADOR, Rol.TUTOR]);
  });

  it('CA-06: solicitar Tutor a quien ya lo tiene se ignora sin rechazo ni duplicado', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE, Rol.TUTOR],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR] }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.DOCENTE, Rol.TUTOR]);
  });

  it('CA-07: con perfil de estudiante cualquier rol gestionable solicitado rechaza ESTUDIANTE_EXCLUSIVO', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR, Rol.DIRECTOR],
      contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: true }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO },
      { rol: Rol.DIRECTOR, motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO },
    ]);
  });

  it('CA-07: una cuenta con rol Estudiante sin perfil vigente tampoco recibe roles administrativos', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ESTUDIANTE, Rol.ADMINISTRADOR],
      contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: false }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO },
    ]);
  });

  it('CA-07: solicitar Estudiante a quien no lo tiene rechaza ESTUDIANTE_EXCLUSIVO', () => {
    const resultado = validarCambioDeRoles([Rol.DOCENTE, Rol.ESTUDIANTE], contexto());

    expect(resultado.rechazos).toEqual([
      { rol: Rol.ESTUDIANTE, motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO },
    ]);
  });

  it('CA-07: un estudiante que no cambia nada conserva Estudiante sin rechazos', () => {
    const resultado = validarCambioDeRoles(
      [],
      contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: true }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.ESTUDIANTE]);
  });

  it('CA-17: solicitar Docente sin perfil vigente no rechaza y pide activar el perfil Docente', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR, Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.ADMINISTRADOR], tienePerfilDocente: false }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.perfilesAActivar).toEqual(['Docente']);
    expect(resultado.perfilesADarDeBaja).toEqual([]);
  });

  it('CA-17: solicitar Apoderado sin perfil vigente no rechaza y pide activar el perfil Apoderado', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE, Rol.APODERADO],
      contexto({ tienePerfilApoderado: false }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.DOCENTE, Rol.APODERADO]);
    expect(resultado.perfilesAActivar).toEqual(['Apoderado']);
  });

  it('CA-17: solicitar Docente con perfil vigente que aún no tiene el rol no pide activar nada', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR, Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.ADMINISTRADOR], tienePerfilDocente: true }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.perfilesAActivar).toEqual([]);
  });

  it('CA-17: conservar Docente con perfil vigente no activa ni da de baja perfiles', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE, Rol.ADMINISTRADOR],
      contexto({ tienePerfilDocente: true }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.perfilesAActivar).toEqual([]);
    expect(resultado.perfilesADarDeBaja).toEqual([]);
  });

  it('CA-18: quitar Docente con perfil vigente pide dar de baja el perfil Docente', () => {
    const resultado = validarCambioDeRoles([Rol.ADMINISTRADOR], contexto());

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.ADMINISTRADOR]);
    expect(resultado.perfilesADarDeBaja).toEqual(['Docente']);
  });

  it('CA-18: quitar Docente que es un rol suelto, sin perfil vigente, no rechaza ni da de baja nada', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR],
      contexto({ tienePerfilDocente: false, esTutorVigente: true, clasesAsignadasVigentes: 3 }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.perfilesADarDeBaja).toEqual([]);
  });

  it('CA-19: quitar Docente con clases asignadas vigentes rechaza DOCENTE_CON_CLASES_ASIGNADAS con la cantidad', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR],
      contexto({ clasesAsignadasVigentes: 3 }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.DOCENTE, motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS, cantidad: 3 },
    ]);
  });

  it('CA-19: un ex tutor con rol Tutor pero sin tutoría vigente puede quitarse Docente', () => {
    const resultado = validarCambioDeRoles(
      [Rol.ADMINISTRADOR],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR], esTutorVigente: false }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.roles).toEqual([Rol.ADMINISTRADOR, Rol.TUTOR]);
    expect(resultado.perfilesADarDeBaja).toEqual(['Docente']);
  });

  it('CA-20: quitar Apoderado único de estudiantes rechaza APODERADO_UNICO_DE_ESTUDIANTES con la cantidad', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({
        rolesActuales: [Rol.DOCENTE, Rol.APODERADO],
        tienePerfilApoderado: true,
        estudiantesSoloConEsteApoderado: 2,
      }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.APODERADO, motivo: MotivoRechazo.APODERADO_UNICO_DE_ESTUDIANTES, cantidad: 2 },
    ]);
  });

  it('CA-20: quitar Apoderado sin estudiantes que dependan solo de él lo permite y da de baja el perfil', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.APODERADO], tienePerfilApoderado: true }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.perfilesADarDeBaja).toEqual(['Apoderado']);
  });

  it('CA-20: quitar Apoderado sin perfil vigente no rechaza aunque figuren estudiantes', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DOCENTE],
      contexto({
        rolesActuales: [Rol.DOCENTE, Rol.APODERADO],
        tienePerfilApoderado: false,
        estudiantesSoloConEsteApoderado: 2,
      }),
    );

    expect(resultado.rechazos).toEqual([]);
    expect(resultado.perfilesADarDeBaja).toEqual([]);
  });

  it('CA-10: un pedido que deja roles vacío rechaza SIN_ROLES', () => {
    const resultado = validarCambioDeRoles([], contexto());

    expect(resultado.roles).toEqual([]);
    expect(resultado.rechazos).toEqual([{ rol: null, motivo: MotivoRechazo.SIN_ROLES }]);
  });

  it('ignora roles repetidos en el pedido', () => {
    const resultado = validarCambioDeRoles([Rol.DOCENTE, Rol.DOCENTE], contexto());

    expect(resultado.roles).toEqual([Rol.DOCENTE]);
  });

  it('CA-04, CA-06 y CA-07: junta los rechazos de varias reglas en una sola respuesta', () => {
    const resultado = validarCambioDeRoles(
      [Rol.DIRECTOR, Rol.TUTOR],
      contexto({
        rolesActuales: [Rol.ADMINISTRADOR],
        actorEsLaPersona: true,
        tienePerfilEstudiante: true,
      }),
    );

    expect(resultado.rechazos).toEqual([
      { rol: Rol.DIRECTOR, motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO },
      { rol: Rol.TUTOR, motivo: MotivoRechazo.TUTOR_GESTIONADO_POR_TUTORIA },
      { rol: Rol.ADMINISTRADOR, motivo: MotivoRechazo.AUTOQUITAR_ADMINISTRADOR },
    ]);
  });
});

describe('advertenciasDeDirector', () => {
  it('CA-03: ningún director en total advierte SIN_DIRECTOR', () => {
    expect(advertenciasDeDirector(0, false)).toEqual([CodigoAdvertencia.SIN_DIRECTOR]);
  });

  it('CA-02: más de un director en total advierte VARIOS_DIRECTORES', () => {
    expect(advertenciasDeDirector(1, true)).toEqual([CodigoAdvertencia.VARIOS_DIRECTORES]);
    expect(advertenciasDeDirector(2, false)).toEqual([CodigoAdvertencia.VARIOS_DIRECTORES]);
  });

  it('CA-01: exactamente un director en total no advierte', () => {
    expect(advertenciasDeDirector(1, false)).toEqual([]);
    expect(advertenciasDeDirector(0, true)).toEqual([]);
  });
});

describe('calcularOpciones', () => {
  it('CA-01: devuelve solo los cuatro roles gestionables en el orden de la ventana con su marca actual', () => {
    const opciones = calcularOpciones(contexto());

    expect(opciones.map((o) => o.rol)).toEqual([
      Rol.DIRECTOR,
      Rol.ADMINISTRADOR,
      Rol.DOCENTE,
      Rol.APODERADO,
    ]);
    expect(opciones.filter((o) => o.marcado).map((o) => o.rol)).toEqual([Rol.DOCENTE]);
  });

  it('CA-22: marca tienePerfil según el perfil vigente de Docente y Apoderado', () => {
    const opciones = calcularOpciones(
      contexto({ tienePerfilDocente: true, tienePerfilApoderado: false }),
    );

    expect(opciones.map((o) => [o.rol, o.tienePerfil])).toEqual([
      [Rol.DIRECTOR, false],
      [Rol.ADMINISTRADOR, false],
      [Rol.DOCENTE, true],
      [Rol.APODERADO, false],
    ]);
  });

  it('CA-04: Administrador marcado no es editable si quien edita es la misma persona', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.ADMINISTRADOR], actorEsLaPersona: true }),
    );

    expect(opciones.find((o) => o.rol === Rol.ADMINISTRADOR)).toMatchObject({
      marcado: true,
      editable: false,
      motivo: MotivoRechazo.AUTOQUITAR_ADMINISTRADOR,
    });
  });

  it('CA-05: Administrador marcado no es editable si es el último administrador', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.ADMINISTRADOR], administradoresActivosOtros: 0 }),
    );

    expect(opciones.find((o) => o.rol === Rol.ADMINISTRADOR)).toMatchObject({
      editable: false,
      motivo: MotivoRechazo.ULTIMO_ADMINISTRADOR,
    });
  });

  it('CA-05: Administrador marcado es editable si hay otro administrador', () => {
    const opciones = calcularOpciones(contexto({ rolesActuales: [Rol.ADMINISTRADOR] }));

    expect(opciones.find((o) => o.rol === Rol.ADMINISTRADOR)).toMatchObject({
      editable: true,
      motivo: null,
      cantidad: null,
    });
  });

  it('CA-06: Docente no es editable con DOCENTE_ES_TUTOR si la tutoría está vigente', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR], esTutorVigente: true }),
    );

    expect(opciones.find((o) => o.rol === Rol.DOCENTE)).toMatchObject({
      marcado: true,
      editable: false,
      motivo: MotivoRechazo.DOCENTE_ES_TUTOR,
    });
  });

  it('CA-19: Docente con clases vigentes no es editable y trae la cantidad', () => {
    const opciones = calcularOpciones(contexto({ clasesAsignadasVigentes: 3 }));

    expect(opciones.find((o) => o.rol === Rol.DOCENTE)).toMatchObject({
      editable: false,
      motivo: MotivoRechazo.DOCENTE_CON_CLASES_ASIGNADAS,
      cantidad: 3,
    });
  });

  it('CA-19: un ex tutor con rol Tutor y sin tutoría vigente puede cambiar Docente', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.DOCENTE, Rol.TUTOR], esTutorVigente: false }),
    );

    expect(opciones.find((o) => o.rol === Rol.DOCENTE)).toMatchObject({
      editable: true,
      motivo: null,
    });
  });

  it('CA-20: Apoderado único de estudiantes no es editable y trae la cantidad', () => {
    const opciones = calcularOpciones(
      contexto({
        rolesActuales: [Rol.APODERADO],
        tienePerfilApoderado: true,
        estudiantesSoloConEsteApoderado: 2,
      }),
    );

    expect(opciones.find((o) => o.rol === Rol.APODERADO)).toMatchObject({
      marcado: true,
      editable: false,
      motivo: MotivoRechazo.APODERADO_UNICO_DE_ESTUDIANTES,
      cantidad: 2,
    });
  });

  it('CA-20: Apoderado marcado sin perfil vigente es editable aunque figuren estudiantes', () => {
    const opciones = calcularOpciones(
      contexto({
        rolesActuales: [Rol.APODERADO],
        tienePerfilApoderado: false,
        estudiantesSoloConEsteApoderado: 2,
      }),
    );

    expect(opciones.find((o) => o.rol === Rol.APODERADO)).toMatchObject({
      editable: true,
      motivo: null,
      cantidad: null,
    });
  });

  it('CA-07: con rol Estudiante en la cuenta las cuatro opciones no son editables', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: true }),
    );

    expect(opciones).toHaveLength(4);
    for (const opcion of opciones) {
      expect(opcion).toMatchObject({
        editable: false,
        motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO,
      });
    }
  });

  it('CA-07: con rol Estudiante sin perfil vigente las cuatro opciones tampoco son editables', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.ESTUDIANTE], tienePerfilEstudiante: false }),
    );

    for (const opcion of opciones) {
      expect(opcion).toMatchObject({
        editable: false,
        motivo: MotivoRechazo.ESTUDIANTE_EXCLUSIVO,
      });
    }
  });

  it('CA-17: Docente y Apoderado sin perfil ni rol asignado son editables', () => {
    const opciones = calcularOpciones(
      contexto({ rolesActuales: [Rol.ADMINISTRADOR], tienePerfilDocente: false }),
    );

    for (const rol of [Rol.DOCENTE, Rol.APODERADO]) {
      expect(opciones.find((o) => o.rol === rol)).toMatchObject({
        marcado: false,
        tienePerfil: false,
        editable: true,
        motivo: null,
      });
    }
  });

  it('CA-01: Director y Docente son editables en el contexto base', () => {
    const opciones = calcularOpciones(contexto());

    for (const rol of [Rol.DIRECTOR, Rol.DOCENTE]) {
      expect(opciones.find((o) => o.rol === rol)).toMatchObject({ editable: true, motivo: null });
    }
  });
});
