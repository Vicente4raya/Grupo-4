require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const { verificarSesion, autorizarPerfiles, consultarUsuarioNucleo } = require('./auth');

const { sanitario, registrarRutas } = require('./salud');

const app = express();
const RUTS_PROHIBIDOS = new Set(['98765433']);

function normalizarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

app.use(cors());
app.use(express.static(path.join(__dirname, 'vistas')));
app.use('/gestion-assets', express.static(path.join(__dirname, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'vistas', 'inicio.html'));
});

app.get('/api/sesion/actual', verificarSesion, (req, res) => {
  const usuario = req.usuario;
  const rut = String(usuario.rut || '').trim();
  const perfil = String(usuario.perfil || '').trim();
  res.set('Cache-Control', 'no-store');
  return res.json({
    rut,
    perfil,
    nombre: usuario.nombre || '',
    prohibicionTenencia: usuario.prohibicionTenencia === true || (
      perfil.toLowerCase() === 'vecino' && RUTS_PROHIBIDOS.has(normalizarRut(rut))
    )
  });
});

app.get('/registro', (req, res) => {
  res.sendFile(path.join(__dirname, 'vistas', 'registro.html'));
});

app.get('/gestion', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/consulta', (req, res) => {
  res.sendFile(path.join(__dirname, 'vistas', 'consultaAnimal.html'));
});

const MONGODB_URI = process.env.MONGODB_URI;

mongoose.connect(MONGODB_URI)
  .then(() => console.log('Conectado exitosamente a MongoDB Atlas'))
  .catch(err => console.error('Error al conectar con MongoDB:', err));

const MascotaSchema = new mongoose.Schema({
  sanitario: { type: sanitario, select: false },
  animalId: {
    type: String,
    required: true,
    unique: true
  },
  especie: {
    type: String,
    required: true,
    trim: true
  },
  especieId: {
    type: String,
    required: true,
    trim: true
  },
  razaId: {
    type: String,
    default: null
  },
  raza: {
    type: String,
    default: null
  },
  razaObservada: {
    type: String,
    default: null,
    trim: true
  },
  nombre: {
    type: String,
    required: true,
    trim: true
  },
  sexo: {
    type: String,
    required: true,
    enum: ['macho', 'hembra']
  },
  edadAproximada: {
    type: Number,
    required: true,
    min: 0
  },
  microchip: {
    type: String,
    default: null,
    unique: true,
    sparse: true
  },
  estado: {
    type: String,
    enum: ['registrado', 'con_microchip', 'inscrito', 'fallecido'],
    default: 'registrado'
  },
  tutorRut: {
    type: String,
    default: null,
    trim: true
  },
  comunitario: {
    type: Boolean,
    default: false
  },
  responsableRut: {
    type: String,
    default: null,
    trim: true
  },
  historialTutores: [
    {
      tutorRut: String,
      fechaCambio: { type: Date, default: Date.now }
    }
  ],
  fechaRegistro: {
    type: Date,
    default: Date.now
  }
});

const Mascota = mongoose.model('Mascota', MascotaSchema);
registrarRutas(app, Mascota, express);
app.use(express.json());

const ContadorSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  valor: { type: Number, required: true, default: 0 }
}, { versionKey: false });
const Contador = mongoose.model('Contador', ContadorSchema);

async function generarAnimalId() {
  // El incremento atómico mantiene los IDs únicos aun si llegan registros simultáneos.
  const contador = await Contador.findOneAndUpdate(
    { _id: 'animalId' },
    { $inc: { valor: 1 } },
    { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true }
  );
  return `A-${String(contador.valor).padStart(21, '0')}`;
}

