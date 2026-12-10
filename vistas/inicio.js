const NUCLEO_SESIONES = 'https://nucleo-tr.onrender.com/api/nucleo/sesiones';
const TOKEN_KEY = 'token_nucleo';
const RUTS_PROHIBIDOS_DEMO = new Set(['98765433']);

const loginForm = document.getElementById('loginForm');
const loginMensaje = document.getElementById('loginMensaje');
const accesos = document.getElementById('accesos');
const sesionActiva = document.getElementById('sesionActiva');
const sesionInfo = document.getElementById('sesionInfo');
const avisoRestriccion = document.getElementById('avisoRestriccion');
const botonSalir = document.getElementById('logoutButton');

function normalizarRut(rut) {
  return String(rut || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function mostrarMensaje(texto, tipo = 'error') {
  loginMensaje.textContent = texto;
  loginMensaje.className = `mensaje-login ${tipo}`;
  loginMensaje.hidden = false;
}

async function consultarSesionActual(token) {
  const respuesta = await fetch('/api/sesion/actual', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store'
  });
  const datos = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new Error(datos?.error?.mensaje || 'No se pudo verificar tu sesión con el Núcleo.');
  }
  return datos;
}

function ocultarAccesos() {
  for (const id of ['accesoRegistro', 'accesoConsulta', 'accesoGestion', 'accesoSalud']) {
    document.getElementById(id).hidden = true;
  }
  accesos.hidden = true;
}

function presentarSesion(usuario) {
  const perfil = String(usuario.perfil || '').trim().toLowerCase();
  const rut = String(usuario.rut || '').trim();
  const rutNormalizado = normalizarRut(rut);
  const esVecino = perfil === 'vecino';
  const tieneProhibicion = esVecino && (
    usuario.prohibicionTenencia === true || RUTS_PROHIBIDOS_DEMO.has(rutNormalizado)
  );
  const esFuncionario = ['funcionario', 'admin', 'administrador'].includes(perfil);
  const puedeConsultar = esVecino || esFuncionario;
  const puedeGestionar = ['funcionario', 'admin'].includes(perfil);
  const puedeVerFicha = ['veterinario', 'veterinario municipal', 'administrador de canil'].includes(perfil);
  const puedeRegistrar = esVecino && !tieneProhibicion;

  ocultarAccesos();
  document.getElementById('accesoRegistro').hidden = !puedeRegistrar;
  document.getElementById('accesoConsulta').hidden = !puedeConsultar;
  document.getElementById('accesoGestion').hidden = !puedeGestionar;
  document.getElementById('accesoSalud').hidden = !puedeVerFicha;
  document.querySelector('#accesoConsulta p').textContent = esFuncionario
    ? 'Busca animales registrados por RUT o por número de microchip.'
    : 'Consulta los animales asociados a tu RUT.';

  const hayAccesos = puedeRegistrar || puedeConsultar || puedeGestionar || puedeVerFicha;
  accesos.hidden = !hayAccesos;
  loginForm.hidden = true;
  sesionActiva.hidden = false;
  sesionInfo.textContent = `Sesión activa: ${rut || usuario.nombre || 'usuario'} · Perfil: ${usuario.perfil}`;

  if (tieneProhibicion) {
    avisoRestriccion.textContent = 'Tu cuenta tiene una prohibición de tenencia vigente. El registro de mascotas está deshabilitado; puedes consultar tus registros.';
    avisoRestriccion.hidden = false;
  } else if (!hayAccesos) {
    avisoRestriccion.textContent = 'Este perfil no tiene apartados asignados en este módulo.';
    avisoRestriccion.hidden = false;
  } else {
    avisoRestriccion.hidden = true;
  }
}

async function restaurarSesion() {
  const token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) return;
  try {
    presentarSesion(await consultarSesionActual(token));
  } catch (error) {
    sessionStorage.removeItem(TOKEN_KEY);
    mostrarMensaje('La sesión anterior venció. Inicia sesión nuevamente.');
  }
}

loginForm.addEventListener('submit', async event => {
  event.preventDefault();
  const rut = document.getElementById('loginRut').value.trim();
  const clave = document.getElementById('loginClave').value;
  const boton = loginForm.querySelector('button[type="submit"]');
  loginMensaje.hidden = true;
  boton.disabled = true;
  boton.textContent = 'Verificando…';

  try {
    const respuesta = await fetch(NUCLEO_SESIONES, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ rut, clave })
    });
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok || !datos.token) {
      throw new Error(datos?.error?.mensaje || datos?.mensaje || 'RUT o contraseña incorrectos.');
    }

    sessionStorage.setItem(TOKEN_KEY, datos.token);
    const usuario = await consultarSesionActual(datos.token);
    if (!usuario.perfil) throw new Error('El Núcleo no entregó un perfil válido para esta cuenta.');
    presentarSesion(usuario);
    loginForm.reset();
  } catch (error) {
    sessionStorage.removeItem(TOKEN_KEY);
    ocultarAccesos();
    mostrarMensaje(error.message || 'No se pudo conectar con el Núcleo.');
  } finally {
    boton.disabled = false;
    boton.textContent = 'Ingresar';
  }
});

botonSalir.addEventListener('click', () => {
  sessionStorage.removeItem(TOKEN_KEY);
  ocultarAccesos();
  sesionActiva.hidden = true;
  avisoRestriccion.hidden = true;
  sesionInfo.textContent = '';
  loginForm.hidden = false;
  loginForm.reset();
  loginMensaje.hidden = true;
});

restaurarSesion();
