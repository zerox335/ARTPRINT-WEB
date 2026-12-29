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
