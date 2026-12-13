import test from 'node:test';
import assert from 'node:assert/strict';
import { validarVenta, convertirSnapshot, ServicioOracle } from '../src/oracle.js';
import { crearApp } from '../src/app.js';
import { RepositorioPrueba } from './fake-repository.js';

test('Ordena las líneas para bloquear inventario en el mismo orden',()=>{
 assert.deepEqual(validarVenta({cliente_id:1,detalle:[{manga_id:4,cantidad:1},{manga_id:1,cantidad:2}]}).detalle,[{manga_id:1,cantidad:2},{manga_id:4,cantidad:1}]);
});
test('Rechaza compra vacía, IDs duplicados, fracciones e inyección',()=>{
 for(const detalle of [[],[{manga_id:1,cantidad:0}],[{manga_id:1,cantidad:1.5}],[{manga_id:1,cantidad:1},{manga_id:1,cantidad:2}],[{manga_id:{$gt:0},cantidad:1}]]) assert.throws(()=>validarVenta({cliente_id:1,detalle}));
 assert.throws(()=>validarVenta({cliente_id:'1',detalle:[{manga_id:1,cantidad:1}]}));
});
test('Convierte claves, fechas, autores y precio histórico sin usar precio actual',()=>{
 const s=convertirSnapshot({mangas:[{ID:1,TITULO:'One Piece',NUMERO_TOMO:1,PRECIO:15000,STOCK:15,EDITORIAL:'Planeta Comic'}],clientes:[{ID:1,NOMBRE:'Valeria',APELLIDO:'Morales',CORREO:'valeria@example.com',TELEFONO:null}],ventas:[{ID:1001,CLIENTE_ID:1,FECHA:new Date('2026-09-01T12:00:00Z'),TOTAL:25980}],detalle:[{VENTA_ID:1001,MANGA_ID:1,TITULO:'One Piece',NUMERO_TOMO:1,CANTIDAD:2,PRECIO_UNITARIO:12990}],autores:[{MANGA_ID:1,NOMBRE:'Eiichiro',APELLIDO:'Oda'}],generos:[{MANGA_ID:1,NOMBRE:'Aventura'}]});
 assert.equal(s.ventas[0].detalle[0].precio_unitario,12990);assert.equal(s.mangas[0].precio,15000);assert.equal(s.clientes[0].telefono,undefined);assert.ok(s.ventas[0].fecha instanceof Date);assert.equal(s.mangas[0].autores[0].apellido,'Oda');
});
test('Una venta confirmada conserva folio cuando falla la proyección (doble de conexión)',async()=>{
 const servicio=new ServicioOracle({},{});let commits=0,registros=0,rollbacks=0;
 servicio.conexion=async()=>({getDbObjectClass:async()=>class extends Array{constructor(v){super(...v);}},execute:async()=>{registros++;return {outBinds:{folio:2001}};},commit:async()=>{commits++;},rollback:async()=>{rollbacks++;},close:async()=>{}});
 servicio.proyectar=async()=>{throw new Error('MongoDB caído');};
 const r=await servicio.registrarVenta({cliente_id:1,detalle:[{manga_id:1,cantidad:1}]});
 assert.equal(r.folio,2001);assert.equal(r.sincronizado,false);assert.equal(commits,1);assert.equal(registros,1);assert.equal(rollbacks,0);
});
test('El fallo del package revierte y no inicia sincronización (doble de conexión)',async()=>{
 const servicio=new ServicioOracle({},{});let revierte=0,sync=0;
 servicio.conexion=async()=>({getDbObjectClass:async()=>class{constructor(v){}},execute:async()=>{throw Object.assign(new Error('ORA-20004: Stock insuficiente.\ntraza'),{errorNum:20004});},rollback:async()=>{revierte++;},close:async()=>{}});
 servicio.proyectar=async()=>{sync++;};
 await assert.rejects(servicio.registrarVenta({cliente_id:1,detalle:[{manga_id:6,cantidad:1}]}),e=>e.status===422&&e.message==='Stock insuficiente.');assert.equal(revierte,1);assert.equal(sync,0);
});
test('La cola evita proyectar dos instantáneas al mismo tiempo',async()=>{
 const servicio=new ServicioOracle({},{});let activas=0,max=0;
 servicio.proyectar=async()=>{activas++;max=Math.max(max,activas);await new Promise(r=>setTimeout(r,5));activas--;return {};};
 await Promise.all([servicio.sincronizar(),servicio.sincronizar()]);assert.equal(max,1);
});
test('Rutas de caja conservan el folio y permiten recuperar la sincronización',async t=>{
 const oracle={estado:async()=>({habilitado:true,listo:true}),registrarVenta:async()=>({folio:2001,sincronizado:false,advertencia:'Sincroniza sin repetir la venta.'}),sincronizar:async()=>({mangas:6,clientes:3,ventas:3})};
 const server=crearApp({repositorio:new RepositorioPrueba(),oracle}).listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(()=>new Promise(r=>server.close(r)));
 const url='http://127.0.0.1:'+server.address().port;
 const post=async(path,body)=>fetch(url+path,{method:'POST',headers:{'Content-Type':'application/json','X-MangaStore-Request':'local-demo'},body:JSON.stringify(body)});
 const r=await post('/api/oracle/ventas',{cliente_id:1,detalle:[{manga_id:1,cantidad:1}]});assert.equal(r.status,201);assert.equal((await r.json()).datos.folio,2001);
 assert.equal((await (await post('/api/oracle/sincronizar',{})).json()).datos.ventas,3);
 assert.equal((await fetch(url+'/caja.html')).status,200);
});
