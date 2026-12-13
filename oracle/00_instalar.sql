-- Abrir este archivo en SQL Developer y ejecutar con F5.
-- Conexión a un esquema de práctica vacío con CREATE TABLE/PROCEDURE/TRIGGER/SEQUENCE.
SET DEFINE OFF
SET SERVEROUTPUT ON SIZE UNLIMITED
WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK
@@01_modelo.sql
@@02_programas.sql
@@03_triggers.sql
@@04_datos.sql
SELECT object_name, object_type, status FROM user_objects
WHERE object_name LIKE 'MS\_%' ESCAPE '\' ORDER BY object_type, object_name;
DECLARE n NUMBER;
BEGIN
 SELECT COUNT(*) INTO n FROM user_objects WHERE object_name LIKE 'MS\_%' ESCAPE '\' AND status <> 'VALID';
 IF n > 0 THEN RAISE_APPLICATION_ERROR(-20999, 'Hay objetos invalidos. Consultar USER_ERRORS.'); END IF;
END;
/
SELECT name, type, line, position, text FROM user_errors ORDER BY name, sequence;
PROMPT Instalacion finalizada. Ejecutar 05_pruebas.sql para comprobar resultados.