app.patch(
  '/api/registro/animales/:animalId/tutor',
  verificarSesion,
  autorizarPerfiles('funcionario', 'admin'),
  async (req, res) => {
    const body = req.body || {};
    if (!Object.prototype.hasOwnProperty.call(body, 'tutorRut')) {
      return res.status(400).json({
        error: { codigo: 'DATOS_FALTANTES', mensaje: 'Debe enviar tutorRut o null' }
      });
    }

    if (body.tutorRut !== null && typeof body.tutorRut !== 'string') {
      return res.status(400).json({
        error: { codigo: 'RUT_INVALIDO', mensaje: 'tutorRut debe ser un RUT como texto o null' }
      });
    }

    const tutorRut = body.tutorRut === null ? null : body.tutorRut.trim();
    if (tutorRut !== null && !/^\d{7,8}-[\dkK]$/.test(tutorRut)) {
      return res.status(400).json({
        error: { codigo: 'RUT_INVALIDO', mensaje: 'El formato del RUT del tutor es inválido' }
      });
    }

    try {
      const animal = await Mascota.findOne({ animalId: req.params.animalId });
      if (!animal) {
        return res.status(404).json({
          error: { codigo: 'ANIMAL_NO_ENCONTRADO', mensaje: 'No existe el animal solicitado' }
        });
      }

      if (animal.estado === 'fallecido') {
        return res.status(409).json({
          error: { codigo: 'ANIMAL_FALLECIDO', mensaje: 'No se puede cambiar el tutor de un animal fallecido' }
        });
      }

      if (tutorRut !== null) {
        const consulta = await consultarUsuarioNucleo(tutorRut, req.get('authorization'));

        if (consulta.status === 404) {
          return res.status(404).json({
            error: { codigo: 'USUARIO_NO_ENCONTRADO', mensaje: 'El tutor no existe en el Núcleo' }
          });
        }
        if (consulta.status === 401) {
          return res.status(401).json({
            error: { codigo: 'TOKEN_INVALIDO', mensaje: 'Token inválido o expirado' }
          });
        }
        if (consulta.status === 403) {
          return res.status(403).json({
            error: { codigo: 'PERFIL_NO_AUTORIZADO', mensaje: 'El perfil no puede consultar a esa persona' }
          });
        }
        if (consulta.status !== 200 || !consulta.datos) {
          return res.status(503).json({
            error: { codigo: 'NUCLEO_NO_DISPONIBLE', mensaje: 'No se pudieron verificar las reglas con el Núcleo' }
          });
        }
        if (consulta.datos.prohibicionTenencia === true) {
          return res.status(409).json({
            error: { codigo: 'PROHIBICION_TENENCIA', mensaje: 'El nuevo tutor tiene prohibición de tenencia' }
          });
        }
      }

      const animalActualizado = await Mascota.findOneAndUpdate(
        { animalId: req.params.animalId, estado: { $ne: 'fallecido' } },
        { $set: { tutorRut } },
        { new: true, runValidators: true }
      );

      if (!animalActualizado) {
        const animalActual = await Mascota.findOne({ animalId: req.params.animalId }).select('estado');
        if (!animalActual) {
          return res.status(404).json({
            error: { codigo: 'ANIMAL_NO_ENCONTRADO', mensaje: 'No existe el animal solicitado' }
          });
        }
        return res.status(409).json({
          error: { codigo: 'ANIMAL_FALLECIDO', mensaje: 'No se puede cambiar el tutor de un animal fallecido' }
        });
      }

      return res.status(200).json(animalActualizado);
    } catch (error) {
      return res.status(500).json({
        error: { codigo: 'ERROR_INTERNO', mensaje: 'No se pudo actualizar el tutor' }
      });
    }
  }
);

app.patch(
  '/api/registro/animales/:animalId/estado',
  verificarSesion,
  autorizarPerfiles('funcionario', 'admin'),
  async (req, res) => {
    const body = req.body || {};
    const cambios = {};
    const estadosValidos = ['registrado', 'con_microchip', 'inscrito', 'fallecido'];

    if (Object.prototype.hasOwnProperty.call(body, 'microchip')) {
      if (body.microchip !== null && typeof body.microchip !== 'string') {
        return res.status(400).json({ error: { codigo: 'MICROCHIP_INVALIDO', mensaje: 'El microchip debe ser texto o null' } });
      }
      const microchip = body.microchip === null ? null : body.microchip.trim();
      if (microchip !== null && microchip !== '' && !/^\d{15}$/.test(microchip)) {
        return res.status(400).json({ error: { codigo: 'MICROCHIP_INVALIDO', mensaje: 'El microchip debe contener exactamente 15 dígitos' } });
      }
      cambios.microchip = microchip || null;
    }

    if (Object.prototype.hasOwnProperty.call(body, 'estado')) {
      if (!estadosValidos.includes(body.estado)) {
        return res.status(400).json({ error: { codigo: 'ESTADO_INVALIDO', mensaje: 'El estado vital no es válido' } });
      }
      cambios.estado = body.estado;
    }

    if (!Object.keys(cambios).length) {
      return res.status(400).json({ error: { codigo: 'DATOS_FALTANTES', mensaje: 'Indique microchip o estado para actualizar' } });
    }
    if (cambios.estado === 'con_microchip' && !(cambios.microchip || body.microchip)) {
      return res.status(400).json({ error: { codigo: 'MICROCHIP_REQUERIDO', mensaje: 'Indique el microchip para marcar el animal con microchip' } });
    }

    try {
      const animal = await Mascota.findOneAndUpdate(
        { animalId: req.params.animalId },
        { $set: cambios },
        { new: true, runValidators: true }
      );
      if (!animal) {
        return res.status(404).json({ error: { codigo: 'ANIMAL_NO_ENCONTRADO', mensaje: 'No existe el animal solicitado' } });
      }
      return res.status(200).json(animal);
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ error: { codigo: 'MICROCHIP_DUPLICADO', mensaje: 'Ese número de microchip ya está registrado' } });
      }
      return res.status(500).json({ error: { codigo: 'ERROR_ACTUALIZACION', mensaje: 'No se pudo actualizar el microchip o estado' } });
    }
  }
);

