const mongoose = require('mongoose');
const { verificarSesion, autorizarPerfiles } = require('./auth');

const MAX_BYTES = 512 * 1024;
const TIPOS = ['antirrabica', 'sextuple', 'triple_felina', 'desparasitacion'];
const perfilesSanitarios = autorizarPerfiles('veterinario', 'veterinario municipal', 'administrador de canil');

const Adjunto = new mongoose.Schema({
  mime: String,
  datos: Buffer
}, { _id: false });

const Evento = new mongoose.Schema({
  tipo: { type: String, enum: TIPOS },
  fecha: String,
  certificado: Adjunto
}, { _id: false });

const sanitario = new mongoose.Schema({
  rutVeterinario: String,
  origenFecha: { type: String, enum: ['nacimiento', 'rescate'] },
  fechaAproximada: String,
  esterilizado: { type: Boolean, default: false },
  disponibleParaAdopcion: { type: Boolean, default: false },
  compromiso: Adjunto,
  historial: [Evento]
}, { _id: false });

function leerAdjunto(valor) {
  if (valor === undefined) return undefined;
  if (typeof valor !== 'string' || valor.length > 4 * Math.ceil(MAX_BYTES / 3) + 32) {
    throw new Error('El adjunto debe ser PDF o JPG de hasta 512 KB');
  }
  const partes = /^data:(application\/pdf|image\/jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(valor);
  if (!partes) throw new Error('Formato de adjunto inválido');
  const datos = Buffer.from(partes[2], 'base64');
  const firmaValida = partes[1] === 'application/pdf'
    ? datos.subarray(0, 5).toString() === '%PDF-'
    : datos.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]));
  if (!firmaValida || datos.length > MAX_BYTES || datos.toString('base64') !== partes[2]) {
    throw new Error('El archivo no coincide con el formato PDF o JPG indicado');
  }
  return { mime: partes[1], datos };
}

