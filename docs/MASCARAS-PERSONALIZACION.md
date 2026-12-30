# ArtPrint: máscaras de recorte y zonas protegidas

No requiere servicios de IA, librerías nuevas ni migraciones de base de datos. Los contornos se guardan en los metadatos del producto. El personalizador se carga bajo demanda como antes.

## Configurar un producto (carcasa, camiseta, mug, llavero, etc.)

1. Inicia ArtPrint con `INICIAR-ARTPRINT.cmd` y abre el panel de administración.
2. En **Productos**, edita el producto o crea uno nuevo. En una referencia de carcasa pendiente, usa **Activar referencia**.
3. Sube una foto exacta del producto sin diseño. Usa una foto frontal sin perspectiva, del producto real, con la proporción correcta.
4. En **Vistas, formas y zonas de diseño**, selecciona la vista (frente, espalda, manga, envolvente, etc.) y el área.
5. Elige la forma imprimible: rectángulo, esquinas redondeadas, círculo, óvalo o contorno libre. Ajusta posición y tamaño arrastrando el área; en contorno libre mueve los puntos. (+) añade un punto entre dos; Supr elimina el punto seleccionado. Usa las pestañas para elegir qué zona se está ajustando.
6. Pulsa **Añadir zona protegida** y elige su forma. Puedes configurar hasta 12 zonas sin impresión por área (cámaras, lentes, asas, costuras). Las zonas superpuestas siguen protegidas.
7. Introduce el **ancho y alto físicos en cm** de la zona imprimible, no de toda la foto. Verifica el borde y guarda. Para que exista una máscara estricta también en un área rectangular, deja desactivado “Permitir diseño fuera del área”. Las formas no rectangulares siempre se recortan.
8. Abre el producto como cliente, carga una foto, usa **Rellenar área**, mueve, escala o gira. Los huecos no se imprimen.

## Importar una plantilla transparente (Photoshop u otro editor)

- Prepara un PNG o WEBP con la misma composición y relación ancho/alto que la foto base. Deja opaca exclusivamente la superficie imprimible; el exterior y los huecos deben ser transparentes.
- En el calibrador, pulsa **Importar máscara PNG** (también admite WEBP). Si el mockup ya tiene transparencia útil, pulsa **Detectar transparencia**.
- El análisis local propone un contorno poligonal y huecos. No reconoce automáticamente una cámara opaca, tela, materiales ni perspectiva a partir de una foto JPG normal.
- Pulsa **Aplicar sugerencia (reemplaza zonas)**, revisa los puntos y guarda. Conserva el archivo maestro: la detección aproxima el contorno a un máximo de 64 vértices por zona. Si la transparencia tiene contornos ambiguos o islas independientes, utiliza el contorno manual.
- La imagen importada como máscara se procesa en el navegador; no se sube ni se almacena como archivo adicional.

## Arte para revisión de pedidos nuevos

En **Administración > Diseños** se puede descargar un **borrador PNG transparente** por zona del pedido, con medidas configuradas, densidad de 300 ppp o 150 ppp y opción de espejo. El PNG no contiene el mockup y sí respeta las zonas protegidas. Se utilizan las capas originales del comprador y el contorno guardado al crear el pedido. El panel limita la exportación a 24 millones de píxeles para no bloquear el navegador; para formatos mayores prepara el archivo en tu programa de diseño.

El PNG no sustituye la revisión humana: confirma dimensiones, tolerancias, resolución original, perfil de color, orientación y sangrado; los cambios manuales realizados después de pedir no se incorporan automáticamente. La prueba final se publica siguiendo el flujo de aprobación existente. Los vasos/mugs siguen usando una vista 2D, no una proyección 3D de una superficie curva. Los pedidos antiguos sin instantánea de geometría no tienen este nuevo botón; no se reconstruye su máscara con la configuración actual.

## Compatibilidad

Las máscaras anteriores se siguen leyendo; un área circular antigua conservaba una forma elíptica y se mantiene como óvalo. La calibración ahora usa la proporción registrada del mockup para alinear administración y cliente. Si tenías un borrador de personalización anterior a esta actualización, vuelve a revisar posición y tamaño antes de comprar. El cliente puede elegir una capa aunque quede temporalmente fuera del área.
