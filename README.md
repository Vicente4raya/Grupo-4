# Grupo 04 · Módulo 1 · Sistema municipal de mascotas

Módulo para registrar y consultar mascotas, administrar su tutoría y estado vital, y mantener su ficha sanitaria. La aplicación usa Node.js, Express, MongoDB con Mongoose y una interfaz web HTML, CSS y JavaScript.

## Integrantes e historias

| Historia | Responsable (GitHub) | Estado |
| --- | --- | --- |
| HU-57 · Registro de microchip y antecedentes sanitarios | [jusepein](https://github.com/jusepein) | Funciona |
| HU-58 · Registro individual de mascotas | [AxelCarrasco](https://github.com/AxelCarrasco) | Funciona |
| HU-60 · Búsqueda y consulta por microchip | [ArmandoPuertas777](https://github.com/ArmandoPuertas777) | Funciona |
| HU-61 · Implantación de microchip y cambio de estado vital | [Vicente4raya](https://github.com/Vicente4raya) | Funciona |

## Requisitos y ejecución local

Se necesita Node.js 22 o posterior, acceso a MongoDB y conexión al servicio Núcleo para iniciar sesión.

1. Clona este repositorio y entra a su carpeta raíz.
2. Crea un archivo `.env` local con la conexión a tu base MongoDB. No subas ese archivo a Git.

   ```dotenv
   MONGODB_URI=<URI_DE_TU_BASE_MONGODB>
   PORT=3000
   ```

3. Instala dependencias e inicia el servidor:

   ```sh
   npm ci
   npm start
   ```

4. Abre [http://localhost:3000](http://localhost:3000). En Render, el prototipo está en [https://grupo-4-l97o.onrender.com](https://grupo-4-l97o.onrender.com). El Núcleo de prueba está en [https://nucleo-tr.onrender.com](https://nucleo-tr.onrender.com).

## Usuarios de prueba

Todas estas cuentas son ficticias y pertenecen al Núcleo común. La clave de prueba para cada una es `tenencia2026`.

| RUT | Nombre | Perfil | Observación |
| --- | --- | --- | --- |
| `11111111-1` | Carolina Rojas Pizarro | vecino | Cuenta vecina de prueba |
| `12222222-5` | Marcelo Araya Soto | vecino | Cuenta vecina de prueba |
| `9876543-3` | Rodrigo Pérez Vera | vecino | Tiene prohibición de tenencia; usar para comprobar el bloqueo de registro |
| `13333333-9` | Patricia Muñoz Lagos | comunitario | Responsable de animal comunitario |
| `14444444-2` | Jorge Tapia Cortés | comunitario | Cuenta comunitaria de prueba |
| `15555555-6` | Dra. Valentina Herrera Díaz | veterinario | Cuenta usada para HU-57 |
| `16666666-K` | Dr. Andrés Contreras Riquelme | veterinario | Cuenta veterinaria de prueba |
| `17777777-3` | Claudia Vega Morales | funcionario | Unidad Canina |
| `18888888-7` | Felipe Ortiz Bravo | funcionario | Unidad Canina |
| `19999999-0` | María José Salinas Ruiz | jefatura | Cuenta de jefatura |
| `20111111-0` | Sebastián Fuentes Olivares | jefatura | Cuenta de jefatura |
| `21222222-4` | Admin Sistema | admin | Cuenta administradora |
| `22333333-8` | Soporte Informática | admin | Cuenta administradora |

El inicio muestra los apartados según el perfil de la sesión. Los vecinos consultan por su propio RUT; la búsqueda global por microchip está restringida a perfiles municipales. La ficha sanitaria requiere el perfil `veterinario`. Los perfiles `comunitario` y `jefatura` existen en el Núcleo, pero este módulo no les asigna actualmente un apartado.

## Commit y enlaces de entrega

| Elemento | Enlace o dato |
| --- | --- |
| SHA que se mostrará al inicio del video | `3ca723a` |
| Video grupal (máximo 4 minutos, acceso público) | [Ver video demo en YouTube](https://youtu.be/YWTMADn1FuU) |
| Diapositivas grupales | **Pegar aquí el enlace público de las diapositivas** |
| Diapositiva individual de HU-57 (referencia) | [Historia-57-Jusepe.pptx](Historia-57-Jusepe.pptx) |

El video debe mostrar el SHA indicado, el inicio de sesión una vez y luego las historias en orden. Cada tramo debe llevar una franja inferior legible con el nombre del integrante y su historia. Verifica que los enlaces abran en una ventana privada, sin pedir permisos.

## Notas de funcionamiento

- Estas credenciales son ficticias y solo sirven en el Núcleo de prueba; no uses credenciales personales.
- La ficha sanitaria usa un ID de animal existente en la base de desarrollo.
- La conexión de MongoDB y el servicio Núcleo deben estar disponibles para ejecutar los flujos que dependen de ellos.
