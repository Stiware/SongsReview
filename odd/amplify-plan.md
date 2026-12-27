# SongReview en AWS Amplify (Gen 3): plan de implementación para una IA

> **Cambio del 27 de diciembre de 2026:** el catálogo usa MusicBrainz en vez de Deezer (sus términos prohíben guardar sus datos). Donde este plan dice Deezer o `deezer_id`, vale MusicBrainz y `mbid`. Las páginas de canciones y álbumes llevan enlaces para escuchar en varias plataformas. Detalle: S9, S12 y S13 en `odd/tasks/amplify-gen3.md`.

Fecha: 22 de diciembre de 2026.

## 0. Instrucciones para la IA
- Usa **Amplify Gen 3** (`aws amplifygen3`, `amplify.jsonc`), NO Gen 2 (`ampx`, `amplify/backend.ts`) ni Gen 1.
- Es un servicio nuevo: antes de cada fase lee la documentación oficial y usa `aws amplifygen3 help`. No inventes comandos ni claves de configuración. Si algo difiere de este plan, manda la documentación: avísame.
- Trabaja fase por fase, en una rama nueva, y detente al final de cada una para que yo la revise.
- Pídeme permiso antes de crear recursos en AWS, desplegar (preview o production) o gastar dinero. Antes de la fase 1 revisa precios y límites y dímelos.
- No pidas ni escribas secretos en el chat, el código o el repositorio; dame el comando para que yo los cargue.

## 1. Proyecto actual
- Repo: https://github.com/stiware/SongReview_Front
- SvelteKit 2, Svelte 5 (runes), TypeScript, pnpm, Vite.
- `@sveltejs/adapter-static`, publicado en GitHub Pages. Usa `BASE_PATH`.
- Sin backend: datos de ejemplo en `src/lib/stores/mockData.ts`.
- Rutas: `/`, `/albums`, `/albums/[slug]`, `/artists`, `/artists/[slug]`, `/songs/[id]`, `/auth`, `/upload`.
- Conserva el diseño actual.

## 2. Requisitos
- Máximo unas 10 personas.
- Cualquiera lee sin cuenta; con sesión se crean reseñas; cada quien edita o borra las suyas; un admin puede moderar.
- Se reseñan canciones y álbumes (calificación 1 a 5 y texto). Una reseña por usuario y obra.
- Login con Google.

## 3. Arquitectura
```
Navegador
   v
SvelteKit en Amplify (páginas + rutas de servidor)
   |-- Auth de Amplify (Google)
   |-- Data API -> PostgreSQL 17 con RLS
   |-- Deezer (solo desde el servidor)
```
Sin Lambda aparte, S3 ni otros servicios mientras no hagan falta.

## 4. Fases

### Fase 1: base
1. Verifica que AWS CLI v2 tenga el subcomando `amplifygen3`.
2. `aws amplifygen3 local init --type fullstack` en el repo.
3. Adapta SvelteKit a Amplify Gen 3 siguiendo su guía oficial: las rutas de servidor no funcionan con `adapter-static` solo. Quita `BASE_PATH` y revisa `prerender` y `fallback`.
4. Entorno local: `aws amplifygen3 local run` (requiere Docker o Finch).
Listo cuando: la app actual compila y se ve igual en local.

### Fase 2: base de datos
Migraciones SQL en `migrations/` (revisa la convención de nombres).

| Tabla | Campos |
|---|---|
| profiles | user_id text PK default auth.uid(), display_name, created_at |
| admins | user_id text PK |
| works | id identity PK, kind ('song','album'), title, artist, artist_slug, slug, cover_url, deezer_id bigint, isrc, upc, created_at; único (kind, deezer_id) |
| reviews | id identity PK, user_id text default auth.uid() references profiles, work_id references works, rating 1-5, body con límite de largo, created_at, updated_at; único (user_id, work_id) |

`auth.uid()` devuelve **text**. Activa RLS en todas las tablas y define grants:

