# Grupo 04 · M1 — Registro de tutores y animales

Módulo del sistema municipal de tenencia responsable de mascotas. El servidor usa Node.js y Express, guarda los registros en MongoDB mediante Mongoose y valida la sesión contra el núcleo. La interfaz usa HTML, CSS y JavaScript.

## Ejecutar el módulo

1. Instala Node.js 22.12 o posterior y ten acceso a una base de datos de desarrollo en MongoDB.
2. En la raíz del proyecto, crea un archivo `.env` con la URI de esa base y el puerto local.

   ```dotenv
   MONGODB_URI=mongodb://127.0.0.1:27017/grupo4_dev
   PORT=3000
   ```

3. Instala las dependencias y ejecuta el servidor.

   ```sh
   npm ci
   node server.js
   ```

4. Abre http://localhost:3000/. Entra a **Ficha sanitaria** o abre http://localhost:3000/salud.html.

## Historia #57 · Registro de microchip y antecedentes sanitarios

Usa un token de prueba del núcleo cuyo perfil sea **veterinario** (perfil del núcleo docente), **Veterinario municipal** o **Administrador de canil** y el ID de un animal que ya exista en la base de desarrollo.

| Operación | Método y ruta |
| --- | --- |
| Consultar la ficha | `GET /api/registro/animales/:animalId/salud` |
| Registrar antecedentes | `PATCH /api/registro/animales/:animalId/salud` |
| Descargar el resumen en texto | `GET /api/registro/animales/:animalId/salud/ficha` |

Para comprobar la regla de adopción, carga una ficha de prueba sin esterilización ni compromiso firmado. Ingresa un microchip válido, el RUT de prueba del veterinario y la fecha aproximada de nacimiento o rescate. Marca **Disponible para adopción** y guarda. El servidor debe devolver `409 ADOPCION_BLOQUEADA`. Registra después la esterilización o adjunta un compromiso de prueba, guarda y descarga el resumen. Cada adjunto acepta PDF o JPG de hasta 512 KB.

## Verificación para la ES4

| Dato | Valor |
| --- | --- |
| Usuario de prueba para la #57 | 15555555-6 (perfil veterinario del núcleo docente) |
| Commit de referencia para la demo de la #57 | `c3dfbf1` |
| Video individual de Jusepe · Historia #57 | Listo |
| Diapositiva individual de Jusepe | [Ficha sanitaria de mascotas (PowerPoint)](Historia-57-Jusepe.pptx) |

| Historia | Responsable según el Plan ES4 |
| --- | --- |
| #57 · Registro de microchip y antecedentes sanitarios | Jusepe |
| #58 · Registro individual de mascotas | Axel |
| #60 · Búsqueda y consulta por microchip | Mathias |
| #61 · Implantación de microchip y cambio de estado vital | Vicente |
