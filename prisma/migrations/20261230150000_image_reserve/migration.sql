-- Kept out of the public Data API. Access only via the existing asset authorization routes.
CREATE SCHEMA IF NOT EXISTS artprint_private;
REVOKE ALL ON SCHEMA artprint_private FROM PUBLIC;
CREATE TABLE artprint_private.image_reserve (
  asset_id TEXT PRIMARY KEY REFERENCES public."UploadedAsset"(id) ON DELETE CASCADE,
  catalog BOOLEAN NOT NULL,
  body BYTEA NOT NULL CHECK (octet_length(body) BETWEEN 1 AND 12582912)
);
REVOKE ALL ON artprint_private.image_reserve FROM PUBLIC;
