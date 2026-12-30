-- Six private starting points. Zero price and zero stock until the owner edits them.
DO $$
DECLARE
  item RECORD;
  pid TEXT;
  cid TEXT;
  aid TEXT;
  meta JSONB;
BEGIN
  FOR item IN SELECT * FROM (VALUES
    ('camiseta','Camiseta personalizada','textiles','Textiles','TEXTILE','Blanca M','Poliéster','M',27,25,46,56,23,28,'RECTANGLE',0,'Lleva tu foto o ilustración favorita al frente de una camiseta blanca.'),
    ('llavero','Llavero redondo','accesorios','Accesorios','ACCESSORY','Redondo','MDF','5 cm',29,51,41,41,5,5,'CIRCLE',0,'Personaliza el frente circular con una foto, un nombre o un logo.'),
    ('carcasa','Carcasa personalizada iPhone 11','carcasas','Carcasas','CASE','Rígida 2D','Polímero','iPhone 11',27.7,6.7,43.8,84.4,7,14,'ROUNDED',17,'Personaliza la parte posterior y conserva libre la abertura de la cámara.'),
    ('mug','Mug blanco personalizado','mugs-termos','Mugs, vasos y termos','DRINKWARE','Blanco 11 oz','Cerámica','11 oz',15,19,50,61,8,9,'RECTANGLE',0,'Agrega tu foto o mensaje en la cara visible del mug, dejando libre el asa.'),
    ('termo','Termo personalizado','mugs-termos','Mugs, vasos y termos','DRINKWARE','Blanco 20 oz','Acero inoxidable','20 oz',34,16,32,74,7,16,'RECTANGLE',0,'Agrega un diseño vertical en el frente de tu termo blanco.'),
    ('cojin','Cojín personalizado','textiles','Textiles','TEXTILE','Cuadrado','Poliéster','40 × 40 cm',16,16,68,68,30,30,'ROUNDED',6,'Convierte tu foto o ilustración en el diseño central de un cojín cuadrado.')
  ) AS t(code,title,category,category_name,kind,variant,material,measure,x,y,w,h,cmw,cmh,shape,radius,description)
  LOOP
    pid := 'ap-base-' || item.code;
    aid := pid || '-area';
    IF EXISTS (SELECT 1 FROM "Product" WHERE id = pid OR slug = 'plantilla-' || item.code)
      OR EXISTS (SELECT 1 FROM "ProductVariant" WHERE sku = upper(pid)) THEN CONTINUE; END IF;
    INSERT INTO "Category" (id,slug,name,"imageUrl","updatedAt")
    VALUES ('ap-category-' || item.category,item.category,item.category_name,'/products/plantillas/' || item.code || '-foto.webp',now())
    ON CONFLICT (slug) DO NOTHING;
    SELECT id INTO cid FROM "Category" WHERE slug=item.category;
    meta := jsonb_build_object('productType',item.kind,'leadTime','Por confirmar','techniques',jsonb_build_array('Sublimación'),
      'mockupStatus','CALIBRATED','activePrintAreaIds',jsonb_build_array(aid),
      'printAreaShapes',jsonb_build_object(aid,jsonb_build_object('shape',item.shape,'radius',item.radius)));
    IF item.code='carcasa' THEN
      meta := meta || jsonb_build_object('brand','Apple','series','iPhone 11','deviceModel','iPhone 11',
        'printExclusions',jsonb_build_object(aid,jsonb_build_array(jsonb_build_object('id',pid || '-camera','name','Cámara',
        'x',29,'y',8,'width',20,'height',21,'shape','ROUNDED','radius',28))));
    ELSIF item.code='llavero' THEN
      meta := meta || jsonb_build_object('printExclusions',jsonb_build_object(aid,jsonb_build_array(jsonb_build_object(
        'id',pid || '-ring','name','Argolla','x',47,'y',50,'width',5,'height',6,'shape','CIRCLE'))));
    END IF;
    INSERT INTO "Product" (id,"categoryId",name,slug,"shortDescription",description,"basePrice",status,metadata,"updatedAt")
    VALUES (pid,cid,item.title,'plantilla-' || item.code,item.description,item.description,0,'DRAFT',meta,now());
    INSERT INTO "ProductVariant" (id,"productId",sku,name,color,"colorHex",size,material,technique,"updatedAt")
    VALUES (pid || '-variant',pid,upper(pid),item.variant,'Blanco','#FFFFFF',item.measure,item.material,'Sublimación',now());
    INSERT INTO "Inventory" (id,"variantId",tracked,quantity,"updatedAt") VALUES(pid || '-stock',pid || '-variant',true,0,now());
    INSERT INTO "ProductImage" (id,"productId",url,alt) VALUES(pid || '-photo',pid,'/products/plantillas/' || item.code || '-foto.webp',item.title);
    INSERT INTO "Mockup" (id,"productId",name,view,"imageUrl","widthPx","heightPx","updatedAt")
    VALUES (pid || '-base',pid,CASE WHEN item.code='carcasa' THEN 'Posterior' ELSE 'Frente' END,
      (CASE WHEN item.code='carcasa' THEN 'BACK' ELSE 'FRONT' END)::"MockupView",'/products/plantillas/' || item.code || '-base.webp',508,508,now());
    INSERT INTO "PrintArea" (id,"mockupId",name,x,y,width,height,"realWidthCm","realHeightCm")
    VALUES (aid,pid || '-base','Área principal',item.x,item.y,item.w,item.h,item.cmw,item.cmh);
  END LOOP;
END $$;
