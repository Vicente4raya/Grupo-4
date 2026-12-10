const elemento = id => document.getElementById(id);
let rutaActiva;
let tokenActivo;
let versionActiva;

const tokenGuardado = sessionStorage.getItem('token_nucleo');
if (tokenGuardado && !elemento('token').value) elemento('token').value = tokenGuardado;

async function solicitar(ruta, opciones = {}) {
  const respuesta = await fetch(ruta, {
    ...opciones,
    headers: { ...opciones.headers, Authorization: tokenActivo }
  });
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => null);
    throw new Error(datos?.error?.mensaje ?? 'La solicitud falló (' + respuesta.status + ')');
  }
  return respuesta;
}

function mostrar(datos) {
  versionActiva = datos.version;
  elemento('nombre').textContent = datos.nombre;
  elemento('identidad').textContent = [datos.animalId, datos.especie, datos.raza, datos.sexo].filter(Boolean).join(' · ');
  elemento('microchip').value = datos.microchip ?? '';
  elemento('rutVeterinario').value = datos.rutVeterinario ?? '';
  elemento('origenFecha').value = datos.origenFecha ?? '';
  elemento('fechaAproximada').value = datos.fechaAproximada ?? '';
  elemento('esterilizado').checked = datos.esterilizado;
  elemento('disponibleParaAdopcion').checked = datos.disponibleParaAdopcion;
  elemento('compromisoGuardado').textContent = datos.tieneCompromiso ? 'Compromiso firmado registrado.' : '';
  elemento('eventos').replaceChildren(...datos.historial.map(evento => {
    const li = document.createElement('li');
    li.textContent = evento.fecha + ' · ' + evento.tipo.replaceAll('_', ' ')
      + (evento.tieneCertificado ? ' (con certificado)' : '');
    return li;
  }));
  for (const id of ['tipo', 'fecha', 'certificado', 'compromiso']) elemento(id).value = '';
  elemento('ficha').hidden = false;
}

function leerArchivo(id) {
  const archivo = elemento(id).files[0];
  if (!archivo) return Promise.resolve(undefined);
  if (archivo.size > 512 * 1024) throw new Error('El adjunto supera los 512 KB.');
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(lector.result);
    lector.onerror = () => reject(new Error('No se pudo leer el adjunto.'));
    lector.readAsDataURL(archivo);
  });
}

elemento('buscar').addEventListener('input', () => {
  elemento('ficha').hidden = true;
  elemento('mensaje').textContent = '';
});

elemento('buscar').addEventListener('submit', async event => {
  event.preventDefault();
  if (elemento('guardar').disabled) return;
  elemento('ficha').hidden = true;
  const token = elemento('token').value.trim();
  const animalId = elemento('animalId').value.trim();
  if (!token || !animalId) {
    const faltantes = [!token && 'el token de sesión', !animalId && 'el ID del animal'].filter(Boolean);
    elemento('mensaje').textContent = 'Para buscar la ficha, ingresa ' + faltantes.join(' y ') + '.';
    elemento(token ? 'animalId' : 'token').focus();
    return;
  }
  tokenActivo = /^Bearer\s/i.test(token) ? token : 'Bearer ' + token;
  sessionStorage.setItem('token_nucleo', token.replace(/^Bearer\s+/i, ''));
  rutaActiva = '/api/registro/animales/' + encodeURIComponent(animalId) + '/salud';
  const boton = event.submitter;
  boton.disabled = true;
  elemento('mensaje').textContent = 'Buscando ficha…';
  try {
    const datos = await (await solicitar(rutaActiva)).json();
    if (elemento('animalId').value.trim() !== datos.animalId || elemento('token').value.trim() !== token) return;
    mostrar(datos);
    elemento('mensaje').textContent = 'Ficha cargada.';
  } catch (err) {
    elemento('mensaje').textContent = err.message;
  } finally {
    boton.disabled = false;
  }
});

elemento('editar').addEventListener('submit', async event => {
  event.preventDefault();
  const boton = elemento('guardar');
  boton.disabled = true;
  const controles = elemento('buscar').elements;
  for (const control of controles) control.disabled = true;
  try {
    const tipo = elemento('tipo').value;
    const fecha = elemento('fecha').value;
    if ((!tipo && (fecha || elemento('certificado').files.length)) || (tipo && !fecha)) {
      throw new Error('Selecciona el tipo y la fecha del evento.');
    }
    const rutVeterinario = elemento('rutVeterinario').value.trim();
    const cuerpo = {
      version: versionActiva,
      microchip: elemento('microchip').value.trim(),
      rutVeterinario,
      origenFecha: elemento('origenFecha').value,
      fechaAproximada: elemento('fechaAproximada').value,
      esterilizado: elemento('esterilizado').checked,
      disponibleParaAdopcion: elemento('disponibleParaAdopcion').checked,
      compromiso: await leerArchivo('compromiso'),
      evento: tipo ? { tipo, fecha, certificado: await leerArchivo('certificado') } : undefined
    };
    const respuesta = await solicitar(rutaActiva, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo)
    });
    mostrar({ ...await respuesta.json(), rutVeterinario });
    elemento('mensaje').textContent = 'Ficha guardada.';
  } catch (err) {
    elemento('mensaje').textContent = err.message;
  } finally {
    boton.disabled = false;
    for (const control of controles) control.disabled = false;
  }
});

elemento('descargar').addEventListener('click', async () => {
  try {
    const archivo = await (await solicitar(rutaActiva + '/ficha')).blob();
    const url = URL.createObjectURL(archivo);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'ficha-sanitaria.txt';
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch (err) {
    elemento('mensaje').textContent = err.message;
  }
});
