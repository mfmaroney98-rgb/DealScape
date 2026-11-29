-- Migration: Allow NDA requests to be created in 'requested' status before a seller attaches an NDA document

ALTER TABLE public.nda_requests
  ALTER COLUMN source_nda_path DROP NOT NULL,
  ALTER COLUMN source_nda_file_name DROP NOT NULL,
  ALTER COLUMN source_nda_sha256 DROP NOT NULL;
