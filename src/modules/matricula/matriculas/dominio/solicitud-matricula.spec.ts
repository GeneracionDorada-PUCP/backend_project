import { compararFicha, DatosFichaSolicitud, normalizarPropuesta } from './solicitud-matricula.js';

const ficha: DatosFichaSolicitud = {
  domicilioFamiliar: 'Jr. Las Palmeras 124 - San Borja',
  telefonoContacto: '914555890',
  contactoEmergencia: {
    nombreCompleto: 'Sofía López',
    parentesco: 'MADRE',
    dni: '41234567',
    telefono: '912345678',
  },
  tallaCm: 160,
  pesoKg: 52,
  grupoSanguineo: 'O+',
  alergias: null,
  condicionesMedicas: null,
  seguroMedico: 'EsSalud',
  exoneracionReligion: false,
  exoneracionEducacionFisica: false,
};

describe('compararFicha', () => {
  it('marca solo los campos que la familia cambió', () => {
    const propuesta = {
      ...ficha,
      domicilioFamiliar: 'Av. Los Olivos 450 - Surco',
      alergias: 'Penicilina',
      exoneracionEducacionFisica: true,
    };
    const modificados = compararFicha(ficha, propuesta)
      .filter((c) => c.modificado)
      .map((c) => c.clave);
    expect(modificados).toEqual(['domicilioFamiliar', 'alergias', 'exoneracionEducacionFisica']);
  });

  it('ignora diferencias de mayúsculas y espacios', () => {
    const propuesta = { ...ficha, seguroMedico: '  essalud ' };
    expect(compararFicha(ficha, propuesta).some((c) => c.modificado)).toBe(false);
  });

  it('en un estudiante nuevo no marca cambios', () => {
    const campos = compararFicha(null, ficha);
    expect(campos.some((c) => c.modificado)).toBe(false);
    expect(campos.find((c) => c.clave === 'domicilioFamiliar')?.propuesto).toBe(
      ficha.domicilioFamiliar,
    );
  });
});

describe('normalizarPropuesta', () => {
  it('recorta textos, vacía los textos en blanco y conserva el grupo sanguíneo verificado', () => {
    const resultado = normalizarPropuesta(
      { ...ficha, domicilioFamiliar: '  Av. Sol 1  ', alergias: '   ', grupoSanguineo: 'A-' },
      ficha,
    );
    expect(resultado.domicilioFamiliar).toBe('Av. Sol 1');
    expect(resultado.alergias).toBeNull();
    expect(resultado.grupoSanguineo).toBe('O+');
  });

  it('acepta el grupo sanguíneo de un estudiante nuevo en mayúsculas', () => {
    expect(normalizarPropuesta({ ...ficha, grupoSanguineo: 'ab+' }, null).grupoSanguineo).toBe(
      'AB+',
    );
  });
});
