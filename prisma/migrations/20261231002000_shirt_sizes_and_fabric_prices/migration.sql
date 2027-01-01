-- Update only the ArtPrint starter shirt; keep historical variants and inventory.
DO $$
DECLARE
  pid CONSTANT TEXT := 'ap-base-camiseta';
  item RECORD;
  vid TEXT;
BEGIN
  PERFORM 1 FROM "Product" WHERE id=pid AND status <> 'ARCHIVED'
    AND metadata->>'productType'='TEXTILE' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;

  UPDATE "Product" SET "basePrice"=40000,"updatedAt"=now() WHERE id=pid;
  -- Normalize the previously installed 200 g label without changing IDs or stock.
  UPDATE "ProductVariant" SET material='Algodón 200 g', "priceModifier"=20000, "updatedAt"=now()
    WHERE "productId"=pid AND lower(trim(material)) IN ('algodón 200 g/m²','algodón 200g','algodón 200 g');
  UPDATE "ProductVariant" SET material='Algodón 250 g (Peruana)', "priceModifier"=35000,"updatedAt"=now()
    WHERE "productId"=pid AND lower(trim(material)) IN ('algodón 250g (peruana)','algodón 250 g (peruana)','algodón peruano 250 g/m²');
  UPDATE "ProductVariant" SET material='Algodón 100%', "priceModifier"=0,"updatedAt"=now()
    WHERE "productId"=pid AND lower(trim(material))='algodón 100%';
  -- Old materials/sizes are hidden, not deleted; their real stock and history remain.
  UPDATE "ProductVariant" SET active=false, "updatedAt"=now()
    WHERE "productId"=pid AND active AND
    (material IS NULL OR material NOT IN ('Algodón 100%','Algodón 200 g','Algodón 250 g (Peruana)')
      OR size IS NULL OR upper(trim(size)) NOT IN ('S','M','L','XL','XXL'));

  FOR item IN SELECT * FROM
    (VALUES ('cot100','Algodón 100%',0),('cot200','Algodón 200 g',20000),('per250','Algodón 250 g (Peruana)',35000)) AS f(code,material,modifier)
    CROSS JOIN (VALUES ('wht','Blanco','#ffffff'),('blk','Negro','#202020'),('blu','Azul','#244d9a'),('red','Rojo','#cf2635'),
      ('pink','Rosado','#e8a6bd'),('grn','Verde','#337749'),('beg','Beige','#e5dac5'),('gry','Gris','#929292')) AS c(colorcode,color,hex)
    CROSS JOIN (VALUES ('S'),('M'),('L'),('XL'),('XXL')) AS s(size)
  LOOP
    SELECT v.id INTO vid FROM "ProductVariant" v LEFT JOIN "Inventory" i ON i."variantId"=v.id
      WHERE v."productId"=pid AND v.material=item.material
        AND lower(trim(v.color))=lower(item.color) AND upper(trim(v.size))=item.size
      ORDER BY COALESCE(i.reserved,0) DESC, COALESCE(i.quantity,0) DESC, v.active DESC, v.id LIMIT 1;
    IF vid IS NULL THEN
      vid:=pid||'-'||item.code||'-'||item.colorcode||'-'||lower(item.size);
      INSERT INTO "ProductVariant" (id,"productId",sku,name,color,"colorHex",size,material,technique,"priceModifier",active,"updatedAt")
        VALUES(vid,pid,'AP-BASE-CAMISETA-'||upper(item.code)||'-'||upper(item.colorcode)||'-'||item.size,
          item.color||' / '||item.size||' / '||item.material,item.color,item.hex,item.size,item.material,'DTF',item.modifier,true,now());
      INSERT INTO "Inventory" (id,"variantId",tracked,quantity,reserved,"updatedAt")
        VALUES(vid||'-stock',vid,true,0,0,now());
    ELSE
      UPDATE "ProductVariant" SET name=item.color||' / '||item.size||' / '||item.material,
        color=item.color, "colorHex"=COALESCE("colorHex",item.hex), size=item.size,
        "priceModifier"=item.modifier, active=true, "updatedAt"=now() WHERE id=vid;
      UPDATE "ProductVariant" SET active=false, "updatedAt"=now() WHERE "productId"=pid AND active AND id<>vid
        AND material=item.material AND lower(trim(color))=lower(item.color) AND upper(trim(size))=item.size;
    END IF;
  END LOOP;
END $$;
