ALTER TABLE pago ADD COLUMN IF NOT EXISTS fecha_aprobacion TIMESTAMPTZ;

UPDATE pago
SET fecha_aprobacion = fecha AT TIME ZONE 'UTC'
WHERE estado LIKE 'APROBADO%' AND fecha_aprobacion IS NULL;

CREATE OR REPLACE FUNCTION quest_fecha_aprobacion_pago() RETURNS trigger AS $$
BEGIN
    IF NEW.estado LIKE 'APROBADO%' AND NEW.fecha_aprobacion IS NULL THEN
        NEW.fecha_aprobacion := CURRENT_TIMESTAMP;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS quest_pago_fecha_aprobacion ON pago;
CREATE TRIGGER quest_pago_fecha_aprobacion
BEFORE INSERT OR UPDATE OF estado ON pago
FOR EACH ROW EXECUTE FUNCTION quest_fecha_aprobacion_pago();

ALTER TABLE pago ADD COLUMN IF NOT EXISTS mp_preferencia_id VARCHAR(150);

CREATE TABLE IF NOT EXISTS asistente_cuota (
    clave TEXT PRIMARY KEY,
    ventana TIMESTAMPTZ NOT NULL,
    usos INTEGER NOT NULL CHECK (usos > 0)
);
