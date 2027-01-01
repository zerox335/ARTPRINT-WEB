-- New retail references. No supplier stock is assumed. Existing items stay intact.
DO $catalog$
DECLARE
  rec jsonb; opt jsonb; pid text; cid text; cat text; cname text; kind text;
  title text; detail text; img text; photo text; variant_id text; pos int;
  price int; w float; h float; rw float; rh float; x0 float; y0 float;
  tech text; custom boolean; measure text; variant_name text;
BEGIN
 FOR rec IN SELECT value FROM jsonb_array_elements($rows$[
["t0","Botilito Star","termo",[["Azul",35000],["Rosa",35000]],"","botilito-star-ap-t0"],
["t2","Caramañola bicolor con tapa de bambú","termo",[["Estándar",42000]],"","caramanola-bicolor-con-tapa-de-bambu-ap-t2"],
["t3","Termo infantil de animalitos","termo",[["Panda",57000],["Gallina",57000],["Dinosaurio",57000],["Capibara",57000]],"","termo-infantil-de-animalitos-ap-t3"],
["t7","Termo con asa y pitillo tipo Stanley","termo",[["Rosado",71000],["Azul claro",71000]],"","termo-con-asa-y-pitillo-tipo-stanley-ap-t7"],
["t8","Set de termo tintero con estuche","termo",[["Estándar",58000]],"","set-de-termo-tintero-con-estuche-ap-t8"],
["t9","Lata metálica para bebidas","termo",[["375 ml con pitillo",43000],["500 ml con pitillo",47000],["280 ml con pitillo",42000],["Clásica",34000]],"","lata-metalica-para-bebidas-ap-t9"],
["t12","Mug de metal de doble pared","mug",[["Estándar",58000]],"","mug-de-metal-de-doble-pared-ap-t12"],
["t13","Botilito infantil","termo",[["Rosado",42000]],"","botilito-infantil-ap-t13"],
["t14","Botella deportiva de rosca · 750 ml","termo",[["Gris",35000],["Azul",41000],["Fucsia",41000],["Naranja",35000]],"","botella-deportiva-de-rosca-750-ml-ap-t14"],
["t15","Termo de acero con botón · 500 ml","termo",[["Verde",55000],["Rosado",55000],["Negro",55000],["Blanco",55000]],"","termo-de-acero-con-boton-500-ml-ap-t15"],
["t17","Botella metálica Ram","termo",[["Estándar",40000]],"","botella-metalica-ram-ap-t17"],
["t18","Botella metálica de rosca · 750 ml","termo",[["Negro",41000],["Azul",41000],["Rojo",41000]],"","botella-metalica-de-rosca-750-ml-ap-t18"],
["t21","Botella deportiva con pitillo","termo",[["Azul",39000],["Azul claro",39000],["Rojo",39000],["Tapa de color a consultar",39000]],"","botella-deportiva-con-pitillo-ap-t21"],
["t29","Caramañola mágica · 600 ml","termo",[["Azul",34000]],"","caramanola-magica-600-ml-ap-t29"],
["t30","Botella deportiva con gancho · 600 ml","termo",[["Estándar",36000]],"","botella-deportiva-con-gancho-600-ml-ap-t30"],
["t31","Termo con tapa transparente · 750 ml","termo",[["Morado",55000],["Azul ártico",55000],["Rosado",55000]],"","termo-con-tapa-transparente-750-ml-ap-t31"],
["t34","Termo con oreja y pitillo","termo",[["Blanco",50000],["Azul",50000],["Verde",50000],["Rosado",50000]],"","termo-con-oreja-y-pitillo-ap-t34"],
["t38","Termo automático con pitillo · 750 ml","termo",[["Blanco con tapa gris",47000]],"","termo-automatico-con-pitillo-750-ml-ap-t38"],
["t39","Termo osito con pitillo y rosca","termo",[["Rosado",48000],["Morado",50000],["Crema",50000],["Azul",50000]],"","termo-osito-con-pitillo-y-rosca-ap-t39"],
["t44","Termo viajero tipo Stanley · 40 oz","termo",[["Menta",81000],["Blanco",83000]],"","termo-viajero-tipo-stanley-40-oz-ap-t44"],
["t45","Caramañola bicolor · 600 ml","termo",[["Clásica",29000],["Rosado",29000]],"","caramanola-bicolor-600-ml-ap-t45"],
["t46","Botella Sport","termo",[["Estándar",43000]],"","botella-sport-ap-t46"],
["t47","Botilito de metal con botón","termo",[["Rosado",42000],["Verde",38000],["Azul",42000]],"","botilito-de-metal-con-boton-ap-t47"],
["t50","Botella clásica","termo",[["Estándar",33000]],"","botella-clasica-ap-t50"],
["t53","Termo deportivo · 800 ml","termo",[["Rosado con tapa negra",53000],["Verde",53000],["Verde con tapa negra",53000],["Blanco",53000],["Lila",53000],["Rosado",53000]],"","termo-deportivo-800-ml-ap-t53"],
["t59","Termo deportivo bicolor · 800 ml","termo",[["Azul cielo y rosado",50000],["Lila y aguamarina",53000],["Verde y azul",53000],["Blanco y rosado",53000]],"","termo-deportivo-bicolor-800-ml-ap-t59"],
["t63","Termo Vacuum · 550 ml","termo",[["Estándar",53000]],"","termo-vacuum-550-ml-ap-t63"],
["t64","Termo tintero tipo bala","termo",[["Estándar",48000]],"","termo-tintero-tipo-bala-ap-t64"],
["t65","Termo delgado con pitillo","termo",[["Estándar",58000]],"","termo-delgado-con-pitillo-ap-t65"],
["t66","Termo con tapa tintero · 500 ml","termo",[["Estándar",55000]],"","termo-con-tapa-tintero-500-ml-ap-t66"],
["t67","Botella de acero inoxidable","termo",[["Estándar",61000]],"","botella-de-acero-inoxidable-ap-t67"],
["t68","Botella deportiva de rosca transparente","termo",[["Estándar",38000]],"","botella-deportiva-de-rosca-transparente-ap-t68"],
["t69","Termo inteligente de botón","termo",[["Estándar",50000]],"","termo-inteligente-de-boton-ap-t69"],
["t70","Termo deportivo con gancho","termo",[["Gris",36000]],"","termo-deportivo-con-gancho-ap-t70"],
["t71","Caramañola en tonos pastel","termo",[["Azul claro",28000],["Amarillo claro",28000],["Verde menta",28000],["Lila",28000],["Rosa pastel",28000]],"","caramanola-en-tonos-pastel-ap-t71"],
["t76","Termo con botón y tapa de color","termo",[["Estándar",39000]],"","termo-con-boton-y-tapa-de-color-ap-t76"],
["t77","Botella de vidrio opalizado","termo",[["Azul",42000],["Tornasol",42000],["Blanco",42000],["Verde",24000],["Rojo",42000]],"","botella-de-vidrio-opalizado-ap-t77"],
["t81","Termo premium con tapa digital","termo",[["Estándar",50000]],"","termo-premium-con-tapa-digital-ap-t81"],
["t83","Botella de vidrio y bambú","termo",[["Azul",45000],["Verde menta",45000],["Clásica",42000],["Opalizada",42000],["Verde",45000]],"","botella-de-vidrio-y-bambu-ap-t83"],
["t87","Termo viajero de acero inoxidable","termo",[["Estándar",48000]],"","termo-viajero-de-acero-inoxidable-ap-t87"],
["t90","Botella de vidrio con pitillo bicolor","termo",[["Amarillo y verde",48000],["Fucsia y azul",48000],["Verde y fucsia",48000]],"","botella-de-vidrio-con-pitillo-bicolor-ap-t90"],
["t94","Caramañola blanca","termo",[["Estándar",28000]],"","caramanola-blanca-ap-t94"],
["m0","Mug blanco con ventana mágica","mug",[["Estándar",24000]],"","mug-blanco-con-ventana-magica-ap-m0"],
["m2","Vaso vinero de acero de doble pared","vaso",[["Estándar",53000]],"","vaso-vinero-de-acero-de-doble-pared-ap-m2"],
["m3","Mug de vidrio opalizado con tapa","mug",[["Gris",42000],["Verde menta",42000],["Azul",42000]],"","mug-de-vidrio-opalizado-con-tapa-ap-m3"],
["m4","Paquete de 36 mugs blancos · 11 oz","mug",[["Económico",540000],["Extra",600000]],"","paquete-de-36-mugs-blancos-11-oz-ap-m4"],
["m6","Mug con cuchara y base de bambú · 6 oz","mug",[["Estándar",31000]],"","mug-con-cuchara-y-base-de-bambu-6-oz-ap-m6"],
["m7","Mug con asa e interior pastel","mug",[["Menta",20000],["Lila",20000]],"","mug-con-asa-e-interior-pastel-ap-m7"],
["m8","Mug mágico con brillo y asa de corazón","mug",[["Estándar",26000]],"","mug-magico-con-brillo-y-asa-de-corazon-ap-m8"],
["m9","Mug con calentador","mug",[["Estándar",47000]],"","mug-con-calentador-ap-m9"],
["m10","Taza tintero con plato","mug",[["Verde",31000],["Rosado",31000],["Negro",31000],["Menta",31000],["Rojo",31000]],"","taza-tintero-con-plato-ap-m10"],
["m11","Mug mágico con asa de corazón","mug",[["Rojo",26000]],"","mug-magico-con-asa-de-corazon-ap-m11"],
["m12","Mug blanco con base de corcho","mug",[["Estándar",28000]],"","mug-blanco-con-base-de-corcho-ap-m12"],
["m13","Mug con detalles dorados","mug",[["11 oz",28000],["12 oz",30000]],"","mug-con-detalles-dorados-ap-m13"],
["m14","Mug con base de bambú","mug",[["Estándar",28000]],"","mug-con-base-de-bambu-ap-m14"],
["m19","Juego de mugs apilables","mug",[["4 de 5 oz con caja",53000],["2 de 5 oz",45000],["2 de 6 oz",45000],["4 de 6 oz",53000]],"","juego-de-mugs-apilables-ap-m19"],
["m21","Mug cerámico estilo peltre","mug",[["Negro",23000],["Azul Oscuro",23000]],"","mug-ceramico-estilo-peltre-ap-m21"],
["m23","Mug pastel","mug",[["6 oz · Menta",24000],["6 oz · Rosa Pastel",24000],["6 oz · Verde Pastel",24000],["6 oz · Azul Claro pastel",24000],["6 oz · Amarillo Pastel",24000],["11 oz · Menta",24000],["11 oz · Rosa Pastel",24000],["11 oz · Azul Pastel",24000],["11 oz · Verde Pastel",24000],["11 oz · Amarillo Pastel",24000]],"","mug-pastel-ap-m23"],
["m26","Mug con soporte para celular","mug",[["Estándar",37000]],"","mug-con-soporte-para-celular-ap-m26"],
["m27","Mug corazón con silicona pastel","mug",[["Rosa Pastel",31000],["Azul Pastel",31000],["Verde Pastel",31000],["Amarillo Pastel",31000]],"","mug-corazon-con-silicona-pastel-ap-m27"],
["m28","Mug de orejitas con tapa de rosca","mug",[["Estándar",37000]],"","mug-de-orejitas-con-tapa-de-rosca-ap-m28"],
["m29","Mug mágico · 11 oz","mug",[["Brillante",24000],["Mate",22000]],"","mug-magico-11-oz-ap-m29"],
["m30","Caja para regalo de mug","caja",[["Ventana y manija",5000],["Blanca con manija",3000]],"","caja-para-regalo-de-mug-ap-m30"],
["m32","Mug con detalles plateados · 11 oz","mug",[["Estándar",27000]],"","mug-con-detalles-plateados-11-oz-ap-m32"],
["m33","Mug de corazón con interior de color","mug",[["Rojo",24000],["Negro",24000],["Naranja",24000],["Azul",24000],["Verde Claro",24000],["Amarillo",24000],["Rosado",24000],["Azul Oscuro",24000]],"","mug-de-corazon-con-interior-de-color-ap-m33"],
["m34","Mini mug mágico · 6 oz","mug",[["Estándar",25000]],"","mini-mug-magico-6-oz-ap-m34"],
["m35","Mug con asa de conejo","mug",[["Estándar",33000]],"","mug-con-asa-de-conejo-ap-m35"],
["m36","Taza tintero clásica con plato","mug",[["Estándar",33000]],"","taza-tintero-clasica-con-plato-ap-m36"],
["m37","Mug con asa de balón · 11 oz","mug",[["Estándar",24000]],"","mug-con-asa-de-balon-11-oz-ap-m37"],
["m38","Mug clásico blanco · 11 oz","mug",[["Extra",19000],["Económico",18000]],"","mug-clasico-blanco-11-oz-ap-m38"],
["m39","Mugs para pareja con asas de corazón","mug",[["Mágicos",42000],["Rojo",36000],["Clásicos",33000]],"","mugs-para-pareja-con-asas-de-corazon-ap-m39"],
["m41","Mug mágico con base y tapa de silicona","mug",[["Rojo",28000],["Naranja",28000],["Azul",28000],["Verde Claro",28000],["Amarillo",28000],["Rosado",28000],["Azul Oscuro",28000],["Fucsia",28000],["Verde",28000]],"","mug-magico-con-base-y-tapa-de-silicona-ap-m41"],
["m42","Mug mágico brillante con escarcha · 11 oz","mug",[["Estándar",26000]],"","mug-magico-brillante-con-escarcha-11-oz-ap-m42"],
["m43","Mug con cuchara y silicona","mug",[["Blanco",30000],["Rojo",30000],["Negro",30000],["Naranja",30000],["Verde Claro",30000],["Amarillo",30000],["Rosado",30000],["Azul Oscuro",30000],["Azul Cielo",30000],["Morado",30000],["Verde",30000]],"","mug-con-cuchara-y-silicona-ap-m43"],
["m44","Mug de vidrio con escarcha · 11 oz","mug",[["Estándar",25000]],"","mug-de-vidrio-con-escarcha-11-oz-ap-m44"],
["m46","Copa tequilera","copa",[["Opalizada",21000],["3 oz",21000]],"","copa-tequilera-ap-m46"],
["m47","Set de taza con plato y cuchara · 5 oz","mug",[["Estándar",32000]],"","set-de-taza-con-plato-y-cuchara-5-oz-ap-m47"],
["m48","Vaso alto de vidrio con pitillo y bambú · 330 ml","vaso",[["Estándar",32000]],"","vaso-alto-de-vidrio-con-pitillo-y-bambu-330-ml-ap-m48"],
["m49","Mug cervecero de cerámica · 22 oz","mug",[["Estándar",65000]],"","mug-cervecero-de-ceramica-22-oz-ap-m49"],
["m51","Copa para aguardiente","copa",[["Opalizada",19000],["1,5 oz",21000]],"","copa-para-aguardiente-ap-m51"],
["m52","Mug cónico blanco · 12 oz","mug",[["Estándar",24000]],"","mug-conico-blanco-12-oz-ap-m52"],
["m53","Mug en peltre con borde negro","mug",[["Rosado",33000],["Verde oscuro 9 oz",33000],["Morado 9 oz",33000],["Amarillo claro 9 oz",33000],["Rosa pastel 9 oz",33000],["Celeste 9 oz",33000],["Turquesa 9 oz",33000]],"","mug-en-peltre-con-borde-negro-ap-m53"],
["m54","Mug opalizado con tapa de silicona","mug",[["Rosado",42000]],"","mug-opalizado-con-tapa-de-silicona-ap-m54"],
["m55","Mug redondo con cuchara e interior de color","mug",[["Rojo",26000],["Negro",26000],["Naranja",26000],["Verde Claro",26000],["Amarillo",26000],["Rosado",26000],["Azul Oscuro",26000],["Verde",26000],["Azul Claro",26000]],"","mug-redondo-con-cuchara-e-interior-de-color-ap-m55"],
["m57","Mug metalizado · 11 oz","mug",[["Perlado",26000],["Espejo",25000]],"","mug-metalizado-11-oz-ap-m57"],
["m59","Copa opalizada para aguardiente con base de color","copa",[["Rojo",19000],["Negro",19000],["Naranja",19000],["Azul",19000],["Amarillo",19000],["Azul Rey",19000],["Fucsia",19000],["Amarillo Ocre",19000],["Verde",19000]],"","copa-opalizada-para-aguardiente-con-base-de-color-ap-m59"],
["m60","Mug escarchado · 11 oz","mug",[["Estándar",26000]],"","mug-escarchado-11-oz-ap-m60"],
["m61","Copa tequilera opalizada con base de color","copa",[["Rojo",21000],["Naranja",21000],["Azul",21000],["Amarillo",21000],["Azul Oscuro",21000],["Azul Rey",21000],["Fucsia",21000],["Amarillo Ocre",21000],["Verde",21000]],"","copa-tequilera-opalizada-con-base-de-color-ap-m61"],
["m62","Mug con interior y asa de color","mug",[["Rojo",20000],["Negro",20000],["Naranja",20000],["Azul",20000],["Verde Claro",20000],["Amarillo",20000],["Cafe",20000],["Rosado",20000],["Azul Oscuro",20000],["Morado",20000],["Verde",20000],["Vinotinto",20000],["Aguamarina",20000],["Verde Azulado",20000]],"","mug-con-interior-y-asa-de-color-ap-m62"],
["m64","Mug de doble vidrio con bambú","mug",[["Estándar",34000]],"","mug-de-doble-vidrio-con-bambu-ap-m64"],
["m67","Vaso con pitillo y tapa de bambú","vaso",[["Vidrio",38000],["Opalizado",45000]],"","vaso-con-pitillo-y-tapa-de-bambu-ap-m67"],
["m70","Mug de peltre con borde plateado","mug",[["Blanco 4 oz",25000],["Amarillo",33000],["Plateado con brillo",38000],["Blanco 6 oz",30000],["Azul claro",35000],["Amarillo pastel",33000],["Menta",33000],["Rosa pastel",33000]],"","mug-de-peltre-con-borde-plateado-ap-m70"],
["m71","Lámpara opalizada con fondo de color","luz",[["Rojo",43000],["Naranja",43000],["Fucsia",43000],["Verde",43000]],"","lampara-opalizada-con-fondo-de-color-ap-m71"],
["m72","Mug cónico con tapa de silicona","mug",[["Estándar",32000]],"","mug-conico-con-tapa-de-silicona-ap-m72"],
["m75","Mug mágico con cuchara e interior de color","mug",[["Estándar",28000]],"","mug-magico-con-cuchara-e-interior-de-color-ap-m75"],
["m79","Mug de porcelana con espejo","mug",[["Estándar",37000]],"","mug-de-porcelana-con-espejo-ap-m79"],
["m80","Mug mágico de peltre","mug",[["Clásico",40000],["Con brillo",33000]],"","mug-magico-de-peltre-ap-m80"],
["m82","Mug mágico cielo nocturno","mug",[["Estándar",27000]],"","mug-magico-cielo-nocturno-ap-m82"],
["m84","Mug negro con ventana blanca","mug",[["Estándar",26000]],"","mug-negro-con-ventana-blanca-ap-m84"],
["m86","Mug opalizado con base neón · 11 oz","mug",[["Rojo",25000],["Negro",25000],["Naranja",25000],["Azul",25000],["Amarillo",25000],["Morado",25000],["Fucsia",25000],["Verde",25000]],"","mug-opalizado-con-base-neon-11-oz-ap-m86"],
["m89","Mini mug con interior de color · 6 oz","mug",[["Rojo",20000],["Negro",20000],["Naranja",20000],["Azul",20000],["Verde Claro",20000],["Amarillo",20000],["Cafe",20000],["Rosado",20000],["Azul Oscuro",20000],["Verde Oscuro",20000]],"","mini-mug-con-interior-de-color-6-oz-ap-m89"],
["m90","Mug blanco de peltre con borde de color","mug",[["Rojo",33000],["Azul",33000],["Amarillo",33000],["Rosado",33000],["Plateado",28000],["Negro",28000],["Azul Oscuro",28000]],"","mug-blanco-de-peltre-con-borde-de-color-ap-m90"],
["m91","Mug cervecero opalizado de color","mug",[["Rojo",32000],["Negro",32000],["Naranja",32000],["Azul",32000],["Morado",32000],["Amarillo Neón",32000],["Fucsia Neón",32000],["Verde Neón",32000]],"","mug-cervecero-opalizado-de-color-ap-m91"],
["m92","Mug neón · 11 oz","mug",[["Rojo",24000],["Morado",24000],["Amarillo Neón",24000],["Naranja Neón",24000],["Fucsia Neón",24000],["Verde Neón",24000],["Azul Neón",24000]],"","mug-neon-11-oz-ap-m92"],
["m93","Mug opalizado · 11 oz","mug",[["Estándar",24000]],"","mug-opalizado-11-oz-ap-m93"],
["m94","Mug luminoso · 11 oz","mug",[["Estándar",26000]],"","mug-luminoso-11-oz-ap-m94"],
["m98","Mug corazón con tapa y base de silicona","mug",[["Blanco",26000],["Rojo",26000],["Negro",26000],["Naranja",26000],["Azul",26000],["Verde Claro",26000],["Amarillo",26000],["Rosado",26000],["Azul Oscuro",26000],["Fucsia",26000],["Verde",26000]],"","mug-corazon-con-tapa-y-base-de-silicona-ap-m98"],
["m102","Mug opalizado con pitillo y tapa","mug",[["Estándar",28000]],"","mug-opalizado-con-pitillo-y-tapa-ap-m102"],
["m103","Mini mug blanco · 6 oz","mug",[["Estándar",19000]],"","mini-mug-blanco-6-oz-ap-m103"],
["m105","Mug cervecero opalizado · 16 oz","mug",[["Estándar",28000]],"","mug-cervecero-opalizado-16-oz-ap-m105"],
["r0","Retablo MDF con aluminio sublimado · 10 × 15 cm","mdf",[["Aluminio 0,45 mm",25000],["Aluminio 1 mm",35000]],"10 × 15","retablo-mdf-con-aluminio-sublimado-10-15-cm-ap-r0"],
["a0","Lámina sin impresión de aluminio de 1 mm · 10 × 15 cm","alu",[["Sin impresión",14000]],"10 × 15","lamina-sin-impresion-de-aluminio-de-1-mm-10-15-cm-ap-a0"],
["r1","Retablo MDF con aluminio sublimado · 20 × 30 cm","mdf",[["Aluminio 0,45 mm",50000],["Aluminio 1 mm",70000]],"20 × 30","retablo-mdf-con-aluminio-sublimado-20-30-cm-ap-r1"],
["a1","Lámina sin impresión de aluminio de 1 mm · 20 × 30 cm","alu",[["Sin impresión",30000]],"20 × 30","lamina-sin-impresion-de-aluminio-de-1-mm-20-30-cm-ap-a1"],
["r2","Retablo MDF con aluminio sublimado · 30 × 40 cm","mdf34",[["Aluminio 0,45 mm",85000],["Aluminio 1 mm",115000]],"30 × 40","retablo-mdf-con-aluminio-sublimado-30-40-cm-ap-r2"],
["a2","Lámina sin impresión de aluminio de 1 mm · 30 × 40 cm","alu34",[["Sin impresión",55000]],"30 × 40","lamina-sin-impresion-de-aluminio-de-1-mm-30-40-cm-ap-a2"],
["r3","Retablo MDF con aluminio sublimado · 40 × 60 cm","mdf",[["Aluminio 0,45 mm",145000],["Aluminio 1 mm",195000]],"40 × 60","retablo-mdf-con-aluminio-sublimado-40-60-cm-ap-r3"],
["a3","Lámina sin impresión de aluminio de 1 mm · 40 × 60 cm","alu",[["Sin impresión",95000]],"40 × 60","lamina-sin-impresion-de-aluminio-de-1-mm-40-60-cm-ap-a3"],
["rosa","Lámpara portarretrato con rosa eterna","rosa",[["Morada · por confirmar",75000],["Blanca",75000]],"","lampara-portarretrato-con-rosa-eterna-ap-rosa"],
["id","Carnet empresarial personalizado","id",[["Una cara",15000],["Doble cara",20000]],"","carnet-empresarial-personalizado-ap-id"],
["a0s","Lámina sublimada de aluminio de 1 mm · 10 × 15 cm","alu",[["Sublimada",22000]],"10 × 15","lamina-sublimada-de-aluminio-de-1-mm-10-15-cm-ap-a0s"],
["a1s","Lámina sublimada de aluminio de 1 mm · 20 × 30 cm","alu",[["Sublimada",45000]],"20 × 30","lamina-sublimada-de-aluminio-de-1-mm-20-30-cm-ap-a1s"],
["a2s","Lámina sublimada de aluminio de 1 mm · 30 × 40 cm","alu34",[["Sublimada",80000]],"30 × 40","lamina-sublimada-de-aluminio-de-1-mm-30-40-cm-ap-a2s"],
["a3s","Lámina sublimada de aluminio de 1 mm · 40 × 60 cm","alu",[["Sublimada",140000]],"40 × 60","lamina-sublimada-de-aluminio-de-1-mm-40-60-cm-ap-a3s"]
]$rows$::jsonb)
 LOOP
  pid := 'ap27-' || (rec->>0);
  IF EXISTS (SELECT FROM "Product" WHERE id=pid OR slug=rec->>5) THEN CONTINUE; END IF;
  title := rec->>1; kind := rec->>2; measure := nullif(rec->>4,'');
  SELECT min((value->>1)::int) INTO price FROM jsonb_array_elements(rec->3);
  cat := 'mugs-termos'; cname := 'Mugs, vasos y termos';
  tech := 'Sublimación'; custom := kind <> 'caja' AND title NOT LIKE 'Lámina sin impresión%';
  IF NOT custom THEN tech:='Sin impresión'; END IF;
  img := '/products/estudio/' || kind || '.svg';
  x0 := 30; y0 := 28; w := 40; h := 44; rw := 8; rh := 8.8;
  detail := 'Personalízalo con una foto, un nombre o tu logo. La vista es una guía de ubicación. Confirma el modelo y el color con ArtPrint antes de pagar.';
  IF kind IN ('termo','mug') THEN
    img := '/products/plantillas/' || kind || '-base.webp';
    IF kind='termo' THEN x0:=34; y0:=16; w:=32; h:=74; rw:=7; rh:=16;
    ELSE x0:=15; y0:=19; w:=50; h:=61; rw:=8; rh:=9; END IF;
  ELSIF measure IS NOT NULL THEN
    cat := 'retablos-laminas'; cname := 'Retablos y láminas';
    rw := split_part(measure,' × ',1)::float; rh := split_part(measure,' × ',2)::float;
    h:=78; w:=h*rw/rh; x0:=(100-w)/2; y0:=11;
    detail := CASE WHEN kind LIKE 'mdf%' THEN 'Tu fotografía sublimada sobre aluminio y montada en MDF. Elige el grosor de la lámina para ver el precio.'
      WHEN custom THEN 'Tu foto sublimada en aluminio de 1 mm sin base de MDF. Ajusta el encuadre en el editor.' ELSE 'Aluminio de 1 mm sin impresión y sin base de MDF. Consulta el acabado y la disponibilidad para tu proyecto.' END;
  ELSIF kind='id' THEN
    cat:='carnets'; cname:='Carnets'; tech:='Impresión';
    w:=84; h:=53; x0:=8; y0:=23.5; rw:=8.56; rh:=5.4;
    detail:='Carnet para equipos de trabajo. Prueba el frente con tu diseño o logo. Para el reverso y los datos de cada persona, coordina la entrega de archivos con ArtPrint.';
  ELSIF kind IN ('rosa','luz','caja') THEN
    cat:='accesorios'; cname:='Accesorios';
    IF kind='rosa' THEN x0:=12; y0:=28; w:=44; h:=44; rw:=9; rh:=9;
      detail:='Una foto iluminada junto a una rosa eterna. Prueba tu encuadre y consulta el color disponible antes de pedir.';
    ELSIF kind='caja' THEN tech:='Empaque'; detail:='Agrega un empaque para regalar tu mug. Confirma la medida y el modelo antes de pedir.'; END IF;
  ELSIF kind='copa' THEN rw:=4; rh:=4.4;
  END IF;
  photo:=CASE WHEN kind IN ('termo','mug') THEN replace(img,'-base.webp','-foto.webp') ELSE img END;
  IF title ILIKE '%peltre%' THEN
    photo:='/products/mockups/mug-peltre.webp'; img:=photo; x0:=17;y0:=31;w:=53;h:=40;rw:=9;rh:=7;
  ELSIF kind='mug' AND (title ILIKE '%vidrio%' OR title ILIKE '%opalizado%') THEN
    photo:='/products/mockups/mug-vidrio-esmerilado.webp'; img:=photo; x0:=14;y0:=24;w:=53;h:=47;rw:=9;rh:=8;
  ELSIF kind='vaso' AND title ILIKE '%bambú%' THEN
    photo:='/products/mockups/vaso-vidrio-bambu.webp'; img:=photo; x0:=37;y0:=34;w:=26;h:=47;rw:=7;rh:=13;
  END IF;
  INSERT INTO "Category" (id,slug,name,"imageUrl","updatedAt",position)
  VALUES ('ap27-'||cat,cat,cname,photo,now(),8) ON CONFLICT (slug) DO NOTHING;
  SELECT id INTO cid FROM "Category" WHERE slug=cat;
  INSERT INTO "Product"(id,"categoryId",name,slug,"shortDescription",description,"basePrice",status,customizable,metadata,"updatedAt","createdAt")
  VALUES(pid,cid,title,rec->>5,detail,detail,price,'ACTIVE',custom,
    jsonb_build_object('badge','Por encargo','productType',CASE WHEN cat='mugs-termos' THEN 'DRINKWARE' ELSE 'ACCESSORY' END,
      'leadTime','Por confirmar','techniques',jsonb_build_array(tech)),now(),now()-interval '1 day');
  pos:=0;
  FOR opt IN SELECT value FROM jsonb_array_elements(rec->3) LOOP
    pos:=pos+1; variant_id:=pid||'-'||pos; variant_name:=opt->>0;
    INSERT INTO "ProductVariant"(id,"productId",sku,name,color,size,material,technique,"priceModifier","updatedAt")
    VALUES(variant_id,pid,upper(variant_id),variant_name,
      CASE WHEN variant_name ~* '(azul|rojo|rosa|blanco|negro|verde|menta|gris|lila|morado|fucsia|pastel|turquesa|amarillo|naranja|celeste|cafe|vinotinto|aguamarina|crema|tornasol)' THEN variant_name END,
      measure||' cm',CASE WHEN kind LIKE 'mdf%' THEN 'MDF + '||variant_name WHEN kind LIKE 'alu%' THEN 'Aluminio 1 mm' END,
      tech,(opt->>1)::int-price,now());
    INSERT INTO "Inventory"(id,"variantId",tracked,quantity,"updatedAt") VALUES(variant_id||'-stock',variant_id,true,0,now());
  END LOOP;
  INSERT INTO "ProductImage"(id,"productId",url,alt) VALUES(pid||'-photo',pid,photo,'Referencia ilustrativa · '||title);
  IF custom THEN
    INSERT INTO "Mockup"(id,"productId",name,view,"imageUrl","widthPx","heightPx","updatedAt")
    VALUES(pid||'-front',pid,'Frente','FRONT',img,508,508,now());
    INSERT INTO "PrintArea"(id,"mockupId",name,x,y,width,height,"realWidthCm","realHeightCm")
    VALUES(pid||'-area',pid||'-front','Frente',x0,y0,w,h,rw,rh);
  END IF;
 END LOOP;
END $catalog$;
