# Auditoría inicial de estabilidad

Base revisada: PR #1, rama codex/mejoras-personalizacion-checkout,
commit 7f8750a16861d4a6f1d6d10df5c5503c4c03eb6c.

## Corregido en esta entrega

- Contacto WhatsApp por producto y eliminación del número de ejemplo por defecto.
- Cotizaciones anteriores no quedan habilitadas al cambiar la configuración.
- La consulta de un pedido pagado no borra el carrito actual completo. En la
  misma sesión de navegador limpia únicamente las líneas del pedido registrado.
  Una línea editada recibe un nuevo identificador.
- Una clave de idempotencia de otro usuario no devuelve su pedido.
- El pedido verifica que las áreas y los cargos por texto cotizados correspondan a las capas del diseño y a técnicas del catálogo.
- La decisión del cliente no aprueba el pedido completo hasta que estén
  aprobadas las últimas pruebas requeridas; administración tampoco puede
  aprobar o iniciar producción mientras falte una aprobación.
- Publicación de pruebas limitada a assets internos READY del usuario autorizado.
  Operaciones de aprobación y publicación se ejecutan con aislamiento serializable.
- Los endpoints sandbox no pueden modificar pagos de otros proveedores.

## Pendientes antes de publicar con datos y dinero reales

| Prioridad | Hallazgo | Acción |
| --- | --- | --- |
| Alta | GET /api/uploads/[id] devuelve assets READY conociendo su ID, sin comprobar acceso. Los invitados pueden generar assets sin propietario. | Separar imágenes públicas de catálogo y archivos de clientes; vincular los archivos de invitado a su sesión y comprobar autorización para descarga, pruebas y checkout. |
| Alta | El catálogo expone disponibilidad basada en variante activa; createOrder no reserva ni descuenta stock. | Reservar cantidades de forma atómica, hacer expirar reservas, conciliar pago/cancelación e impedir ventas por encima del disponible. |
| Alta | La selección de tamaño todavía es declarativa y el editor conserva coordenadas en píxeles. | Correlacionar tamaño de impresión físico y precio con la geometría de producción y verificar variantes de precio. |
| Alta | Webhooks procesan estados sin verificar de manera suficiente el importe y moneda contra el pedido. | Comprobar identidad, monto, moneda, transiciones y concurrencia con Wompi/Mercado Pago reales en sandbox. |
| Alta | Los datos de ejemplo y almacenamiento local tienen configuración de desarrollo. | Verificar DEMO_MODE, credenciales, entorno de la pasarela, backups, acceso HTTPS y almacenamiento privado adecuado al despliegue. |
| Media | Páginas de producto pueden quedar estáticas después de editar datos administrativos. | Definir invalidación de caché y pruebas de actualización de catálogo. |
| Media | El editor persiste posiciones en píxeles y genera vista previa SVG con recortes distintos a los del editor. | Normalizar coordenadas, probar tamaños y zonas de impresión, y agregar control de resolución. |
| Media | La bandeja de pruebas depende de los últimos 12 pedidos. | Consultar todos los pendientes con paginación. |
| Media | Los límites de solicitud se guardan en memoria y el almacenamiento del navegador puede fallar. | Acotar el tamaño de entradas y tratar errores; revisar límites según el despliegue. |

## Validación

Ejecutados en copia local del código fuente de la rama con dependencias del
lockfile: typecheck, lint, 59 pruebas unitarias y compilación de 49 páginas en
modo demo. Sin credenciales ni base de datos de producción; no se validaron
pagos reales, concurrencia en una base PostgreSQL real, entrega de mensajes,
ni el aspecto de todos los mockups (los binarios no se descargaron en esta copia).

No se debe habilitar checkout con dinero real hasta completar los pendientes
de prioridad alta y realizar pruebas de integración.
