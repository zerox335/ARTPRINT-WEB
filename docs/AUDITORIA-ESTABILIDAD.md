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

## Segunda entrega: privacidad, inventario, pagos y catálogo Meta

- Las cargas de clientes requieren dueño autenticado o cookie de invitado
  aleatoria, HttpOnly, con hash en la BD. La cookie dura siete días. Los
  archivos invitados previos a esta migración deben cargarse de nuevo; el
  identificador solo no concede acceso. Los archivos catalogados públicamente
  tienen una ruta separada del optimizador de imágenes privadas. Las pruebas
  de diseño están limitadas al dueño del pedido y personal autorizado.
- Las cantidades físicas se reservan al crear el pedido (una reserva agregada
  por variante). Se consumen una sola vez al confirmar el pago y se liberan al
  cancelar un pedido impago o cuando el proveedor confirma un fallo. Una
  cancelación de pedido pagado no repone automáticamente piezas ni reembolsa.
  Los impagos no caducan automáticamente: el operador debe revisar pedidos
  pendientes y cancelar los abandonados. Esto evita liberar una reserva
  mientras un enlace antiguo siga pudiendo cobrar.
- Los webhooks consultan la transacción en el proveedor y comparan referencia,
  importe, moneda e identificación; las actualizaciones son serializables.
  Los cobros tardíos, cobros dobles, contracargos o discrepancias se registran
  para revisión humana en pedidos (no se despachan automáticamente). Pedidos
  anteriores a esta migración con inventario controlado requieren revisión.
- El editor de productos muestra unidades reservadas y disponibles, impide
  modificar existencias usando una versión anterior y no permite disminuir
  stock por debajo de las reservas ni deshabilitarlo mientras existan.
  Los indicadores de ventas excluyen pedidos pendientes y cancelados.
- Producción exige HTTPS, credenciales reales y modo demo apagado para
  checkout y webhook. Sandbox local sigue disponible. No se probaron cobros
  reales. El feed Meta no incluye datos privados ni se activa en demo.

Antes de desplegar: realizar copia de seguridad de PostgreSQL, examinar
inventarios preexistentes (reservado debe corresponder a pedidos activos),
ejecutar `pnpm db:deploy`, y probar con base de datos de ensayo dos pedidos
competidores para la última unidad, doble webhook y cancelación. No utilizar
la base de producción para las pruebas. Confirmar que las imágenes de catálogo
son públicas, las privadas no son accesibles por otra cuenta y que el
almacenamiento local no se usa en hosting efímero. No se ha ejecutado esta
migración contra tu base real ni se han vinculado cuentas externas.
