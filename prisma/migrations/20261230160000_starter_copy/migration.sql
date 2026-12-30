-- Example COP prices only on untouched private starter rows. Never change inventory or visibility.
UPDATE "Product" AS p
SET name = s.title, "basePrice" = s.price, "shortDescription" = s.summary,
    description = s.summary || ' ' || s.idea, "updatedAt" = CURRENT_TIMESTAMP
FROM (VALUES
 ('camiseta', 'Camiseta blanca personalizada', 22000, 'Lleva tu ilustración favorita o una frase en el frente de una camiseta blanca.', '¿Van a celebrar en grupo? Combina un diseño común con el apodo de cada persona. Consulta tallas y cantidades antes de encargar.'),
 ('mug', 'Mug de cerámica con foto · 11 oz', 18000, 'Convierte el primer café del día en un recuerdo con una foto y una frase.', 'Para un aniversario, combina la fecha en que se conocieron con una frase que solo ustedes entiendan. El diseño va en la cara frontal del mug blanco.'),
 ('termo', 'Termo personalizado con nombre · 20 oz', 34000, 'Dale tu estilo a un termo de acero inoxidable con un diseño vertical.', 'Para la oficina, prueba tus iniciales en tu color favorito. Para tu equipo, combina el logo del negocio con el nombre de cada integrante.'),
 ('carcasa', 'Carcasa rígida personalizada · iPhone 11', 28000, 'Haz tuya la parte posterior de tu carcasa con una foto, iniciales o una ilustración.', 'Prueba un retrato de tu mascota sobre un fondo de color. Revisa que el diseño deje libre la cámara. Esta referencia corresponde al iPhone 11, sin Pro ni Pro Max.'),
 ('llavero', 'Llavero redondo de MDF · 5 cm', 8000, 'Lleva una fecha especial o una foto favorita en un llavero circular.', '¿Buscas un detalle para invitados? Elige iniciales y una fecha corta. Centra el diseño para dejar libre el espacio de la argolla.'),
 ('cojin', 'Cojín con foto y dedicatoria · 40 × 40 cm', 35000, 'Regala un abrazo con una foto familiar o el retrato de una mascota en un cojín cuadrado.', 'Para un cumpleaños, elige una foto con buena luz y agrega una dedicatoria corta en el centro. Revisa la vista previa antes de agregarlo al carrito.')
) AS s(code,title,price,summary,idea)
WHERE p.id = 'ap-base-' || s.code AND p.slug = 'plantilla-' || s.code
  AND p.status = 'DRAFT' AND p."basePrice" = 0 AND p."createdAt" = p."updatedAt";
