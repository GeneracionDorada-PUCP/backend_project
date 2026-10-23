import { parentesco } from '@prisma/client';
import { TipoSolicitudMatricula } from './estado-proceso.js';

/**
 * @description Persona a la que se llama en una emergencia (no necesita ser apoderado)
 */
export interface ContactoEmergencia {
  nombreCompleto: string;
  parentesco: parentesco;
  dni: string;
  telefono: string;
}

/**
 * @description Datos complementarios que la familia revisa y actualiza al iniciar la matrícula
 * (pantalla "Verificación y actualización de datos"). Los datos básicos del estudiante (nombres,
 * DNI) no se modifican aquí: se corrigen en Secretaría con la partida de nacimiento.
 */
export interface DatosFichaSolicitud {
  domicilioFamiliar: string;
  telefonoContacto: string;
  contactoEmergencia: ContactoEmergencia;
  tallaCm: number | null;
  pesoKg: number | null;
  grupoSanguineo: string | null;
  alergias: string | null;
  condicionesMedicas: string | null;
  seguroMedico: string | null;
  exoneracionReligion: boolean;
  exoneracionEducacionFisica: boolean;
}

/**
 * @description Solicitud de matrícula que envía la familia y que revisa el administrador
 */
export interface SolicitudMatricula {
  matriculaId: string;
  tipo: TipoSolicitudMatricula;
  gradoDestinoId: string;
  gradoDestinoNombre: string;
  /** Matrícula del año anterior (solo continuidad). */
  matriculaOrigenId: string | null;
  /** Datos vigentes antes del envío; null si el estudiante es nuevo. */
  anterior: DatosFichaSolicitud | null;
  /** Datos que propone la familia; se aplican a la ficha cuando el administrador aprueba. */
  propuesta: DatosFichaSolicitud;
  /** Nombre guardado del certificado médico que sustenta la exoneración de Educación Física. */
  certificadoEducacionFisica: string | null;
  /** Documentos de admisión adjuntados (DNI, partida, certificado de estudios). */
  documentos: string[];
  enviadoPor: string;
  cuentaUsuarioId: string;
  fechaEnvio: Date;
}

/**
 * @description Decisión del administrador sobre una solicitud
 */
export interface DecisionSolicitud {
  matriculaId: string;
  tipo: 'APROBADA' | 'OBSERVADA';
  /** Motivo de la devolución (solo OBSERVADA). */
  observacion: string | null;
  /** Datos aplicados a la ficha (solo APROBADA). */
  datosAplicados: DatosFichaSolicitud | null;
  cuentaUsuarioId: string;
  fecha: Date;
}

/**
 * @description Grupo de la pantalla de revisión al que pertenece un campo
 */
export type GrupoCampo = 'COMPLEMENTARIOS' | 'EMERGENCIA' | 'SALUD' | 'EXONERACIONES';

type ValorCampo = string | number | boolean | null;

/**
 * @description Campo de la ficha con su valor anterior, el propuesto por la familia y si cambió
 */
export interface CampoComparado {
  clave: string;
  grupo: GrupoCampo;
  etiqueta: string;
  anterior: ValorCampo;
  propuesto: ValorCampo;
  modificado: boolean;
}

interface DefinicionCampo {
  clave: string;
  grupo: GrupoCampo;
  etiqueta: string;
  leer: (datos: DatosFichaSolicitud) => ValorCampo;
}

