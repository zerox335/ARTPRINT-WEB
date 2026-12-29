# WhatsApp y automatización de ArtPrint

## Primera entrega

La tienda aprovecha Next.js, Prisma y PostgreSQL. No añade SDK, servicio de IA,
base de datos secundaria ni dependencia de frontend. El enlace de consulta de
cada producto incluye nombre, variante, SKU, cantidad y URL. El cliente revisa
el mensaje y lo envía desde WhatsApp. No crea una venta ni reserva inventario.

Para habilitar los enlaces, configura en el entorno del servidor:

- `NEXT_PUBLIC_WHATSAPP_NUMBER`: número real de ArtPrint en formato internacional
  (sin + ni espacios; Colombia empieza por 57).
- `NEXT_PUBLIC_APP_URL`: dirección HTTPS pública de la tienda.

Si el número está vacío los botones permanecen ocultos. Revisa también el
archivo .env local si existe, porque versiones anteriores incluían un número
de ejemplo. Reinicia en desarrollo o reconstruye al cambiar estas variables.

## Siguientes pasos

1. Proteger los archivos originales del cliente y completar las validaciones
   de inventario y pagos descritas en la auditoría.
2. Alojar el PostgreSQL existente en un servicio administrado (Supabase es una
   opción). Migrar con Prisma, probar la recuperación y mantener un único
   inventario para web, local y WhatsApp.
3. Crear o vincular el catálogo de Meta y mapear cada artículo a su SKU de
   ArtPrint. Verificar disponibilidad y precio antes de publicar/sincronizar.
4. Configurar WhatsApp Cloud API en el servidor. Requiere acceso a Meta,
   número aprobado, ID del número y credenciales privadas. Validar firmas de
   webhooks, deduplicar mensajes y permitir transferir a un humano.
5. Incorporar IA únicamente en el servidor cuando llegue un mensaje, con
   consultas limitadas al catálogo y cotizador. El precio, stock y estado de
   pago serán datos del sistema. Respetar consentimiento, bajas y plantillas
   aprobadas según la política de WhatsApp.
6. Preparar compras a proveedores para aprobación humana y controlar la
   recepción. Prospección únicamente con contactos autorizados.

El catálogo de Meta, los mensajes automáticos y los servicios de producción
quedan sin activar hasta disponer de sus credenciales y completar las pruebas.

## Segunda entrega: catálogo sincronizable

En el servidor real, con `DEMO_MODE=false`, PostgreSQL y
`NEXT_PUBLIC_APP_URL` HTTPS, se genera un CSV público en:
`https://TU-DOMINIO/api/integrations/meta/catalog`.

El archivo contiene únicamente productos publicados: SKU por variante, precio
base de la opción, disponibilidad real, descripción, fotografía pública y
enlace que selecciona la variante. No contiene datos de clientes o costos.
Los productos sin stock se marcan agotados; la personalización adicional se
cotiza aparte. La caché del archivo es de cinco minutos. No publica productos
ficticios del modo demo.

En Commerce Manager, crea o abre el catálogo de ArtPrint y agrega el archivo
como una fuente de datos periódica mediante su URL. Después de validar el
archivo en Meta, vincula ese catálogo al número de WhatsApp Business cuando la
cuenta lo permita. No hace falta duplicar el inventario en otra base de datos.
La publicación y frecuencia de actualización dependen de la configuración
real de Meta; aún no han sido probadas con una cuenta comercial.

El webhook conversacional, las respuestas IA y la prospección se mantienen
desactivados hasta configurar el número de Meta y sus credenciales. No enviar
tokens por el chat: deben guardarse como secretos del hosting.


## Tercera entrega: asistente de ventas y bandeja de atención

**Estado:** código disponible, pero deliberadamente desactivado por defecto.
No requiere instalar paquetes nuevos ni enviar la IA al navegador.

### Activación en un servidor de ensayo

1. Hospeda ArtPrint en un servidor compatible con Next.js y Node.js (no GitHub
   Pages estático). Configura PostgreSQL y una URL HTTPS. Haz copia de seguridad
   y aplica las migraciones con `pnpm db:deploy`.
2. En Meta for Developers, agrega WhatsApp Business a tu aplicación y usa
   inicialmente el número de prueba. En las variables privadas del hosting
   configura `WHATSAPP_PHONE_NUMBER_ID` (ID, no el número visible),
   `WHATSAPP_GRAPH_VERSION` (versión vigente que use tu app), el token de acceso
   autorizado `WHATSAPP_ACCESS_TOKEN` y `WHATSAPP_APP_SECRET` de la aplicación.
   Genera dos secretos aleatorios diferentes con `openssl rand -hex 32`:
   `WHATSAPP_VERIFY_TOKEN` y `WHATSAPP_WORKER_SECRET`.