function fechaValida(valor) {
  if (typeof valor !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(valor);
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

function leerEvento(evento) {
  if (!evento || !TIPOS.includes(evento.tipo) || !fechaValida(evento.fecha)) {
    throw new Error('Indica un tipo y una fecha válida para el evento');
  }
  return { tipo: evento.tipo, fecha: evento.fecha, certificado: leerAdjunto(evento.certificado) };
}

function error(res, estado, codigo, mensaje) {
  return res.status(estado).json({ error: { codigo, mensaje } });
}

function resumen(mascota) {
  return {
    version: mascota.__v ?? 0,
    animalId: mascota.animalId,
    nombre: mascota.nombre,
    especie: mascota.especie,
    raza: mascota.raza || mascota.razaObservada,
    sexo: mascota.sexo,
    edadAproximada: mascota.edadAproximada,
    origenFecha: mascota.sanitario?.origenFecha ?? null,
    fechaAproximada: mascota.sanitario?.fechaAproximada ?? null,
    microchip: mascota.microchip,
    esterilizado: mascota.sanitario?.esterilizado ?? false,
    disponibleParaAdopcion: mascota.sanitario?.disponibleParaAdopcion ?? false,
    tieneCompromiso: Boolean(mascota.sanitario?.compromiso?.datos),
    historial: (mascota.sanitario?.historial ?? []).map(({ tipo, fecha, certificado }) => ({
      tipo, fecha, tieneCertificado: Boolean(certificado?.datos)
    }))
  };
}

function registrarRutas(app, Mascota, express) {
  const ruta = '/api/registro/animales/:animalId/salud';

  app.patch(ruta, verificarSesion, perfilesSanitarios, express.json({ limit: '1500kb' }), async (req, res) => {
    const { microchip, rutVeterinario, esterilizado, disponibleParaAdopcion,
      compromiso, evento, version, origenFecha, fechaAproximada } = req.body ?? {};
    if (typeof microchip !== 'string' || !/^\d{15}$/.test(microchip)
        || typeof rutVeterinario !== 'string' || !/^\d{7,8}-[0-9kK]$/.test(rutVeterinario)
        || !Number.isSafeInteger(version) || version < 0
        || typeof esterilizado !== 'boolean' || typeof disponibleParaAdopcion !== 'boolean') {
      return error(res, 400, 'DATOS_SANITARIOS_INVALIDOS', 'Indica microchip de 15 dígitos, RUT con guion, ambos estados y la versión de la ficha');
    }

    if (!['nacimiento', 'rescate'].includes(origenFecha) || !fechaValida(fechaAproximada)) {
      return error(res, 400, 'FECHA_APROXIMADA_INVALIDA', 'Indica una fecha válida de nacimiento o rescate');
    }

    let documento;
    let nuevoEvento;
    try {
      documento = leerAdjunto(compromiso);
      nuevoEvento = evento === undefined ? undefined : leerEvento(evento);
    } catch (err) {
      return error(res, 400, 'ADJUNTO_O_EVENTO_INVALIDO', err.message);
    }

    try {
      const mascota = await Mascota.findOne({ animalId: req.params.animalId }).select('+sanitario');
      if (!mascota) return error(res, 404, 'ANIMAL_NO_ENCONTRADO', 'El animal no existe');
      if (version !== (mascota.__v ?? 0)) return error(res, 409, 'FICHA_MODIFICADA', 'Vuelve a cargar la ficha antes de guardar');
      if (mascota.estado === 'fallecido') return error(res, 409, 'ANIMAL_FALLECIDO', 'La ficha está cerrada');
      if (disponibleParaAdopcion && !esterilizado && !documento && !mascota.sanitario?.compromiso?.datos) {
        return error(res, 409, 'ADOPCION_BLOQUEADA', 'Registra la esterilización o adjunta el compromiso firmado');
      }

      const historial = mascota.sanitario?.historial ?? [];
      if (nuevoEvento && historial.length >= 20) {
        return error(res, 409, 'HISTORIAL_LLENO', 'La ficha admite hasta 20 eventos sanitarios');
      }

      const filtro = { _id: mascota._id, estado: { $ne: 'fallecido' }, __v: mascota.__v ?? { $exists: false } };
      const cambios = {
        $set: {
          microchip,
          'sanitario.rutVeterinario': rutVeterinario.toUpperCase(),
          'sanitario.origenFecha': origenFecha,
          'sanitario.fechaAproximada': fechaAproximada,
          'sanitario.esterilizado': esterilizado,
          'sanitario.disponibleParaAdopcion': disponibleParaAdopcion
        },
        $inc: { __v: 1 }
      };
      if (documento) cambios.$set['sanitario.compromiso'] = documento;
      if (nuevoEvento) cambios.$push = { 'sanitario.historial': nuevoEvento };

      const actualizada = await Mascota.findOneAndUpdate(filtro, cambios, { new: true, runValidators: true }).select('+sanitario');
      if (!actualizada) return error(res, 409, 'FICHA_MODIFICADA', 'Vuelve a cargar la ficha antes de guardar');
      return res.json(resumen(actualizada));
    } catch (err) {
      if (err.code === 11000) return error(res, 409, 'MICROCHIP_DUPLICADO', 'Ese microchip ya está registrado');
      return error(res, 500, 'ERROR_SANITARIO', 'No se pudo guardar la ficha');
    }
  });

  app.get([ruta, ruta + '/ficha'], verificarSesion, perfilesSanitarios, async (req, res) => {
    try {
      const mascota = await Mascota.findOne({ animalId: req.params.animalId }).select('+sanitario');
      if (!mascota) return error(res, 404, 'ANIMAL_NO_ENCONTRADO', 'El animal no existe');
      const ficha = resumen(mascota);
      res.set('Cache-Control', 'no-store');
      if (/\/ficha\/?$/i.test(req.path)) {
        res.attachment('ficha-sanitaria.txt').type('text/plain');
        const texto = [
          'Ficha sanitaria',
          'Animal: ' + ficha.nombre,
          'Especie: ' + ficha.especie,
          'Raza: ' + (ficha.raza ?? 'Sin registro'),
          'Sexo: ' + ficha.sexo,
          'Microchip: ' + (ficha.microchip ?? 'Sin registro'),
          'Nacimiento o rescate: ' + (ficha.fechaAproximada
            ? ficha.origenFecha + ' · ' + ficha.fechaAproximada
            : 'Sin registro'),
          'Esterilización: ' + (ficha.esterilizado ? 'Registrada' : 'Sin registro'),
          '',
          'Historial veterinario',
          ...ficha.historial.map(({ tipo, fecha }) => fecha + ' · ' + tipo.replaceAll('_', ' '))
        ];
        return res.send(texto.join('\n'));
      }
      return res.json({ ...ficha, rutVeterinario: mascota.sanitario?.rutVeterinario ?? '' });
    } catch (err) {
      return error(res, 500, 'ERROR_SANITARIO', 'No se pudo consultar la ficha');
    }
  });
}

module.exports = { sanitario, registrarRutas };