app.post('/api/registro/animales', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(401).json({
        error: { codigo: 'NO_AUTORIZADO', mensaje: 'Falta el token de sesión' }
      });
    }

    let usuarioNucleo;
    try {
      const respNucleo = await fetch('https://nucleo-tr.onrender.com/api/nucleo/sesiones/actual', {
        headers: { Authorization: authHeader }
      });

      if (respNucleo.status === 401) {
        return res.status(401).json({
          error: { codigo: 'TOKEN_INVALIDO', mensaje: 'Token inválido o expirado' }
        });
      }
      if (!respNucleo.ok) {
        return res.status(503).json({
          error: { codigo: 'NUCLEO_NO_DISPONIBLE', mensaje: 'Error al validar sesión con el núcleo' }
        });
      }
      usuarioNucleo = await respNucleo.json();
    } catch (err) {
      return res.status(503).json({
        error: { codigo: 'NUCLEO_NO_DISPONIBLE', mensaje: 'El núcleo no responde' }
      });
    }

    const perfilNucleo = String(usuarioNucleo.perfil || '').trim().toLowerCase();
    if (perfilNucleo !== 'vecino') {
      return res.status(403).json({
        error: { codigo: 'PERFIL_NO_AUTORIZADO', mensaje: 'El registro de mascotas está disponible para cuentas de vecino.' }
      });
    }
    if (perfilNucleo === 'vecino' && (
      usuarioNucleo.prohibicionTenencia === true || RUTS_PROHIBIDOS.has(normalizarRut(usuarioNucleo.rut))
    )) {
      return res.status(409).json({
        error: { codigo: 'PROHIBICION_TENENCIA', mensaje: 'Tu cuenta tiene una prohibición de tenencia vigente y no puede registrar mascotas.' }
      });
    }

    const {
      especie, especieId, razaId, raza, razaObservada,
      nombre, sexo, edadAproximada, microchip, comunitario,
      tutorRut, responsableRut
    } = req.body;

    if (!especie || !especieId || !nombre || !sexo || edadAproximada === undefined) {
      return res.status(400).json({
        error: { codigo: 'DATOS_INCOMPLETOS', mensaje: 'Faltan campos obligatorios del animal' }
      });
    }

    if (!razaId && !razaObservada) {
      return res.status(400).json({
        error: { codigo: 'RAZA_REQUERIDA', mensaje: 'Debe indicar una raza o especificar raza observada si es mestizo' }
      });
    }

    const microchipNormalizado = microchip == null ? '' : String(microchip).trim();
    if (microchipNormalizado && !/^\d{15}$/.test(microchipNormalizado)) {
      return res.status(400).json({
        error: { codigo: 'MICROCHIP_INVALIDO', mensaje: 'El microchip debe tener exactamente 15 dígitos numéricos' }
      });
    }

    const esComunitario = Boolean(comunitario);
    const rutTutorFinal = esComunitario ? null : String(tutorRut || usuarioNucleo.rut).trim();
    const rutResponsableFinal = esComunitario ? String(responsableRut || usuarioNucleo.rut).trim() : null;

    const regexRut = /^\d{7,8}-[\dkK]$/;
    if (rutTutorFinal && !regexRut.test(rutTutorFinal)) {
      return res.status(400).json({
        error: { codigo: 'RUT_INVALIDO', mensaje: 'El formato del RUT del tutor es inválido (ej: 11111111-1)' }
      });
    }
    if (rutResponsableFinal && !regexRut.test(rutResponsableFinal)) {
      return res.status(400).json({
        error: { codigo: 'RUT_INVALIDO', mensaje: 'El formato del RUT del responsable es inválido (ej: 11111111-1)' }
      });
    }

    if (rutTutorFinal && RUTS_PROHIBIDOS.has(normalizarRut(rutTutorFinal))) {
      return res.status(409).json({
        error: { codigo: 'PROHIBICION_TENENCIA', mensaje: 'Este RUT tiene prohibición legal de tenencia de mascotas' }
      });
    }

    if (perfilNucleo === 'vecino' && !esComunitario && normalizarRut(rutTutorFinal) !== normalizarRut(usuarioNucleo.rut)) {
      return res.status(403).json({
        error: { codigo: 'PERFIL_NO_AUTORIZADO', mensaje: 'Un vecino solo puede registrar mascotas a su propio RUT' }
      });
    }

    const nuevoAnimalId = await generarAnimalId();

    const nuevaMascota = new Mascota({
      animalId: nuevoAnimalId,
      especie: String(especie).trim(),
      especieId: String(especieId).trim(),
      razaId: razaId ? String(razaId).trim() : null,
      raza: raza ? String(raza).trim() : null,
      razaObservada: razaObservada ? String(razaObservada).trim() : null,
      nombre: String(nombre).trim(),
      sexo: String(sexo).trim().toLowerCase(),
      edadAproximada: Number(edadAproximada),
      microchip: microchipNormalizado || null,
      estado: microchipNormalizado ? 'con_microchip' : 'registrado',
      tutorRut: rutTutorFinal,
      comunitario: esComunitario,
      responsableRut: rutResponsableFinal
    });

    await nuevaMascota.save();

    res.status(201).json(nuevaMascota);

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: { codigo: 'MICROCHIP_DUPLICADO', mensaje: 'Ese número de microchip ya está registrado' }
      });
    }
    if (['MongooseError', 'MongooseServerSelectionError', 'MongoServerError', 'MongoNetworkError'].includes(error.name)) {
      return res.status(503).json({
        error: { codigo: 'BASE_DATOS_NO_DISPONIBLE', mensaje: 'No se pudo guardar el registro porque la base de datos no está disponible.' }
      });
    }
    res.status(400).json({
      error: { codigo: 'ERROR_REGISTRO', mensaje: 'No se pudo registrar el animal. Revise los datos enviados.' }
    });
  }
});

