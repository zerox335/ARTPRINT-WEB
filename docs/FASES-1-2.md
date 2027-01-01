# Estabilidad y experiencia de compra de ArtPrint
## Incluido
- Catálogo paginado, búsqueda por palabras, variantes y referencias, sin secciones destacadas vacías.
- Carga de originales hasta 12 MiB: archivos grandes se dividen en fragmentos de 3,5 MiB, con autorización por sesión, límite compartido y caducidad de 20 minutos. El servidor reconstruye y valida el contenido antes de guardarlo. Las fotos de catálogo se convierten a WebP. No es una carga directa S3; no requiere claves adicionales y evita el límite de petición de Vercel.
- S3 continúa como almacenamiento permanente; en Administración → Estado del sistema, prueba escritura/lectura y traslada los archivos de respaldo únicamente después de verificar su SHA-256. El identificador histórico no cambia.
- Migración de RLS y revocación de permisos anon/authenticated para las tablas de Prisma. Prisma sigue usando el usuario propietario. No usar las credenciales de base de datos en el frontend.
- Límites de solicitudes compartidos por PostgreSQL, no únicamente en memoria.
- Reservas nuevas por Nequi: plazo de 48 h por defecto, configurable. Los pedidos ya existentes sin plazo no se cancelan automáticamente. Tras liberar una reserva, un abono tardío requiere atención manual.
- Recuperación segura por correo, enlace aleatorio de 30 minutos, de un solo uso. Al restablecer se revocan las otras sesiones.
- Vista grande de color de camisetas, fotos de referencia, stock y controles. Texto, giro, movimientos, deshacer y estimación de resolución para personalizar.
## Activación y comprobaciones en producción
1. Comprueba el despliegue de la migración en Vercel. No ejecutar db:push, seed ni borrar la base de datos de producción.
2. Estado del sistema: comprueba almacenamiento, mueve respaldos por lotes si hace falta. Si falla S3, revisa endpoint y el par de claves del mismo proyecto/bucket. El bucket debe ser privado.
3. Agrega CRON_SECRET como secreto de 32+ caracteres en Vercel. La tarea diaria libera reservas, elimina cargas temporales vencidas y recupera mensajes WhatsApp en cola. Las reservas vencidas también se procesan al crear un pedido o desde Estado del sistema.
4. Para correo, crea un dominio/remitente verificado en Resend y añade RESEND_API_KEY y PASSWORD_RESET_FROM (remitente, no una contraseña). Verifica envío y restablecimiento con una cuenta de prueba.
5. Para WhatsApp Cloud API, Administración → WhatsApp muestra variables privadas pendientes. Sigue INTEGRACION-WHATSAPP.md; configura el webhook en Meta, verifica firma y prueba con el número autorizado. La IA no se activa sin credenciales ni consentimiento del cliente. No envíes secretos por chat o GitHub.
6. Realiza un pedido de prueba por Nequi, verifica movimiento real antes de confirmar, comprueba descarga de originales y aprobación. Revisa en Android/iPhone, teclado y pantalla pequeña.
7. Comprueba permisos del Data API y bucket privado en Supabase; establece copias de seguridad separadas de PostgreSQL y Storage, con retención y restauración de prueba. Las copias de PostgreSQL no contienen los objetos de Storage. No hay respaldo externo automático configurado en esta entrega.
8. Antes de vender, valida las condiciones comerciales del alojamiento Vercel y completa información legal (razón social, identificación fiscal, dirección de contacto, políticas de envío, cambios, garantías/PQR) con datos reales. No se inventan datos comerciales ni medidas de talla.
