export const TARGET_YEAR = 2026;

export const TARGET_SECTIONS = [
  { key: '5A', grado: '5', nombre: 'A', tutor: 'nayane@colegio.edu.pe' },
  { key: '5B', grado: '5', nombre: 'B', tutor: 'test.tutor@colegio.edu.pe' },
  { key: '4A', grado: '4', nombre: 'A', tutor: 'test.docente2@colegio.edu.pe' },
];

export const TARGET_STUDENTS = {
  hijo1Apoderado: 'test.apoderado@colegio.edu.pe',
  hijo2Apoderado: 'test.apoderado@colegio.edu.pe',
  hijo1Balvare: 'balvare89@gmail.com',
  hijo2Balvare: 'balvare89@gmail.com',
  hijo3Balvare: 'balvare89@gmail.com',
  hijo1Flores: 'flores@colegio.edu.pe',
  hijo2Flores: 'flores@colegio.edu.pe',
  hijo3Apoderado: 'test.apoderado@colegio.edu.pe',
  hijo4Apoderado: 'test.apoderado@colegio.edu.pe',
  hijo5Apoderado: 'test.apoderado@colegio.edu.pe',
};

// Debe completarse con códigos reales antes de aplicar el seed. No se infiere por orden o nombre.
export const TARGET_STUDENT_CODES = {
  hijo1Apoderado: 'QA26-AP1',
  hijo2Apoderado: 'QA26-AP2',
  hijo3Apoderado: 'QA26-AP3',
  hijo4Apoderado: 'QA26-AP4',
  hijo5Apoderado: 'QA26-AP5',
  hijo1Balvare: 'QA26-BAL1',
  hijo2Balvare: 'QA26-BAL2',
  hijo3Balvare: 'QA26-BAL3',
  hijo1Flores: 'QA26-FLO1',
  hijo2Flores: 'QA26-FLO2',
};

export const TARGET_STUDENT_SECTIONS = {
  hijo1Apoderado: '5A', hijo2Apoderado: '5A', hijo3Apoderado: '5B', hijo4Apoderado: '4A', hijo5Apoderado: '4A',
  hijo1Balvare: '5A', hijo2Balvare: '5B', hijo3Balvare: '4A',
  hijo1Flores: '5A', hijo2Flores: '5B',
};

export const COURSES = {
  '5A': [
    ['Física', 'nayane@colegio.edu.pe'],
    ['Educación Física', 'test.docente2@colegio.edu.pe'],
    ['Biología', 'test.tutor@colegio.edu.pe'],
    ['Cálculo', 'test.docente@colegio.edu.pe'],
    ['Química', 'test.docente@colegio.edu.pe'],
  ],
  '5B': [
    ['Física', 'nayane@colegio.edu.pe'],
    ['Educación Física', 'test.docente2@colegio.edu.pe'],
    ['Biología', 'test.tutor@colegio.edu.pe'],
    ['Cálculo', 'test.docente@colegio.edu.pe'],
    ['Química', 'test.docente@colegio.edu.pe'],
  ],
  '4A': [
    ['Robótica', 'nayane@colegio.edu.pe'],
    ['Educación Física', 'test.docente2@colegio.edu.pe'],
    ['Biología', 'test.tutor@colegio.edu.pe'],
    ['Estadística', 'test.tutor@colegio.edu.pe'],
    ['Trigonometría', 'test.docente@colegio.edu.pe'],
  ],
};

export const EXONERATIONS = [
  { student: 'hijo2Balvare', course: 'Educación Física' },
  { student: 'hijo5Apoderado', course: 'Educación Física' },
];

export function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function fullName(persona) {
  return [persona.nombres, persona.apellido_paterno, persona.apellido_materno]
    .filter(Boolean)
    .join(' ');
}
