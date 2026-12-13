-- Trigger de fila: valida cada línea y mantiene el inventario.
CREATE OR REPLACE TRIGGER ms_detalle_fila
BEFORE INSERT OR UPDATE OR DELETE ON ms_detalle
FOR EACH ROW
DECLARE
 v_stock NUMBER; v_precio NUMBER; e_sin_stock EXCEPTION;
BEGIN
 IF DELETING OR UPDATING THEN
   UPDATE ms_mangas SET stock = stock + :OLD.cantidad WHERE id = :OLD.manga_id;
 END IF;
 IF INSERTING OR UPDATING THEN
   IF :NEW.cantidad IS NULL OR :NEW.cantidad <= 0 OR :NEW.cantidad <> TRUNC(:NEW.cantidad) THEN
     RAISE_APPLICATION_ERROR(-20006, 'La cantidad debe ser un entero positivo.');
   END IF;
   SELECT stock, precio INTO v_stock, v_precio FROM ms_mangas WHERE id = :NEW.manga_id FOR UPDATE;
   IF v_stock < :NEW.cantidad THEN RAISE e_sin_stock; END IF;
   IF INSERTING THEN :NEW.precio_unitario := v_precio;
   ELSIF :NEW.manga_id <> :OLD.manga_id THEN :NEW.precio_unitario := v_precio;
   ELSE :NEW.precio_unitario := :OLD.precio_unitario;
   END IF;
   UPDATE ms_mangas SET stock = stock - :NEW.cantidad WHERE id = :NEW.manga_id;
 END IF;
EXCEPTION
 WHEN NO_DATA_FOUND THEN RAISE_APPLICATION_ERROR(-20007, 'El manga no existe.');
 WHEN e_sin_stock THEN RAISE_APPLICATION_ERROR(-20004, 'Stock insuficiente.');
END;
/
-- El total se recalcula al terminar la sentencia. No consulta la tabla mutante en la sección de fila.
CREATE OR REPLACE TRIGGER ms_detalle_total
FOR INSERT OR UPDATE OR DELETE ON ms_detalle
COMPOUND TRIGGER
 TYPE t_ids IS TABLE OF NUMBER INDEX BY VARCHAR2(40);
 v_ids t_ids;
 AFTER EACH ROW IS
 BEGIN
   IF INSERTING OR UPDATING THEN v_ids(TO_CHAR(:NEW.venta_id)) := :NEW.venta_id; END IF;
   IF DELETING OR UPDATING THEN v_ids(TO_CHAR(:OLD.venta_id)) := :OLD.venta_id; END IF;
 END AFTER EACH ROW;
 AFTER STATEMENT IS
   v_clave VARCHAR2(40); v_folio NUMBER;
 BEGIN
   v_clave := v_ids.FIRST;
   WHILE v_clave IS NOT NULL LOOP
     v_folio := v_ids(v_clave);
     UPDATE ms_ventas v SET total =
       (SELECT NVL(SUM(d.cantidad * d.precio_unitario),0) FROM ms_detalle d WHERE d.venta_id = v_folio)
       WHERE v.id = v_folio;
     v_clave := v_ids.NEXT(v_clave);
   END LOOP;
 END AFTER STATEMENT;
END;
/
-- Trigger de sentencia: una fila de auditoría por sentencia sobre ventas, incluso de varias filas.
CREATE OR REPLACE TRIGGER ms_ventas_sentencia
AFTER INSERT OR UPDATE OR DELETE ON ms_ventas
DECLARE v_accion VARCHAR2(10);
BEGIN
 IF INSERTING THEN v_accion := 'INSERT'; ELSIF UPDATING THEN v_accion := 'UPDATE'; ELSE v_accion := 'DELETE'; END IF;
 INSERT INTO ms_auditoria(objeto, accion) VALUES('MS_VENTAS', v_accion);
END;
/
