SET SERVEROUTPUT ON SIZE UNLIMITED
WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK
-- Repetible: todas las modificaciones de prueba se revierten al terminar.
DECLARE
 n NUMBER; inicial NUMBER; total_inicial NUMBER; folio NUMBER; ventas_antes NUMBER; audit_antes NUMBER;
 PROCEDURE verificar(cond BOOLEAN, mensaje VARCHAR2) IS
 BEGIN IF cond IS NULL OR NOT cond THEN RAISE_APPLICATION_ERROR(-20998,'FALLO: '||mensaje); END IF;
 DBMS_OUTPUT.PUT_LINE('OK: '||mensaje); END;
 PROCEDURE fallo_esperado(codigo NUMBER, caso NUMBER) IS
   f NUMBER; obtenido NUMBER := 0;
 BEGIN
   BEGIN
     IF caso=1 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(6),ms_tienda.t_numeros(1),f);
     ELSIF caso=2 THEN ms_tienda.registrar_venta(99999,ms_tienda.t_numeros(1),ms_tienda.t_numeros(1),f);
     ELSIF caso=3 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(1),ms_tienda.t_numeros(0),f);
     ELSIF caso=4 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(1,6),ms_tienda.t_numeros(1,1),f);
     ELSIF caso=5 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(1,1),ms_tienda.t_numeros(1,1),f);
     ELSIF caso=6 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(99999),ms_tienda.t_numeros(1),f);
     ELSIF caso=7 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(),ms_tienda.t_numeros(),f);
     ELSIF caso=8 THEN ms_tienda.registrar_venta(1,ms_tienda.t_numeros(1,4),ms_tienda.t_numeros(1),f);
     END IF;
   EXCEPTION WHEN OTHERS THEN obtenido := SQLCODE; END;
   verificar(obtenido=codigo,'rechazo caso '||caso||', codigo '||codigo);
 END;
BEGIN
 SAVEPOINT ms_pruebas;
 SELECT stock INTO inicial FROM ms_mangas WHERE id=1;
 SELECT COUNT(*) INTO ventas_antes FROM ms_ventas;
 total_inicial := ms_total_negocio;
 verificar(ms_total_venta(1001)=39970,'total historico venta 1001');
 fallo_esperado(-20004,1);
 fallo_esperado(-20003,2);
 fallo_esperado(-20001,3);
 fallo_esperado(-20004,4); -- La primera línea sí tenía stock: se debe revertir también.
 SELECT stock INTO n FROM ms_mangas WHERE id=1;
 verificar(n=inicial,'rollback devuelve stock de primera linea');
 SELECT COUNT(*) INTO n FROM ms_ventas;
 verificar(n=ventas_antes,'rollback no deja cabecera huerfana');
 fallo_esperado(-20001,5);
 fallo_esperado(-20007,6);
 fallo_esperado(-20001,7);
 fallo_esperado(-20001,8);
 ms_tienda.registrar_venta(1,ms_tienda.t_numeros(1,4),ms_tienda.t_numeros(2,1),folio);
 verificar(ms_total_venta(folio)=39970,'venta calcula precios de Oracle');
 SELECT stock INTO n FROM ms_mangas WHERE id=1;
 verificar(n=inicial-2,'trigger descuenta dos unidades');
 UPDATE ms_detalle SET cantidad=1 WHERE venta_id=folio AND manga_id=1;
 verificar(ms_total_venta(folio)=26980,'actualizacion recalcula total');
 SELECT stock INTO n FROM ms_mangas WHERE id=1;
 verificar(n=inicial-1,'actualizacion devuelve una unidad');
 DELETE FROM ms_detalle WHERE venta_id=folio AND manga_id=4;
 verificar(ms_total_venta(folio)=12990,'borrado recalcula total');
 SELECT COUNT(*) INTO audit_antes FROM ms_auditoria;
 UPDATE ms_ventas SET fecha=fecha WHERE id IN (1001,1002);
 SELECT COUNT(*) INTO n FROM ms_auditoria;
 verificar(n=audit_antes+1,'trigger de sentencia registra una accion para dos filas');
 ms_reporte_general;
 SELECT SUM(total) INTO n FROM ms_reporte_clientes;
 verificar(n=ms_total_negocio,'reporte con cursores concuerda con ventas');
 BEGIN n := ms_total_venta(999999); RAISE_APPLICATION_ERROR(-20998,'No rechazo venta inexistente');
 EXCEPTION WHEN OTHERS THEN IF SQLCODE <> -20002 THEN RAISE; END IF;
 DBMS_OUTPUT.PUT_LINE('OK: NO_DATA_FOUND traducida a error de negocio'); END;
 ROLLBACK TO ms_pruebas;
 verificar(ms_total_negocio=total_inicial,'pruebas restauran total original');
 DBMS_OUTPUT.PUT_LINE('PRUEBAS ORACLE COMPLETADAS');
EXCEPTION WHEN OTHERS THEN ROLLBACK TO ms_pruebas; RAISE;
END;
/
SELECT name,type,line,position,text FROM user_errors ORDER BY name,sequence;
