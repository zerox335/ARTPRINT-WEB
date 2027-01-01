# Imágenes permanentes en Vercel

ArtPrint usa una foto comercial y un mockup independiente por producto nuevo.
El cargador administrativo optimiza las imágenes a un máximo de 2400 px por lado
y 3.8 MB, manteniendo transparencia. No modifica los originales de impresión de los clientes.

1. En Supabase > Storage, crea un bucket **privado** llamado `artprint-images`.
2. En Storage > Settings habilita S3 y genera un par de claves S3. Copia el endpoint
   y la región exactos mostrados por Supabase.
3. En Vercel > Environment Variables añade:

   | Key | Value |
   |---|---|
   | STORAGE_DRIVER | s3 |
   | S3_BUCKET | artprint-images |
   | S3_ENDPOINT | Endpoint S3 de Supabase |
   | S3_REGION | Región mostrada por Supabase |
   | S3_ACCESS_KEY_ID | Access Key ID S3 |
   | S3_SECRET_ACCESS_KEY | Secret Access Key S3 |
   | S3_FORCE_PATH_STYLE | true |

   Guarda las claves únicamente como secretos del servidor, no en GitHub.
4. Redeploy de la rama actualizada. Sube una foto y un mockup, guarda, reabre
   el producto y comprueba que persistan después de otro despliegue.

Las credenciales reales aún no están configuradas por esta entrega. Si antiguos
archivos se guardaron en el disco temporal de Vercel, puede ser necesario
volver a subirlos; activar S3 no recupera objetos que desaparecieron.

Documentación:
- https://supabase.com/docs/guides/storage/s3/authentication
- https://vercel.com/docs/functions/limitations

## Respaldo ante errores de autenticación

Si S3 devuelve InvalidAccessKeyId o SignatureDoesNotMatch, la carga nueva pasa
a PostgreSQL (esquema artprint_private, migración 20261230150000). Se conserva
la autorización de cada archivo. El límite acumulado es de 48 MiB para catálogo
y 16 MiB para otras cargas. No se borran imágenes al llenarse. La reserva ocupa
espacio de base de datos y no sincroniza automáticamente los archivos con S3.
Las lecturas usan el prefijo reserve/ incluso si se recupera S3.

En Logs de Vercel, S3_AUTH_FAILED_USING_RESERVE indica que debe revisarse el
par de credenciales de la misma clave S3, región y endpoint del mismo proyecto.
Después de corregir la configuración en Production, desplegar y comprobar que
una carga nueva devuelve 201 sin ese aviso y aparece en el bucket. Los objetos
antiguos guardados solo en S3 requieren acceso a ese servicio.

El QR Bre-B se muestra solo en pedidos Nequi pendientes con la llave 3105880340.
Si cambia el titular o el número, revisar el QR antes de volver a habilitarlo.
El administrador debe comprobar el abono real antes de confirmar el pedido.
