// CRUD demostrativo. Ejecutar después de 01_modelo_y_datos.js.
// No es un procedimiento de compra ni descuenta stock al insertar una venta.
(() => {
  const nombre = typeof MANGASTORE_DB === 'string' ? MANGASTORE_DB : 'mangastore_ep3';
  if (!/^mangastore_ep3(?:_[a-zA-Z0-9]+)?$/.test(nombre)) throw new Error('Nombre no permitido.');
  const tienda = db.getSiblingDB(nombre);
  if (!['mangas','clientes','ventas'].every(c => tienda.getCollectionNames().includes(c)))
    throw new Error('Ejecute primero el script 01.');
  if (tienda.mangas.findOne({_id:9001}) || tienda.clientes.findOne({_id:9901}) ||
      tienda.ventas.findOne({_id:9999})) throw new Error('IDs de demostración ocupados. No se modificaron.');
  const pruebas = [];
  const comprobar = (id, condicion, observado) => {
    pruebas.push({id, estado:condicion ? 'OK' : 'FALLO', observado});
    print(id + ' ' + (condicion ? 'OK ' : 'FALLO ') + JSON.stringify(observado));
    if (!condicion) throw new Error('Falló ' + id);
  };
  // CREATE: alta de un producto y un cliente de prueba.
  tienda.mangas.insertOne({_id:9001,titulo:'Manga de prueba EP3',numero_tomo:1,
    precio:5000,stock:4,editorial:'Editorial de prueba',
    autores:[{nombre:'Autor',apellido:'Prueba'}],generos:['Aventura']});
  comprobar('C1', tienda.mangas.countDocuments({_id:9001}) === 1, 'Manga creado');
  tienda.clientes.insertOne({_id:9901,nombre:'Cliente',apellido:'Prueba',correo:'ep3@example.com'});
  comprobar('C2', tienda.clientes.countDocuments({_id:9901}) === 1, 'Cliente creado');
  // Las referencias se comprueban en el código, no mediante claves foráneas.
  if (!tienda.clientes.findOne({_id:9901}) || !tienda.mangas.findOne({_id:9001}))
    throw new Error('Referencia inexistente');
  tienda.ventas.insertOne({_id:9999,fecha:ISODate('2026-11-14T12:00:00Z'),cliente_id:9901,
    detalle:[{manga_id:9001,titulo:'Manga de prueba EP3',numero_tomo:1,cantidad:2,precio_unitario:5000}]});
  comprobar('C3', tienda.ventas.findOne({_id:9999}).detalle.length === 1, 'Venta con una línea');
  // READ: filtros, proyección, arreglos y campos embebidos.
  const catalogo = tienda.mangas.find({titulo:/one piece/i}, {_id:0,titulo:1,numero_tomo:1}).sort({numero_tomo:1}).toArray();
  comprobar('R1', catalogo.length === 2, catalogo);
  const criticos = tienda.mangas.find({stock:{$lt:3}}, {_id:1,stock:1}).sort({_id:1}).toArray();
  comprobar('R2', criticos.length === 2, criticos);
  comprobar('R3', tienda.mangas.countDocuments({generos:'Misterio'}) === 1, 'Un manga de Misterio');
  comprobar('R4', tienda.mangas.countDocuments({'autores.apellido':'Obata'}) === 1, 'Autor embebido encontrado');
  const venta = tienda.ventas.findOne({_id:1001});
  const comprador = tienda.clientes.findOne({_id:venta.cliente_id});
  const total = venta.detalle.reduce((s,d) => s + d.cantidad * d.precio_unitario, 0);
  comprobar('R5', comprador.nombre === 'Valeria' && total === 39970,
    {folio:venta._id,cliente:comprador.nombre,total,lineas:venta.detalle.length});
  comprobar('R6', tienda.ventas.findOne({_id:8888}) === null, 'Folio inexistente devuelve null');
  // UPDATE: corregir contacto, reponer stock y actualizar una venta de prueba.
  const cambio = tienda.clientes.updateOne({_id:9901}, {$set:{telefono:'900000001'}});
  comprobar('U1', cambio.modifiedCount === 1 && tienda.clientes.findOne({_id:9901}).telefono === '900000001', 'Teléfono actualizado');
  tienda.mangas.updateOne({_id:9001}, {$inc:{stock:3}});
  comprobar('U2', tienda.mangas.findOne({_id:9001}).stock === 7, 'Stock de prueba 4 a 7');
  tienda.mangas.updateOne({_id:9001}, {$push:{generos:'Drama'}});
  comprobar('U3', tienda.mangas.findOne({_id:9001}).generos.includes('Drama'), 'Género agregado');
  tienda.mangas.updateOne({_id:9001}, {$pull:{generos:'Drama'}});
  comprobar('U4', !tienda.mangas.findOne({_id:9001}).generos.includes('Drama'), 'Género retirado');
  tienda.ventas.updateOne({_id:9999}, {$set:{'detalle.0.cantidad':3}});
  comprobar('U5', tienda.ventas.findOne({_id:9999}).detalle[0].cantidad === 3, 'Cantidad corregida solo en venta de prueba');
  // Casos negativos: el servidor debe rechazar datos inválidos.
  let error = 0;
  try { tienda.mangas.updateOne({_id:9001}, {$set:{stock:-1}}); } catch(e) { error = e.code; }
  comprobar('V1', error === 121 && tienda.mangas.findOne({_id:9001}).stock === 7, {codigo:error,stock:7});
  error = 0;
  try { tienda.clientes.insertOne({_id:9902,nombre:'Otro',apellido:'Prueba',correo:'ep3@example.com'}); }
  catch(e) { error = e.code; }
  comprobar('V2', error === 11000, {codigo:error,caso:'Correo duplicado'});
  error = 0;
  try { tienda.ventas.updateOne({_id:9999}, {$set:{'detalle.0.cantidad':1.5}}); } catch(e) { error = e.code; }
  comprobar('V3', error === 121, {codigo:error,caso:'Cantidad fraccionaria'});
  // DELETE: únicamente IDs de demostración. No se borran ventas históricas.
  const borrado = tienda.ventas.deleteOne({_id:9999});
  comprobar('D1', borrado.deletedCount === 1 && tienda.ventas.findOne({_id:9999}) === null, 'Venta de prueba eliminada');
  if (tienda.ventas.countDocuments({'detalle.manga_id':9001}) > 0)
    throw new Error('El manga todavía tiene ventas asociadas');
  tienda.mangas.deleteOne({_id:9001});
  comprobar('D2', tienda.mangas.findOne({_id:9001}) === null, 'Manga de prueba eliminado');
  if (tienda.ventas.countDocuments({cliente_id:9901}) > 0)
    throw new Error('El cliente todavía tiene ventas asociadas');
  tienda.clientes.deleteOne({_id:9901});
  comprobar('D3', tienda.clientes.findOne({_id:9901}) === null, 'Cliente de prueba eliminado');
  const huerfanas = tienda.ventas.find().toArray().filter(v => !tienda.clientes.findOne({_id:v.cliente_id}) ||
    v.detalle.some(d => !tienda.mangas.findOne({_id:d.manga_id})));
  comprobar('I1', huerfanas.length === 0, 'Referencias válidas en datos finales');
  comprobar('I2', tienda.mangas.countDocuments() === 6 && tienda.clientes.countDocuments() === 3 &&
    tienda.ventas.countDocuments() === 2, 'Datos base conservados: 6 mangas, 3 clientes, 2 ventas');
  print('RESUMEN_JSON ' + JSON.stringify({base:nombre,servidor:db.version(),
    shell:version(),pruebas,aprobadas:pruebas.filter(p=>p.estado==='OK').length,total:pruebas.length}));
})();
