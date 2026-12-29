# ArtPrint: empieza en tu PC y publica después

## A. Descargar el proyecto e instalarlo en Windows

1. Instala Node.js **24 LTS** desde https://nodejs.org/ , Git desde
   https://git-scm.com/ y Docker Desktop desde https://www.docker.com/products/docker-desktop/ .
   Abre Docker Desktop y espera a que esté iniciado.
2. Abre PowerShell y ejecuta:

   ```powershell
   npm install -g pnpm@11.19.0
   git clone --branch codex/whatsapp-estabilidad https://github.com/zerox335/ARTPRINT-WEB.git
   cd ARTPRINT-WEB
   ```

   Si ya tienes una copia del proyecto, conserva tu archivo `.env` y tus datos;
   descarga los cambios de GitHub sin sobrescribir trabajo local. El código
   de estas entregas está en la rama del PR #2. No descarga ni expone una BD.

3. En la carpeta, abre `INICIAR-ARTPRINT.cmd` con doble clic. La primera vez
   prepara paquetes, base de datos, catálogo demo y servidor. Abre
   http://localhost:3000 . Deja la ventana del servidor abierta.
4. Entra a http://localhost:3000/admin con los usuarios de ensayo que figuran
   en el README. **Son contraseñas públicas de desarrollo: jamás las utilices
   en una tienda publicada.** El lanzador no debe usarse contra una BD real.

   Alternativa manual si falla el lanzador (primera instalación local):

   ```powershell
   Copy-Item .env.example .env
   docker compose up -d postgres
   pnpm install
   pnpm db:deploy
   pnpm db:seed
   pnpm dev
   ```

   Si ya existe `.env`, no lo sobrescribas. Para arrancar al día siguiente
   normalmente basta con iniciar Docker, abrir el lanzador y navegar a
   localhost:3000. No vuelvas a ejecutar el seed sobre una tienda real.

## B. Administrar tu tienda sin código

- `/admin/productos`: crea productos y categorías. Abre un producto para
  modificar precio base, costo interno, fotografías, texto, variantes (color,
  talla, modelo, ajuste de precio), existencias, estado y plantillas de diseño.
  Activa el control de inventario por variante si deseas contabilizar stock.
- `/admin/configuracion`: define número público de WhatsApp, tarifa de
  envío, envío gratuito, recargos por técnica, precios de área y texto, y
  descuentos por cantidad. Los nuevos pedidos usan esas reglas; los pedidos
  anteriores mantienen su total. Si el precio cambia mientras un comprador
  tiene el carrito abierto, el checkout le muestra el nuevo total y no lo
  redirige al pago hasta que confirme nuevamente.
- `/admin`: revisa pedidos, estados y pruebas de los diseños.
- `/admin/whatsapp`: revisa consultas y toma atención manual cuando conectes
  Meta. El enlace de WhatsApp directo funciona sin Cloud API si configuras
  el número en Configuración. El carrito también puede enviarse como consulta.
- Las claves de pago, Meta, OpenAI y BD son secretos del servidor; no se
  editan en el panel ni se guardan en GitHub.

## C. Subir la tienda a Internet (una opción simple: Railway)

GitHub aloja el código, no ejecuta esta aplicación con su base de datos.
No uses GitHub Pages para este proyecto. Puedes usar un único proveedor como
Railway para el servidor Node, PostgreSQL y almacenamiento persistente.
Consulta los costos/planes antes de activar servicios. También puedes usar
otro hosting Node.js compatible.

1. Crea una cuenta en https://railway.com/ . Crea proyecto, añade PostgreSQL
   y conecta tu repositorio GitHub como servicio web. Para probar usa la
   rama `codex/whatsapp-estabilidad`. Una vez revisados los PR, fusiona las
   ramas y apunta producción a la rama principal.
2. En el servicio web añade un volumen persistente con montaje `/data`.
   Mantén una instancia de aplicación. Esto evita perder las imágenes
   entre reinicios. No publiques el volumen como carpeta web. Realiza
   copias de seguridad de la BD y archivos; para escalar usa almacenamiento S3.
3. Genera un dominio HTTPS en Settings > Networking > Public Networking.
   En Variables del servicio web configura (nombres de ejemplo; si tu servicio
   PostgreSQL tiene otro nombre usa ese):

   | Variable | Valor |
   |---|---|
   | DATABASE_URL | `${{Postgres.DATABASE_URL}}` |
   | DIRECT_URL | `${{Postgres.DATABASE_URL}}` |
   | NEXT_PUBLIC_APP_URL | URL HTTPS exacta que Railway te asignó (sin barra final) |
   | SESSION_SECRET | un secreto aleatorio de al menos 32 caracteres |
   | DEMO_MODE | false |
   | STORAGE_DRIVER | local |
   | LOCAL_STORAGE_PATH | /data/uploads |
   | PAYMENT_PROVIDER | sandbox (por ahora bloquea cobros en producción) |
   | WHATSAPP_ENABLED | false |
   | WHATSAPP_AI_ENABLED | false |

   Genera el secreto con `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.
   No lo publiques. Usa secretos privados de tu hosting. Para una tienda real
   configura después Wompi o Mercado Pago con sus credenciales de producción;
   mientras tanto puedes recibir consultas por WhatsApp sin cobrar en línea.

4. El Dockerfile incluido instala y compila el proyecto y, al arrancar,
   ejecuta las migraciones y el servidor. Railway debe usar el Dockerfile
   y el puerto que indique `PORT` (el comando ya lo contempla).
   No hemos realizado un despliegue real en tu cuenta, verifica logs.

5. En la primera instalación, entra a una terminal del servicio de Railway
   que ejecuta la aplicación (por ejemplo con Railway CLI, `railway ssh`).
   Si la BD está vacía y quieres usar el catálogo inicial como borrador:

   ```bash
   SEED_CATALOG_ONLY=true pnpm db:seed
   ```

   Esto crea los productos iniciales en borrador, sin clientes, usuarios ni
   pagos demo. Solo se permite si no hay productos. No repitas el comando.
   Puedes saltarlo y crear el catálogo manualmente.

   Para tu cuenta de administrador, establece temporalmente `ADMIN_EMAIL`,
   `ADMIN_NAME` y `ADMIN_PASSWORD` en las variables privadas del servicio y
   ejecuta en la terminal del servicio:

   ```bash
   pnpm admin:create
   ```

   Usa contraseña fuerte y exclusiva. El comando crea/actualiza el usuario
   indicado, no uses un correo de otra persona. Quita las variables
   temporales de administrador cuando confirmes que puedes ingresar.

6. Abre tu dominio seguido de `/admin`, entra, configura precios, contacto,
   existencias y publica cada producto cuando hayas revisado los datos.
   Prueba una consulta directa por WhatsApp, el acceso desde móvil y un
   pedido de ensayo. Antes de activar cobros reales prueba la pasarela y
   los webhooks con el entorno de prueba. Para el asistente IA, sigue
   [INTEGRACION-WHATSAPP.md](./INTEGRACION-WHATSAPP.md).

Fuentes oficiales de hosting:
- https://docs.railway.com/networking/public-networking
- https://docs.railway.com/volumes
- https://docs.railway.com/deployments/start-command
- https://docs.railway.com/deployments/pre-deploy-command

No se ha desplegado nada en tu hosting y los secretos no están en el repo.