3. Con `DEMO_MODE=false`, define `WHATSAPP_ENABLED=true`. Mantén
   `WHATSAPP_AI_ENABLED=false` durante las primeras pruebas. En la configuración
   de webhooks de WhatsApp usa la URL
   `https://TU-DOMINIO/api/integrations/whatsapp/webhook` y el mismo
   `WHATSAPP_VERIFY_TOKEN`. Suscribe el campo `messages` de la cuenta/número
   correcto. Meta verifica la URL por GET y firma las notificaciones por POST.
4. Prueba una consulta desde la ficha de un producto y una consulta de texto.
   Desde el panel privado `/admin/whatsapp` (ADMIN o CUSTOMER_SUPPORT) revisa
   la bandeja, el cambio a humano, el envío manual y la baja STOP. El sistema
   no genera una venta ni cobra por WhatsApp; solamente cotiza con datos del
   inventario y motor de precios de ArtPrint. No muestra pedidos ni pagos a
   un teléfono sin autenticar.
5. Si quieres activar la clasificación IA, configura un proyecto de OpenAI
   con `OPENAI_API_KEY`, `OPENAI_MODEL=gpt-4.1-mini` (modelo configurable que
   soporte Structured Outputs) y `WHATSAPP_AI_ENABLED=true`. Mantén el límite
   diario inicial de 100 llamadas. La cuenta de API y sus costos son separados
   de la suscripción de ChatGPT. No pegues secretos en GitHub ni en chats.
   Solo se clasifica con IA cuando el contacto escribe ACEPTO IA y la consulta
   no puede resolverse por catálogo. El modelo recibe extracto de consulta
   con redacción de datos comunes y candidatos públicos, no información de
   pedidos ni herramientas para modificar precios o inventario. Puede perder
   datos personales no detectados: por ello no solicitar información sensible,
   revisar el aviso de privacidad antes de activar y validar cómo se tratan
   las conversaciones. `NO IA` retira la autorización. `ASESOR` pausa el bot.
   `STOP` suprime respuestas, incluso manuales, hasta que el cliente envíe
   `ACTIVAR ASISTENTE`.

### Funcionamiento y recuperación

- El webhook valida HMAC SHA-256 sobre los bytes originales y solo acepta
  mensajes del ID de número configurado. Guarda el ID de Meta una vez en
  PostgreSQL, devuelve éxito a Meta y procesa la cola en segundo plano
  mediante Next.js `after()`. No descarga adjuntos, fotos ni audios.
- La cola utiliza un bloqueo con vencimiento por conversación. Un envío
  incierto (incluida una interrupción tras enviar a Meta) **no se repite**
  automáticamente; requiere revisión humana. El estado "Aceptado por Meta"
  no significa entregado o leído. Las notificaciones de estado no se procesan
  aún. Pausar el bot evita nuevos envíos, no puede retirar uno que ya salió.
- Para recuperación fiable, configura en el hosting una tarea cada pocos
  minutos que haga POST a `/api/integrations/whatsapp/worker` con el encabezado
  `Authorization: Bearer $WHATSAPP_WORKER_SECRET`. La tarea es necesaria para
  lotes grandes o interrupciones del proceso; no se ha configurado un cron en
  el repo porque aún no se ha elegido hosting. También existe "Procesar
  pendientes" en la bandeja. No expongas el secreto como parámetro URL.
- Las respuestas libres se envían únicamente durante la ventana de atención
  iniciada por el cliente (se usa un margen de un minuto antes de 24 horas).
  No se usan plantillas, mensajes masivos ni prospección saliente. Los contactos
  entrantes se registran una sola vez por teléfono como potenciales clientes;
  no se vinculan automáticamente a cuentas de compra. Si no se controla el
  stock de una variante, se solicita confirmación en vez de inventar cantidades.
- Límite inicial de 12 respuestas automáticas por contacto por hora, 300
  globales por día y 100 clasificaciones IA por día UTC, configurables estos
  dos últimos. Al superar una cuota de atención, la conversación queda para
  atención humana. Estos límites no sustituyen los límites del proveedor.
- La bandeja conserva el texto de consultas en tu PostgreSQL. Establece una
  política de conservación y eliminación antes de abrir el servicio al público;
  las bajas deben conservarse de forma mínima para no reactivar contactos
  accidentalmente. Hay un aviso de privacidad actualizado, pero las reglas
  comerciales y la política de privacidad requieren verificación por ArtPrint.

### Validación previa a conectar clientes reales

En una base de datos de prueba con credenciales de ensayo, verifica desafío,
firma falsa, duplicados en paralelo, selección de SKU, agotados, transferencia,
consentimiento, STOP, ventana vencida y reinicio durante un envío. Compara las
respuestas con la ficha del producto. Los tests automatizados locales usan
mocks; no demuestran entrega real ni concurrencia en PostgreSQL.
