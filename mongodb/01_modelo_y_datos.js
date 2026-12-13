// MangaStore EP3. Ejecutar desde mongosh. No modifica Oracle.
// No sobrescribe bases existentes. Para repetir, elegir otro nombre con MANGASTORE_DB.
(() => {
  const nombre = typeof MANGASTORE_DB === 'string' ? MANGASTORE_DB : 'mangastore_ep3';
  if (!/^mangastore_ep3(?:_[a-zA-Z0-9]+)?$/.test(nombre))
    throw new Error('Use mangastore_ep3 o mangastore_ep3_SUFIJO.');
  const tienda = db.getSiblingDB(nombre);
  if (tienda.getCollectionNames().length > 0)
    throw new Error('Base no vacía. No se modificó. Elija un nombre nuevo.');
  const entero = {bsonType: 'number', minimum: 1, multipleOf: 1};
  const texto = {bsonType: 'string', minLength: 1};
  const crear = (nombre, required, properties) => tienda.createCollection(nombre, {
    validator: {$jsonSchema: {bsonType: 'object', required, properties}},
    validationLevel: 'strict', validationAction: 'error'
  });
  crear('mangas', ['_id','titulo','numero_tomo','precio','stock','editorial','autores','generos'], {
    _id: entero, titulo: texto, numero_tomo: entero,
    precio: {bsonType: 'number', exclusiveMinimum: true, minimum: 0},
    stock: {bsonType: 'number', minimum: 0, multipleOf: 1}, editorial: texto,
    autores: {bsonType: 'array', minItems: 1, items: {bsonType: 'object',
      required: ['nombre','apellido'], properties: {nombre: texto, apellido: texto}}},
    generos: {bsonType: 'array', minItems: 1, items: texto}
  });
  crear('clientes', ['_id','nombre','apellido','correo'], {
    _id: entero, nombre: texto, apellido: texto, correo: texto,
    telefono: {bsonType: 'string'}
  });
  crear('ventas', ['_id','fecha','cliente_id','detalle'], {
    _id: entero, fecha: {bsonType: 'date'}, cliente_id: entero,
    detalle: {bsonType: 'array', minItems: 1, items: {bsonType: 'object',
      required: ['manga_id','titulo','numero_tomo','cantidad','precio_unitario'],
      properties: {manga_id: entero, titulo: texto, numero_tomo: entero,
        cantidad: entero, precio_unitario: {bsonType: 'number', minimum: 0, exclusiveMinimum: true}}}}
  });
  tienda.clientes.createIndex({correo: 1}, {unique: true});
  tienda.mangas.createIndex({titulo: 1, numero_tomo: 1, editorial: 1}, {unique: true});
  tienda.ventas.createIndex({cliente_id: 1, fecha: -1});
  tienda.mangas.insertMany([
    {_id:1,titulo:'One Piece',numero_tomo:1,precio:12990,stock:15,editorial:'Planeta Comic',
      autores:[{nombre:'Eiichiro',apellido:'Oda'}],generos:['Aventura','Acción']},
    {_id:2,titulo:'One Piece',numero_tomo:2,precio:12990,stock:8,editorial:'Planeta Comic',
      autores:[{nombre:'Eiichiro',apellido:'Oda'}],generos:['Aventura','Acción'],idioma:'Español'},
    {_id:3,titulo:'Naruto',numero_tomo:1,precio:11990,stock:10,editorial:'Ivrea',
      autores:[{nombre:'Masashi',apellido:'Kishimoto'}],generos:['Acción','Aventura']},
    {_id:4,titulo:'Death Note',numero_tomo:1,precio:13990,stock:7,editorial:'Ivrea',
      autores:[{nombre:'Tsugumi',apellido:'Ohba'},{nombre:'Takeshi',apellido:'Obata'}],generos:['Misterio']},
    {_id:5,titulo:'Berserk',numero_tomo:1,precio:15990,stock:2,editorial:'Norma Editorial',
      autores:[{nombre:'Kentaro',apellido:'Miura'}],generos:['Fantasía','Acción']},
    {_id:6,titulo:'Nana',numero_tomo:1,precio:14990,stock:0,editorial:'Norma Editorial',
      autores:[{nombre:'Ai',apellido:'Yazawa'}],generos:['Drama'],formato:'Rústica'}
  ]);
  tienda.clientes.insertMany([
    {_id:1,nombre:'Valeria',apellido:'Morales',correo:'valeria@example.com',telefono:'912345678'},
    {_id:2,nombre:'Tomas',apellido:'Herrera',correo:'tomas@example.com',telefono:'923456789'},
    {_id:3,nombre:'Fernanda',apellido:'Riquelme',correo:'fernanda@example.com'}
  ]);
  // Ventas históricas de prueba. El stock cargado es una instantánea independiente.
  // Insertar estas ventas no descuenta stock ni representa un proceso de caja.
  tienda.ventas.insertMany([
    {_id:1001,fecha:ISODate('2026-09-01T12:00:00Z'),cliente_id:1,detalle:[
      {manga_id:1,titulo:'One Piece',numero_tomo:1,cantidad:2,precio_unitario:12990},
      {manga_id:4,titulo:'Death Note',numero_tomo:1,cantidad:1,precio_unitario:13990}]},
    {_id:1002,fecha:ISODate('2026-09-02T12:00:00Z'),cliente_id:2,detalle:[
      {manga_id:3,titulo:'Naruto',numero_tomo:1,cantidad:1,precio_unitario:11990}]}
  ]);
  print('MODELO_CREADO ' + nombre);
  printjson({mangas:tienda.mangas.countDocuments(), clientes:tienda.clientes.countDocuments(),
    ventas:tienda.ventas.countDocuments()});
})();