| Tabla | anon | authenticated |
|---|---|---|
| works | leer | leer; sin escritura |
| reviews | leer | leer; crear, editar y borrar las propias; admin borra cualquiera |
| profiles | leer | leer; crear y editar la propia |
| admins | nada | ver solo su fila |

En reviews, permite actualizar solo `rating`, `body` y `updated_at`.
Después: `aws amplifygen3 local gen-types --output-file src/db.types.ts`.
Listo cuando: hay pruebas con dos usuarios que muestran que ninguno modifica datos del otro y que anon no escribe.

### Fase 3: login con Google
En `amplify.jsonc` (conserva `emailAndPassword` si quieres ese método):
```jsonc
{
  "backend": {
    "auth": {
      "appName": "SongReview",
      "emailAndPassword": { "enabled": true },
      "socialProviders": {
        "google": {
          "clientId": "<CLIENT_ID>",
          "clientSecret": "${env:GOOGLE_CLIENT_SECRET}"
        }
      }
    }
  }
}
```
- Fusiona este bloque con el archivo generado; no lo reemplaces.
- Callback en Google Cloud: `<URL del backend>/auth/callback/google`.
- Secreto local en `.secrets/client_secrets.env` (ignorado por git). En la nube: `aws amplifygen3 var set GOOGLE_CLIENT_SECRET --secret --scope BACKEND --env preview`.
- Cliente: `@aws-amplifygen3/backend-client-js`, `backend.auth.signIn.social(...)`.
- Al primer inicio de sesión, crea la fila en `profiles`.
Listo cuando: entro y salgo con Google en local.

### Fase 4: catálogo
- Ruta de servidor `GET /api/search?q=&kind=` que consulta Deezer; exige sesión y valida la entrada.
- Ruta `POST /api/works` que recibe solo `kind` y `deezer_id`, vuelve a consultar Deezer y guarda la obra con el cliente de servidor (acceso completo, `service_role`). Verifica al usuario antes. Así nadie inserta datos falsos.
- Guarda ISRC (canciones) o UPC (álbumes). Revisa los términos y límites de Deezer.
- Para otras plataformas: enlaces de búsqueda con artista y título.
Listo cuando: busco una obra real y queda guardada sin duplicados.

### Fase 5: conectar el frontend
- Sustituye `mockData.ts` por consultas a la Data API.
- `/upload`: buscar, elegir y escribir la reseña (con la sesión del usuario, para que aplique RLS).
- `/auth`: login. `/songs/[id]`, `/albums/[slug]`, `/artists/[slug]`: datos reales.
- Calcula promedio y número de reseñas desde `reviews` (una vista con `security_invoker = true`).
- Estados de carga, vacío y error.
Listo cuando: `pnpm run check` y `pnpm run build` pasan.

### Fase 6: despliegue (pide permiso)
1. `aws amplifygen3 db lint --env preview --fail-on error` cuando exista el entorno.
2. `aws amplifygen3 deploy` (preview) y prueba completa.
3. Agrega mi usuario a `admins`.
4. Con mi aprobación: `aws amplifygen3 deploy --env production`.
5. Desactiva el workflow de GitHub Pages solo cuando producción funcione.

Nota: en el plan gratis, un backend sin uso por 7 días se detiene y se reactiva con `aws amplifygen3 backend resume`.

### Fase 7 (opcional): sugerencias con Spotify
Lo más escuchado por el usuario que aún no ha reseñado. En modo desarrollo Spotify admite máximo 5 usuarios y exige Premium al dueño. Debe ser opcional, sin reemplazar Google, con tokens solo en el servidor.

## 5. Documentación
Base: https://docs.aws.amazon.com/es_es/amplify/latest/userguide/
- amplify-gen3-vs-amplify-hosting.html
- deploy-backend.html
- backend-server-code.html
- backend-rls.html
- backend-auth-social.html

La versión en inglés manda si hay diferencias.