/** Campos de la ficha en el orden en que se muestran en la revisión */
const CAMPOS: DefinicionCampo[] = [
  {
    clave: 'domicilioFamiliar',
    grupo: 'COMPLEMENTARIOS',
    etiqueta: 'Domicilio familiar',
    leer: (d) => d.domicilioFamiliar,
  },
  {
    clave: 'telefonoContacto',
    grupo: 'COMPLEMENTARIOS',
    etiqueta: 'Teléfono principal de contacto',
    leer: (d) => d.telefonoContacto,
  },
  {
    clave: 'contactoEmergencia.nombreCompleto',
    grupo: 'EMERGENCIA',
    etiqueta: 'Nombre completo',
    leer: (d) => d.contactoEmergencia.nombreCompleto,
  },
  {
    clave: 'contactoEmergencia.parentesco',
    grupo: 'EMERGENCIA',
    etiqueta: 'Parentesco',
    leer: (d) => d.contactoEmergencia.parentesco,
  },
  {
    clave: 'contactoEmergencia.dni',
    grupo: 'EMERGENCIA',
    etiqueta: 'DNI',
    leer: (d) => d.contactoEmergencia.dni,
  },
  {
    clave: 'contactoEmergencia.telefono',
    grupo: 'EMERGENCIA',
    etiqueta: 'Teléfono de emergencia',
    leer: (d) => d.contactoEmergencia.telefono,
  },
  { clave: 'tallaCm', grupo: 'SALUD', etiqueta: 'Talla (cm)', leer: (d) => d.tallaCm },
  { clave: 'pesoKg', grupo: 'SALUD', etiqueta: 'Peso (kg)', leer: (d) => d.pesoKg },
  {
    clave: 'grupoSanguineo',
    grupo: 'SALUD',
    etiqueta: 'Grupo sanguíneo',
    leer: (d) => d.grupoSanguineo,
  },
  {
    clave: 'alergias',
    grupo: 'SALUD',
    etiqueta: 'Alergias a fármacos o alimentos',
    leer: (d) => d.alergias,
  },
  {
    clave: 'condicionesMedicas',
    grupo: 'SALUD',
    etiqueta: 'Condiciones médicas preexistentes',
    leer: (d) => d.condicionesMedicas,
  },
  {
    clave: 'seguroMedico',
    grupo: 'SALUD',
    etiqueta: 'Seguro médico',
    leer: (d) => d.seguroMedico,
  },
  {
    clave: 'exoneracionReligion',
    grupo: 'EXONERACIONES',
    etiqueta: 'Educación Religiosa',
    leer: (d) => d.exoneracionReligion,
  },
  {
    clave: 'exoneracionEducacionFisica',
    grupo: 'EXONERACIONES',
    etiqueta: 'Educación Física',
    leer: (d) => d.exoneracionEducacionFisica,
  },
];

function normalizar(valor: ValorCampo | undefined): string {
  if (valor === null || valor === undefined) {
    return '';
  }
  return String(valor).trim().toLocaleLowerCase('es');
}

/**
 * Compara los datos vigentes con los propuestos por la familia para marcar en la revisión qué
 * campos fueron modificados. Si el estudiante es nuevo (sin datos anteriores), ningún campo se
 * marca como modificado: todo es información nueva.
 *
 * @param anterior datos vigentes, o null si el estudiante es nuevo
 * @param propuesta datos enviados por la familia
 * @returns los campos de la ficha en el orden de la pantalla de revisión
 */
export function compararFicha(
  anterior: DatosFichaSolicitud | null,
  propuesta: DatosFichaSolicitud,
): CampoComparado[] {
  return CAMPOS.map((campo) => {
    const valorAnterior = anterior ? campo.leer(anterior) : null;
    const valorPropuesto = campo.leer(propuesta);
    return {
      clave: campo.clave,
      grupo: campo.grupo,
      etiqueta: campo.etiqueta,
      anterior: valorAnterior ?? null,
      propuesto: valorPropuesto ?? null,
      modificado: anterior !== null && normalizar(valorAnterior) !== normalizar(valorPropuesto),
    };
  });
}

/**
 * Normaliza los datos enviados por la familia: recorta textos, convierte los textos vacíos en
 * null y conserva el grupo sanguíneo ya verificado por el colegio (la familia no lo cambia).
 *
 * @param propuesta datos recibidos
 * @param anterior datos vigentes, o null si el estudiante es nuevo
 */
export function normalizarPropuesta(
  propuesta: DatosFichaSolicitud,
  anterior: DatosFichaSolicitud | null,
): DatosFichaSolicitud {
  const texto = (valor: string | null | undefined): string | null => {
    const limpio = valor?.trim() ?? '';
    return limpio === '' ? null : limpio;
  };

  return {
    domicilioFamiliar: propuesta.domicilioFamiliar.trim(),
    telefonoContacto: propuesta.telefonoContacto.trim(),
    contactoEmergencia: {
      nombreCompleto: propuesta.contactoEmergencia.nombreCompleto.trim(),
      parentesco: propuesta.contactoEmergencia.parentesco,
      dni: propuesta.contactoEmergencia.dni.trim(),
      telefono: propuesta.contactoEmergencia.telefono.trim(),
    },
    tallaCm: propuesta.tallaCm ?? null,
    pesoKg: propuesta.pesoKg ?? null,
    grupoSanguineo:
      anterior?.grupoSanguineo ?? texto(propuesta.grupoSanguineo)?.toUpperCase() ?? null,
    alergias: texto(propuesta.alergias),
    condicionesMedicas: texto(propuesta.condicionesMedicas),
    seguroMedico: texto(propuesta.seguroMedico),
    exoneracionReligion: propuesta.exoneracionReligion,
    exoneracionEducacionFisica: propuesta.exoneracionEducacionFisica,
  };
}
