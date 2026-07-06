-- Allow bed deletion when vacant by nullifying historical booking references
ALTER TABLE bookings DROP FOREIGN KEY bookings_ibfk_2;
ALTER TABLE bookings MODIFY bed_id VARCHAR(36) NULL;
ALTER TABLE bookings ADD CONSTRAINT bookings_bed_id_fk FOREIGN KEY (bed_id) REFERENCES beds(id) ON DELETE SET NULL;
