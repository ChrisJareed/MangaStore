CREATE OR REPLACE PACKAGE ms_tienda AS
 -- API pública reutilizable desde PL/SQL y desde la aplicación.
 TYPE t_numeros IS VARRAY(100) OF NUMBER;
 TYPE t_resumen IS RECORD (ventas NUMBER, unidades NUMBER, total NUMBER);
 FUNCTION total_venta(p_venta_id NUMBER) RETURN NUMBER;
 FUNCTION total_negocio RETURN NUMBER;
 PROCEDURE registrar_venta(p_cliente_id NUMBER, p_ids t_numeros,
                           p_cantidades t_numeros, p_venta_id OUT NUMBER);
 PROCEDURE generar_reporte(p_desde TIMESTAMP);
 PROCEDURE generar_reporte;
END ms_tienda;
/
CREATE OR REPLACE PACKAGE BODY ms_tienda AS
 -- Detalle privado: no aparece en la especificación pública.
 PROCEDURE validar_lineas(p_ids t_numeros, p_cantidades t_numeros) IS
   e_lineas_invalidas EXCEPTION;
 BEGIN
   IF p_ids.COUNT = 0 OR p_ids.COUNT <> p_cantidades.COUNT THEN RAISE e_lineas_invalidas; END IF;
   FOR i IN 1..p_ids.COUNT LOOP
     IF p_ids(i) IS NULL OR p_ids(i) <= 0 OR p_ids(i) <> TRUNC(p_ids(i))
        OR p_cantidades(i) IS NULL OR p_cantidades(i) <= 0
        OR p_cantidades(i) <> TRUNC(p_cantidades(i)) THEN RAISE e_lineas_invalidas; END IF;
     -- Orden común de bloqueo, sin tomos duplicados en una venta.
     IF i > 1 THEN
       IF p_ids(i) <= p_ids(i-1) THEN RAISE e_lineas_invalidas; END IF;
     END IF;
   END LOOP;
 EXCEPTION
   WHEN COLLECTION_IS_NULL THEN RAISE_APPLICATION_ERROR(-20001, 'Inicialice los VARRAY de la venta.');
   WHEN e_lineas_invalidas THEN RAISE_APPLICATION_ERROR(-20001, 'Detalle invalido: IDs ascendentes unicos y cantidades enteras positivas.');
 END;
 FUNCTION total_venta(p_venta_id NUMBER) RETURN NUMBER IS v_total NUMBER;
 BEGIN
   SELECT total INTO v_total FROM ms_ventas WHERE id = p_venta_id;
   RETURN v_total;
 EXCEPTION
   WHEN NO_DATA_FOUND THEN RAISE_APPLICATION_ERROR(-20002, 'La venta no existe.');
 END;
 FUNCTION total_negocio RETURN NUMBER IS v_total NUMBER;
 BEGIN SELECT NVL(SUM(total),0) INTO v_total FROM ms_ventas; RETURN v_total; END;
 PROCEDURE registrar_venta(p_cliente_id NUMBER, p_ids t_numeros,
                           p_cantidades t_numeros, p_venta_id OUT NUMBER) IS
   v_cliente NUMBER;
 BEGIN
   SAVEPOINT ms_inicio_venta;
   p_venta_id := NULL;
   validar_lineas(p_ids, p_cantidades);
   BEGIN
     SELECT id INTO v_cliente FROM ms_clientes WHERE id = p_cliente_id;
   EXCEPTION WHEN NO_DATA_FOUND THEN RAISE_APPLICATION_ERROR(-20003, 'El cliente no existe en Oracle.'); END;
   p_venta_id := ms_venta_seq.NEXTVAL;
   INSERT INTO ms_ventas(id, cliente_id) VALUES(p_venta_id, v_cliente);
   FOR i IN 1..p_ids.COUNT LOOP
     -- El trigger de fila asigna el precio y descuenta el inventario.
     INSERT INTO ms_detalle(venta_id, manga_id, cantidad, precio_unitario)
     VALUES(p_venta_id, p_ids(i), p_cantidades(i), 1);
   END LOOP;
   -- El COMMIT pertenece al invocador, no al package.
 EXCEPTION WHEN OTHERS THEN
   ROLLBACK TO ms_inicio_venta;
   p_venta_id := NULL;
   RAISE;
 END;
 PROCEDURE generar_reporte(p_desde TIMESTAMP) IS
   CURSOR c_clientes IS SELECT id FROM ms_clientes ORDER BY id;
   CURSOR c_ventas(p_cliente NUMBER) IS
     SELECT v.id, v.total, NVL(SUM(d.cantidad),0) unidades
     FROM ms_ventas v LEFT JOIN ms_detalle d ON d.venta_id = v.id
     WHERE v.cliente_id = p_cliente AND v.fecha >= p_desde
     GROUP BY v.id, v.total ORDER BY v.id;
   v_resumen t_resumen;
 BEGIN
   IF p_desde IS NULL THEN RAISE_APPLICATION_ERROR(-20005, 'Indique la fecha inicial del reporte.'); END IF;
   FOR cli IN c_clientes LOOP
     v_resumen.ventas := 0; v_resumen.unidades := 0; v_resumen.total := 0;
     FOR ven IN c_ventas(cli.id) LOOP
       v_resumen.ventas := v_resumen.ventas + 1;
       v_resumen.unidades := v_resumen.unidades + ven.unidades;
       v_resumen.total := v_resumen.total + ven.total;
     END LOOP;
     MERGE INTO ms_reporte_clientes r USING (SELECT cli.id id FROM dual) x
     ON (r.cliente_id = x.id)
     WHEN MATCHED THEN UPDATE SET r.ventas = v_resumen.ventas,
       r.unidades = v_resumen.unidades, r.total = v_resumen.total, r.generado = SYSTIMESTAMP
     WHEN NOT MATCHED THEN INSERT(cliente_id, ventas, unidades, total)
       VALUES(cli.id, v_resumen.ventas, v_resumen.unidades, v_resumen.total);
   END LOOP;
 END;
 PROCEDURE generar_reporte IS
 BEGIN generar_reporte(TIMESTAMP '2000-01-01 00:00:00'); END;
END ms_tienda;
/
-- Objetos independientes invocables sin conocer la implementación interna.
CREATE OR REPLACE FUNCTION ms_total_venta(p_venta_id NUMBER) RETURN NUMBER IS
BEGIN RETURN ms_tienda.total_venta(p_venta_id); END;
/
CREATE OR REPLACE FUNCTION ms_total_negocio RETURN NUMBER IS
BEGIN RETURN ms_tienda.total_negocio; END;
/
CREATE OR REPLACE PROCEDURE ms_generar_reporte(p_desde TIMESTAMP) IS
BEGIN ms_tienda.generar_reporte(p_desde); END;
/
CREATE OR REPLACE PROCEDURE ms_reporte_general IS
BEGIN ms_tienda.generar_reporte; END;
/
