-- One-time owner-requested inventory setup. Only the 120 active starter shirt
-- combinations are affected; preserve any reserved stock and legacy variants.
DO $$
DECLARE
  pid CONSTANT TEXT := 'ap-base-camiseta';
BEGIN
  PERFORM 1 FROM "Product" WHERE id=pid AND status <> 'ARCHIVED'
    AND metadata->>'productType'='TEXTILE' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  UPDATE "Product" SET "basePrice"=40000,"updatedAt"=now() WHERE id=pid AND "basePrice"<>40000;
  UPDATE "ProductVariant" v SET "priceModifier"=f.modifier,"updatedAt"=now()
    FROM (VALUES ('Algodón 100%',0),('Algodón 200 g',20000),('Algodón 250 g (Peruana)',35000)) AS f(material,modifier)
    WHERE v."productId"=pid AND v.active AND v.material=f.material
    AND v.size IN ('S','M','L','XL','XXL') AND v.color IN ('Blanco','Negro','Azul','Rojo','Rosado','Verde','Beige','Gris')
    AND v."priceModifier"<>f.modifier;
  INSERT INTO "Inventory" (id,"variantId",tracked,quantity,reserved,"updatedAt")
    SELECT 'stock-initial-'||v.id,v.id,true,10,0,now() FROM "ProductVariant" v
    WHERE v."productId"=pid AND v.active
      AND v.material IN ('Algodón 100%','Algodón 200 g','Algodón 250 g (Peruana)')
      AND v.size IN ('S','M','L','XL','XXL')
      AND v.color IN ('Blanco','Negro','Azul','Rojo','Rosado','Verde','Beige','Gris')
  ON CONFLICT ("variantId") DO UPDATE SET
    tracked=true,quantity=GREATEST(10,"Inventory".reserved),"updatedAt"=now()
    WHERE NOT "Inventory".tracked OR "Inventory".quantity<>GREATEST(10,"Inventory".reserved);
END $$;
