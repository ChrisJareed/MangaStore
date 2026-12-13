const $ = id => document.getElementById(id);
let mangas = [], listo = false, ocupado = false;
const pesos = n => new Intl.NumberFormat('es-CL', { style:'currency', currency:'CLP', maximumFractionDigits:0 }).format(n);
const tonos = ['#65618d','#667b89','#a37769','#6f825f','#86698c','#b18d59'];
function avisar(texto, tipo = '') { const n=$('resultado'); n.textContent=texto; n.className='notice'+(tipo?' '+tipo:''); n.hidden=!texto; }
async function api(ruta, datos) {
  const r=await fetch(ruta, datos===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','X-MangaStore-Request':'local-demo'},body:JSON.stringify(datos)});
  const j=await r.json(); if(!r.ok) throw new Error(j.mensaje || 'No se pudo completar la operación.'); return j;
}
const cantidad = m => Number($('m'+m._id)?.value || 0);
function seleccion() { return mangas.filter(m=>cantidad(m)>0); }
function actualizarBoton() { $('registrar').disabled=ocupado || !listo || !seleccion().length; }
async function estado() {
  $('comprobar').disabled=true;
  $('estado').textContent='Comprobando conexión…'; $('conexion').dataset.state='loading';
  try { const j=await api('/api/oracle/estado'); listo=Boolean(j.datos.listo); $('estado').textContent=listo?'Caja conectada':'Caja sin conexión'; $('conexion').dataset.state=listo?'ok':'error'; }
  catch { listo=false; $('estado').textContent='No se pudo conectar con la caja'; $('conexion').dataset.state='error'; }
  finally { $('comprobar').disabled=false; actualizarBoton(); }
}
function estimar() {
  let total=0, unidades=0; $('carrito').replaceChildren();
  for(const m of mangas) {
    const n=cantidad(m); $('m'+m._id)?.closest('.product').classList.toggle('selected',n>0);
    if(!n) continue; total+=n*m.precio; unidades+=n;
    const fila=document.createElement('div'); fila.className='cart-item';
    const nombre=document.createElement('div'); nombre.textContent=m.titulo;
    const detalle=document.createElement('small'); detalle.textContent=`Tomo ${m.numero_tomo} · ${n} × ${pesos(m.precio)}`; nombre.append(detalle);
    const subtotal=document.createElement('strong'); subtotal.textContent=pesos(n*m.precio); fila.append(nombre,subtotal); $('carrito').append(fila);
  }
  if(!unidades) {
    const vacio=document.createElement('div'); vacio.className='cart-empty';
    const icono=document.createElement('span'); icono.textContent='▤'; icono.setAttribute('aria-hidden','true');
    const titulo=document.createElement('p'); titulo.textContent='Tu venta está por comenzar';
    const ayuda=document.createElement('small'); ayuda.textContent='Agrega un tomo del catálogo.'; vacio.append(icono,titulo,ayuda); $('carrito').append(vacio);
  }
  $('unidades').textContent=unidades+' '+(unidades===1?'unidad':'unidades'); $('estimado').textContent=pesos(total); actualizarBoton();
}
function filtrar() {
  const q=$('buscar').value.trim().toLocaleLowerCase('es'); let visibles=0;
  for(const m of mangas) { const visible=m.titulo.toLocaleLowerCase('es').includes(q); $('m'+m._id).closest('.product').hidden=!visible; if(visible)visibles++; }
  $('cuenta').textContent=visibles+' '+(visibles===1?'tomo':'tomos');
  $('sin-resultados')?.remove();
  if(!visibles) { const p=document.createElement('p'); p.id='sin-resultados'; p.className='empty'; p.textContent='No encontramos tomos con ese título.'; $('lineas').append(p); }
}
async function cargar(conservar=true) {
  const anteriores = new Map(mangas.map(m=>[m._id,cantidad(m)]));
  const j=await api('/api/mangas'); mangas=j.datos; $('lineas').replaceChildren();
  for(const [i,m] of mangas.entries()) {
    const fila=document.createElement('article'); fila.className='product';
    const portada=document.createElement('div'); portada.className='product-cover'; portada.dataset.tone=String(i%tonos.length); portada.textContent='VOL. '+String(m.numero_tomo).padStart(2,'0'); portada.setAttribute('aria-hidden','true');
    const info=document.createElement('div');
    const nombre=document.createElement('label'); nombre.className='product-name'; nombre.htmlFor='m'+m._id; nombre.textContent=m.titulo;
    const meta=document.createElement('div'); meta.className='product-meta';
    const tomo=document.createElement('span'); tomo.textContent='Tomo '+String(m.numero_tomo).padStart(2,'0');
    const stock=document.createElement('span'); stock.className='stock-label'+(!m.stock?' empty-stock':m.stock<3?' low':''); stock.textContent=!m.stock?'Agotado':m.stock<3?'Últimas '+m.stock+' unidades':m.stock+' disponibles'; meta.append(tomo,stock);
    const precio=document.createElement('div'); precio.className='product-price'; precio.textContent=pesos(m.precio); info.append(nombre,meta,precio);
    const control=document.createElement('div'); control.className='stepper';
    const menos=document.createElement('button'); menos.type='button'; menos.textContent='−'; menos.setAttribute('aria-label','Quitar una unidad de '+m.titulo+', tomo '+m.numero_tomo);
    const input=document.createElement('input'); input.id='m'+m._id; input.type='number'; input.min='0'; input.max=String(m.stock); input.step='1'; input.value=String(conservar?Math.min(anteriores.get(m._id)||0,m.stock):0); input.setAttribute('aria-label','Cantidad de '+m.titulo+', tomo '+m.numero_tomo);
    const mas=document.createElement('button'); mas.type='button'; mas.textContent='+'; mas.setAttribute('aria-label','Agregar una unidad de '+m.titulo+', tomo '+m.numero_tomo);
    menos.disabled=mas.disabled=input.disabled=!m.stock;
    function corregir() { input.value=String(Math.max(0,Math.min(m.stock,Math.trunc(Number(input.value)||0)))); estimar(); }
    input.addEventListener('input',corregir); menos.addEventListener('click',()=>{input.value=String(cantidad(m)-1);corregir();}); mas.addEventListener('click',()=>{input.value=String(cantidad(m)+1);corregir();});
    control.append(menos,input,mas); fila.append(portada,info,control); $('lineas').append(fila);
  }
  estimar();filtrar();
}
async function accion(trabajo) {
  if(ocupado)return; ocupado=true; $('sincronizar').disabled=true; actualizarBoton();
  try { await trabajo(); } catch(e) { avisar(e.message,'error'); }
  finally { ocupado=false; $('sincronizar').disabled=false;actualizarBoton(); }
}
$('comprobar').addEventListener('click',estado);
$('buscar').addEventListener('input',filtrar);
$('sincronizar').addEventListener('click',()=>accion(async()=>{
  const j=await api('/api/oracle/sincronizar',{}); await cargar();
  $('sync').textContent=`Actualizado: ${j.datos.mangas} tomos y ${j.datos.ventas} ventas`;
  avisar('Catálogo actualizado. Ya puedes revisar las últimas existencias.');
}));
$('venta').addEventListener('submit',e=>{
  e.preventDefault(); if(!listo || !seleccion().length)return;
  accion(async()=>{
    const detalle=seleccion().map(m=>({manga_id:m._id,cantidad:cantidad(m)}));
    const texto=$('registrar').textContent; $('registrar').textContent='Registrando…';
    try {
      let j;
      try { j=await api('/api/oracle/ventas',{cliente_id:Number($('cliente').value),detalle}); }
      catch(error) { avisar(error.message+' Si se perdió la conexión al confirmar, revisa las ventas antes de repetir.','error'); return; }
      avisar(`Venta ${j.datos.folio} registrada. `+(j.datos.sincronizado?'El inventario se actualizó correctamente.':j.datos.advertencia||'Falta actualizar el catálogo. Conserva el folio y sincroniza, sin repetir la compra.'),j.datos.sincronizado?'':'pending');
      for(const m of mangas)$('m'+m._id).value='0';estimar();
      if(j.datos.sincronizado) {
        try { await cargar(false); $('sync').textContent='Inventario actualizado después de la última venta'; }
        catch { avisar(`Venta ${j.datos.folio} registrada. No se pudo refrescar la consulta. Conserva el folio y actualiza el catálogo.`,'pending'); }
      }
    } finally { $('registrar').textContent=texto; }
  });
});
estado(); cargar(false).catch(e=>{ $('lineas').replaceChildren();const p=document.createElement('p');p.className='empty';p.textContent='No se pudo cargar el catálogo.';$('lineas').append(p);$('cuenta').textContent='Sin datos';avisar(e.message,'error'); });