app.get('/api/estado', (req, res) => {
  res.json({
    mensaje: "Servidor del Grupo 4 funcionando correctamente"
  });
});

// Consulta paginada de animales (permite filtrar por RUT de tutor o responsable)
app.get('/api/registro/animales', verificarSesion, async (req, res) => {
  try {
    const usuarioNucleo = req.usuario;
    const perfil = String(usuarioNucleo.perfil || '').toLowerCase();
    const personalMunicipal = ['funcionario', 'admin', 'administrador'].includes(perfil);
    // 3. Leer parámetros de búsqueda (rut) y paginación (page y limit)
    const { rut, microchip } = req.query;
    if (microchip !== undefined) {
      const microchipNormalizado = String(microchip).trim();
      if (!/^\d{15}$/.test(microchipNormalizado)) {
        return res.status(400).json({
          error: { codigo: 'MICROCHIP_INVALIDO', mensaje: 'El microchip debe contener exactamente 15 dígitos numéricos.' }
        });
      }

      if (!personalMunicipal) {
        return res.status(403).json({
          error: { codigo: 'PERFIL_NO_AUTORIZADO', mensaje: 'La búsqueda global por microchip está disponible para funcionarios y administradores.' }
        });
      }
    }
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1); // Mínimo página 1
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 10, 1), 100); // Entre 1 y 100 por página
    const skip = (page - 1) * limit; // Cuántos registros saltar según la página

    // 4. Armar el filtro de MongoDB si viene un RUT
    const rutSolicitado = String(rut ?? '').trim().toUpperCase();
    const rutSesion = String(usuarioNucleo.rut ?? '').trim().toUpperCase();
    if (!personalMunicipal && (!rutSesion || (rutSolicitado && rutSolicitado !== rutSesion))) {
      return res.status(403).json({
        error: { codigo: 'PERFIL_NO_AUTORIZADO', mensaje: 'Solo puedes consultar animales asociados a tu RUT' }
      });
    }
    const rutConsulta = personalMunicipal ? rutSolicitado : rutSesion;
    const filtro = rutConsulta ? { $or: [{ tutorRut: rutConsulta }, { responsableRut: rutConsulta }] } : {};
    if (microchip) filtro.microchip = String(microchip).trim();

    // 5. Contar total de resultados y traer solo la página pedida (más nuevos primero)
    const [total, animales] = await Promise.all([
      Mascota.countDocuments(filtro),
      Mascota.find(filtro)
        .sort({ fechaRegistro: -1 })
        .skip(skip)
        .limit(limit)
    ]);

    const totalPages = Math.max(Math.ceil(total / limit), 1);

    if (microchip && total === 0) {
      return res.status(404).json({
        error: { codigo: 'ANIMAL_NO_ENCONTRADO', mensaje: 'animal no encontrado' }
      });
    }
    // 6. Responder con el listado y los datos de paginación
    return res.status(200).json({
      data: animales,
      paginacion: {
        total,
        page,
        limit,
        totalPages
      }
    });
  } catch (error) {
    // Error inesperado al consultar la base de datos
    return res.status(500).json({
      error: { codigo: 'ERROR_CONSULTA', mensaje: 'No se pudo obtener el listado de animales' }
    });
  }
});


const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Servidor escuchando en el puerto ${PORT}`);
});
