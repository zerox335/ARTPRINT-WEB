-- Fix the observed starter shirt: the existing photo named Frente is a front
-- photo but had erroneously been assigned to BACK. Keep its actual image and area IDs.
DO $$
DECLARE
  pid CONSTANT TEXT := 'ap-base-camiseta';
  mid CONSTANT TEXT := 'ap-base-camiseta-plana-back';
  aid CONSTANT TEXT := 'ap-base-camiseta-plana-back-area';
  meta JSONB;
  active_ids JSONB;
  shapes JSONB;
  next_position INT;
BEGIN
  SELECT COALESCE(metadata::jsonb,'{}'::jsonb) INTO meta
  FROM "Product" WHERE id=pid AND customizable AND status<>'ARCHIVED' FOR UPDATE;
  IF NOT FOUND THEN RETURN; END IF;
  IF meta->>'productType' IS DISTINCT FROM 'TEXTILE' THEN RETURN; END IF;
  IF NOT EXISTS (
    SELECT 1 FROM "Mockup" WHERE id=pid||'-base' AND "productId"=pid AND name='Frente'
      AND view='BACK' AND "imageUrl"='/products/plantillas/camiseta-base.webp'
  ) OR EXISTS (SELECT 1 FROM "Mockup" WHERE "productId"=pid AND view='FRONT')
  THEN RETURN; END IF;
  UPDATE "Mockup" SET view='FRONT',"updatedAt"=now() WHERE id=pid||'-base';
  IF EXISTS (SELECT 1 FROM "Mockup" WHERE "productId"=pid AND view='BACK') THEN RETURN; END IF;
  SELECT COALESCE(MAX(position),-1)+1 INTO next_position FROM "Mockup" WHERE "productId"=pid;
  IF jsonb_typeof(meta->'activePrintAreaIds')='array' THEN
    active_ids:=meta->'activePrintAreaIds';
  ELSE
    SELECT COALESCE(jsonb_agg(a.id),'[]'::jsonb) INTO active_ids FROM "Mockup" m JOIN "PrintArea" a ON a."mockupId"=m.id WHERE m."productId"=pid;
  END IF;
  shapes:=CASE WHEN jsonb_typeof(meta->'printAreaShapes')='object' THEN meta->'printAreaShapes' ELSE '{}'::jsonb END;
  INSERT INTO "Mockup" (id,"productId",name,view,"imageUrl","widthPx","heightPx",position,"updatedAt")
    VALUES(mid,pid,'Espalda','BACK','/products/plantillas/camiseta-plana-espalda.webp',640,640,next_position,now())
    ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO "PrintArea" (id,"mockupId",name,x,y,width,height,"realWidthCm","realHeightCm","allowOverflow")
    VALUES(aid,mid,'Espalda',31,19,38,67,23,38,false);
  UPDATE "Product" SET metadata=meta||jsonb_build_object('activePrintAreaIds',active_ids||jsonb_build_array(aid),
    'printAreaShapes',shapes||jsonb_build_object(aid,jsonb_build_object('shape','ROUNDED','radius',4))),
    "updatedAt"=now() WHERE id=pid;
END $$;
