-- No elimina ni reemplaza tablas existentes. Usar un esquema de práctica vacío.
CREATE TABLE ms_clientes (
 id NUMBER(10) PRIMARY KEY, nombre VARCHAR2(50) NOT NULL,
 apellido VARCHAR2(50) NOT NULL, correo VARCHAR2(100) NOT NULL UNIQUE,
 telefono VARCHAR2(20), CONSTRAINT ms_cliente_id_ck CHECK (id > 0 AND id = TRUNC(id))
);
CREATE TABLE ms_mangas (
 id NUMBER(10) PRIMARY KEY, titulo VARCHAR2(100) NOT NULL,
 numero_tomo NUMBER(5) NOT NULL, editorial VARCHAR2(100) NOT NULL,
 precio NUMBER(12,0) NOT NULL, stock NUMBER(10) NOT NULL,
 CONSTRAINT ms_manga_uk UNIQUE(titulo, numero_tomo, editorial),
 CONSTRAINT ms_manga_ck CHECK(id > 0 AND id = TRUNC(id) AND numero_tomo > 0 AND numero_tomo = TRUNC(numero_tomo) AND precio > 0 AND stock >= 0 AND stock = TRUNC(stock))
);
CREATE TABLE ms_autores (id NUMBER(10) PRIMARY KEY, nombre VARCHAR2(50) NOT NULL, apellido VARCHAR2(50) NOT NULL);
CREATE TABLE ms_manga_autor (manga_id NUMBER(10) REFERENCES ms_mangas(id), autor_id NUMBER(10) REFERENCES ms_autores(id), PRIMARY KEY(manga_id, autor_id));
CREATE TABLE ms_generos (id NUMBER(10) PRIMARY KEY, nombre VARCHAR2(50) NOT NULL UNIQUE);
CREATE TABLE ms_manga_genero (manga_id NUMBER(10) REFERENCES ms_mangas(id), genero_id NUMBER(10) REFERENCES ms_generos(id), PRIMARY KEY(manga_id, genero_id));
CREATE TABLE ms_ventas (
 id NUMBER(10) PRIMARY KEY, cliente_id NUMBER(10) NOT NULL REFERENCES ms_clientes(id),
 fecha TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL, total NUMBER(14,0) DEFAULT 0 NOT NULL,
 CONSTRAINT ms_venta_ck CHECK(id > 0 AND total >= 0)
);
CREATE TABLE ms_detalle (
 venta_id NUMBER(10) REFERENCES ms_ventas(id), manga_id NUMBER(10) REFERENCES ms_mangas(id),
 cantidad NUMBER(10) NOT NULL, precio_unitario NUMBER(12,0) NOT NULL,
 PRIMARY KEY(venta_id, manga_id),
 CONSTRAINT ms_detalle_ck CHECK(cantidad > 0 AND cantidad = TRUNC(cantidad) AND precio_unitario > 0)
);
CREATE TABLE ms_reporte_clientes (
 cliente_id NUMBER(10) PRIMARY KEY REFERENCES ms_clientes(id),
 ventas NUMBER(10) NOT NULL, unidades NUMBER(12) NOT NULL, total NUMBER(14,0) NOT NULL,
 generado TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE TABLE ms_auditoria (
 id NUMBER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 objeto VARCHAR2(30) NOT NULL, accion VARCHAR2(10) NOT NULL,
 usuario VARCHAR2(128) DEFAULT USER NOT NULL, fecha TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL
);
CREATE SEQUENCE ms_venta_seq START WITH 2001 NOCACHE;
CREATE INDEX ms_ventas_cliente_ix ON ms_ventas(cliente_id, fecha);
CREATE INDEX ms_detalle_manga_ix ON ms_detalle(manga_id);
