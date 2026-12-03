# InstrumentsData_7B

Aplicación web para consultar y administrar un inventario de instrumentos aeronáuticos. Usa Next.js, PostgreSQL (Neon) y Vercel Blob. El inventario se puede consultar sin iniciar sesión; para crear, editar, eliminar o cargar fotografías se requiere la clave de administración.

## Requisitos

- Node.js 20 (la versión está indicada en `.nvmrc`).
- npm.
- Una base PostgreSQL, por ejemplo Neon.
- Un almacén Vercel Blob.

## Preparación local en Kubuntu

1. Abre esta carpeta del proyecto en Visual Studio Code.
2. Usa Node.js 20. Si tienes nvm instalado:

   ```bash
   nvm install
   nvm use
   node --version
   ```

3. Instala las dependencias:

   ```bash
   npm ci
   ```

4. Copia `.env.example` a `.env.local` y completa las variables en el archivo local. No compartas ni subas ese archivo:

   ```bash
   cp .env.example .env.local
   ```

   - `POSTGRES_URL`: cadena de conexión PostgreSQL de Neon.
   - `BLOB_READ_WRITE_TOKEN`: token de lectura y escritura de Vercel Blob.
   - `ADMIN_PASSWORD`: clave privada de administración; usa al menos 12 caracteres.
   - `SESSION_SECRET`: secreto aleatorio de al menos 32 caracteres. Puedes generarlo con `openssl rand -base64 32` y copiar el resultado directamente a `.env.local`.

5. Inicia el servidor de desarrollo:

   ```bash
   npm run dev
   ```

6. Abre <http://localhost:3000>.

La aplicación crea `instrumentos` de forma idempotente al consultar o modificar el inventario. También puedes ejecutar el SQL de [`database/schema.sql`](./database/schema.sql) desde el editor SQL de Neon. La tabla contiene las columnas solicitadas y no borra tablas ni registros existentes.

## Probar el CRUD

1. Inicia sesión con `ADMIN_PASSWORD`.
2. Registra una persona, instrumento, número de parte, número de serie y una imagen JPG, PNG o WEBP de hasta 5 MB.
3. Comprueba que aparece en la lista y que la fotografía carga.
4. Pulsa editar, cambia uno o varios datos y guarda; la foto es opcional al editar.
5. Pulsa eliminar y confirma el mensaje.
6. Recarga el navegador para comprobar que la lista refleja los datos persistidos.

Las operaciones de escritura se ejecutan en Server Actions y validan la sesión, los campos y las fotos. El endpoint de carga de Blob también requiere sesión. Al borrar un instrumento se elimina la fila; la app intenta quitar también su fotografía y muestra una advertencia si Blob no logra eliminarla.

## Validar antes del despliegue

```bash
npm run lint
npm run build
```

Para comprobar la persistencia real, configura las credenciales privadas de Neon y Blob, ejecuta la aplicación y prueba los pasos del CRUD. Las compilaciones locales por sí solas no verifican servicios externos.

## GitHub

Este proyecto ya está clonado y conectado a su remoto. El remoto detectado es `pazzzzz23/InstrumentsData_7B`; usa ese repositorio existente y no crees otro. Cuando las pruebas locales y la conexión a servicios hayan sido comprobadas, revisa `git status` y confirma que `.env.local` no aparezca antes de publicar:

```bash
git status
git add .
git commit -m "Primera version InstrumentsData"
git push -u origin main
```

Si Git indica que no hay cambios, no hace falta crear un commit. Si pide identidad, configúrala con `git config user.name "Tu nombre"` y `git config user.email "Tu correo de GitHub"`. Si el push es rechazado porque el remoto tiene commits nuevos, integra primero los cambios remotos con `git pull --rebase origin main`, resuelve conflictos y vuelve a probar. No fuerces el push.

## Publicar en Vercel

1. Inicia sesión en Vercel con GitHub.
2. Selecciona **Add New → Project** e importa el repositorio existente `InstrumentsData_7B`.
3. Deja que Vercel detecte Next.js. Usa la raíz del repositorio como **Root Directory**; no hace falta cambiar el comando de build (`next build`).
4. Desde **Storage/Marketplace**, crea o conecta Neon y Vercel Blob al proyecto.
5. En **Settings → Environment Variables**, verifica las variables de PostgreSQL y Blob que provee cada integración. Agrega también `ADMIN_PASSWORD` y `SESSION_SECRET` con valores fuertes y privados.
6. Habilita las variables para Production (y Preview si corresponde). No uses `.env.local` como archivo publicado.
7. Despliega y abre el dominio asignado por Vercel.
8. Repite el alta, consulta, edición, carga de imagen, eliminación y recarga desde el dominio. Verifica los registros en Neon y las fotografías en Blob.

Si conectas Neon o Blob después del primer deploy, confirma las variables y vuelve a desplegar. Los datos se guardan en la base PostgreSQL conectada y las imágenes en Blob, por lo que sobreviven a nuevas compilaciones.
