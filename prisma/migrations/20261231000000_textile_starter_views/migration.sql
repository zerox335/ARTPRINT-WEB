-- Only complete the existing ArtPrint starter T-shirt. Do not overwrite a saved photo,
-- print area, price, product status, existing variant, or any existing stock.
DO $$
DECLARE
  pid CONSTANT TEXT := 'ap-base-camiseta';
  pmeta JSONB;
  item RECORD;
  selected_ids JSONB;
  shapes JSONB;
  mid TEXT;
  aid TEXT;
  next_position INT;
  variant_id TEXT;
  variant_sku TEXT;
BEGIN
  SELECT COALESCE(metadata::jsonb,'{}'::jsonb) INTO pmeta FROM "Product"
    WHERE id=pid AND customizable AND status <> 'ARCHIVED' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF pmeta->>'productType' IS DISTINCT FROM 'TEXTILE' THEN RETURN; END IF;
  -- Do not resurrect views the owner deliberately removed or change other products.
  IF jsonb_typeof(pmeta->'activePrintAreaIds')='array' THEN
    selected_ids:=pmeta->'activePrintAreaIds';
  ELSE
    SELECT COALESCE(jsonb_agg(a.id),'[]'::jsonb) INTO selected_ids
      FROM "Mockup" m JOIN "PrintArea" a ON a."mockupId"=m.id WHERE m."productId"=pid;
  END IF;
  shapes:=CASE WHEN jsonb_typeof(pmeta->'printAreaShapes')='object' THEN pmeta->'printAreaShapes' ELSE '{}'::jsonb END;
  SELECT COALESCE(MAX(position),-1)+1 INTO next_position FROM "Mockup" WHERE "productId"=pid;
  FOR item IN SELECT * FROM (VALUES
    ('back','Espalda','BACK','espalda',31,19,38,67,23,38,4),
    ('left','Lateral izquierdo / manga','LEFT_SLEEVE','izquierda',47,20,13,19,8,11,8),
    ('right','Lateral derecho / manga','RIGHT_SLEEVE','derecha',40,20,13,19,8,11,8)
  ) AS x(code,title,view,file,x,y,w,h,cmw,cmh,radius)
  LOOP
    IF EXISTS (SELECT 1 FROM "Mockup" WHERE "productId"=pid AND view=item.view::"MockupView") THEN CONTINUE; END IF;
    mid:=pid||'-plana-'||item.code;
    aid:=mid||'-area';
    INSERT INTO "Mockup" (id,"productId",name,view,"imageUrl","widthPx","heightPx",position,"updatedAt")
      VALUES(mid,pid,item.title,item.view::"MockupView",'/products/plantillas/camiseta-plana-'||item.file||'.webp',640,640,next_position,now())
      ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN CONTINUE; END IF;
    INSERT INTO "PrintArea" (id,"mockupId",name,x,y,width,height,"realWidthCm","realHeightCm","allowOverflow")
      VALUES(aid,mid,item.title,item.x,item.y,item.w,item.h,item.cmw,item.cmh,false);
    selected_ids:=selected_ids||jsonb_build_array(aid);
    shapes:=shapes||jsonb_build_object(aid,jsonb_build_object('shape','ROUNDED','radius',item.radius));
    next_position:=next_position+1;
  END LOOP;
  IF selected_ids IS DISTINCT FROM pmeta->'activePrintAreaIds' OR shapes IS DISTINCT FROM pmeta->'printAreaShapes' THEN
    UPDATE "Product" SET metadata=pmeta||jsonb_build_object('activePrintAreaIds',selected_ids,'printAreaShapes',shapes),
      "updatedAt"=now() WHERE id=pid;
  END IF;
  -- The user requested these two fabrics and color choices. Only preview until actual stock is entered.
  -- They are initially M; the admin can generate other sizes and change fabric/prices/technique.
  FOR item IN SELECT * FROM
    (VALUES ('cot200','Algodón 200 g/m²'),('per350','Algodón peruano 350 g/m²')) AS f(code,material)
    CROSS JOIN (VALUES ('wht','Blanco','#ffffff'),('blk','Negro','#202020'),('blu','Azul','#244d9a'),('red','Rojo','#cf2635'),
      ('pink','Rosado','#e8a6bd'),('grn','Verde','#337749'),('beg','Beige','#e5dac5'),('gry','Gris','#929292')) AS c(colorcode,color,hex)
  LOOP
    IF EXISTS (SELECT 1 FROM "ProductVariant" WHERE "productId"=pid AND lower(material)=lower(item.material)
      AND lower(color)=lower(item.color) AND upper(size)='M') THEN CONTINUE; END IF;
    variant_id:=pid||'-'||item.code||'-'||item.colorcode||'-m';
    variant_sku:='AP-BASE-CAMISETA-'||upper(item.code)||'-'||upper(item.colorcode)||'-M';
    INSERT INTO "ProductVariant" (id,"productId",sku,name,color,"colorHex",size,material,technique,"priceModifier",active,"updatedAt")
      VALUES(variant_id,pid,variant_sku,item.color||' / M / '||item.material,item.color,item.hex,'M',item.material,'DTF',0,true,now())
      ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN CONTINUE; END IF;
    INSERT INTO "Inventory" (id,"variantId",tracked,quantity,reserved,"updatedAt")
      VALUES(variant_id||'-stock',variant_id,true,0,0,now());
  END LOOP;
END $$;
