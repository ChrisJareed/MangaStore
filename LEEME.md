# MangaStore

Proyecto de ventas e inventario para Taller de Base de Datos, BDY1103.

Oracle registra las ventas, valida los datos y descuenta el stock mediante PL/SQL. MongoDB guarda la copia que consultamos desde el catálogo. La aplicación usa Node.js, Express, HTML, CSS y JavaScript.

## Ejecutar

Instalar Node.js 24 o superior y tener Oracle y MongoDB disponibles. Ejecutar `oracle/00_instalar.sql` como script en SQL Developer, desde su carpeta. Copiar `.env.example` a `.env` y completar el usuario, contraseña y servicio de Oracle.

Desde la raíz del repositorio, en PowerShell:

```powershell
npm.cmd ci
npm.cmd run preparar-demo
npm.cmd start
```

La preparación se ejecuta solo si la base de demostración está vacía. Abrir http://localhost:3000 para el catálogo y http://localhost:3000/caja.html para registrar una venta.

Oracle confirma el precio y el stock. Después copiamos los datos a MongoDB. Si falla esa copia, conservar el folio y usar Sincronizar consultas para actualizarla.

## Pruebas

`npm.cmd test` ejecuta las pruebas de Node con conexiones simuladas. Para Oracle, ejecutar `oracle/05_pruebas.sql`. Los scripts de MongoDB están en `mongodb/`.

El informe y la presentación están en `documentación/`. El archivo `.env` contiene la conexión personal y no se sube al repositorio.
