import oracledb from 'oracledb';

export function validarVenta(body) {
  if (!body || !Number.isSafeInteger(body.cliente_id) || body.cliente_id <= 0 || !Array.isArray(body.detalle) || !body.detalle.length || body.detalle.length > 100)
    throw Object.assign(new Error('Indica un cliente y entre 1 y 100 líneas.'), { status: 400 });
  const detalle = body.detalle.map(d => {
    if (!d || !Number.isSafeInteger(d.manga_id) || d.manga_id < 1 || !Number.isSafeInteger(d.cantidad) || d.cantidad < 1 || d.cantidad > 999999999)
      throw Object.assign(new Error('Los IDs y cantidades deben ser enteros positivos.'), { status: 400 });
    return { manga_id: d.manga_id, cantidad: d.cantidad };
  }).sort((a,b) => a.manga_id - b.manga_id);
  if (new Set(detalle.map(d => d.manga_id)).size !== detalle.length)
    throw Object.assign(new Error('Cada tomo debe aparecer una sola vez.'), { status: 400 });
  return { cliente_id: body.cliente_id, detalle };
}

export class ServicioOracle {
  constructor(config, dbMongo) { this.config = config; this.dbMongo = dbMongo; this.pool = null; this.enCola = Promise.resolve(); }
  get habilitado() { return Boolean(this.config.user && this.config.password && this.config.connectString); }
  async conexion() {
    if (!this.habilitado) throw Object.assign(new Error('Completa ORACLE_USER, ORACLE_PASSWORD y ORACLE_CONNECT_STRING en .env.'), { status: 503 });
    if (!this.pool) {
      this.pool = oracledb.createPool({ ...this.config, poolMin: 0, poolMax: 2, poolIncrement: 1 });
      try { await this.pool; } catch (error) { this.pool = null; throw error; }
    }
    return (await this.pool).getConnection();
  }
  async estado() {
    if (!this.habilitado) return { habilitado: false, listo: false };
    const c = await this.conexion();
    try {
      const r = await c.execute('SELECT ms_total_negocio() TOTAL FROM dual', {}, { outFormat: oracledb.OUT_FORMAT_OBJECT });
      return { habilitado: true, listo: true, total: r.rows[0].TOTAL };
    } finally { await c.close(); }
  }
  // Serializa venta y proyección en este proceso local para evitar instantáneas superpuestas.
  exclusivo(accion) {
    const resultado = this.enCola.then(accion);
    this.enCola = resultado.catch(() => {});
    return resultado;
  }
  async registrarVenta(body) {
    const venta = validarVenta(body);
    return this.exclusivo(async () => {
      const c = await this.conexion(); let folio;
      try {
        const Ids = await c.getDbObjectClass('MS_TIENDA.T_NUMEROS');
        const r = await c.execute(`BEGIN ms_tienda.registrar_venta(:cliente, :ids, :cantidades, :folio); END;`, {
          cliente: venta.cliente_id,
          ids: new Ids(venta.detalle.map(d => d.manga_id)),
          cantidades: new Ids(venta.detalle.map(d => d.cantidad)),
          folio: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        });
        folio = r.outBinds.folio;
        await c.commit();
      } catch(error) {
        await c.rollback();
        if (error.errorNum >= 20000 && error.errorNum <= 20099) {
          error.status = 422;
          error.message = error.message.split('\n')[0].replace(/^ORA-\d+:\s*/, '');
        }
        throw error;
      } finally { await c.close(); }
      // La venta ya se confirmó. Un fallo documental nunca repite el registro en Oracle.
      try { return { folio, sincronizado: true, resumen: await this.proyectar() }; }
      catch { return { folio, sincronizado: false, advertencia: 'Venta confirmada en Oracle. Actualiza la proyección con Sincronizar, no vuelvas a registrar la venta.' }; }
    });
  }
  async sincronizar() { return this.exclusivo(() => this.proyectar()); }
  async proyectar() {
    const c = await this.conexion();
    const filas = async sql => (await c.execute(sql, {}, { outFormat: oracledb.OUT_FORMAT_OBJECT })).rows;
    try {
      // Todas las consultas pertenecen a la misma instantánea Oracle.
      await c.execute('SET TRANSACTION READ ONLY');
      const mangas = await filas('SELECT id, titulo, numero_tomo, precio, stock, editorial FROM ms_mangas ORDER BY id');
      const clientes = await filas('SELECT id, nombre, apellido, correo, telefono FROM ms_clientes ORDER BY id');
      const ventas = await filas('SELECT id, cliente_id, fecha, total FROM ms_ventas ORDER BY id');
      const detalle = await filas('SELECT d.*, m.titulo, m.numero_tomo FROM ms_detalle d JOIN ms_mangas m ON m.id=d.manga_id ORDER BY d.venta_id,d.manga_id');
      const autores = await filas('SELECT ma.manga_id, a.nombre, a.apellido FROM ms_manga_autor ma JOIN ms_autores a ON a.id=ma.autor_id ORDER BY ma.manga_id,a.id');
      const generos = await filas('SELECT mg.manga_id,g.nombre FROM ms_manga_genero mg JOIN ms_generos g ON g.id=mg.genero_id ORDER BY mg.manga_id,g.id');
      const docs = convertirSnapshot({ mangas, clientes, ventas, detalle, autores, generos });
      const estado = await this.dbMongo.listCollections({}, { nameOnly: true }).toArray();
      if (!['mangas','clientes','ventas'].every(n => estado.some(x=>x.name===n)))
        throw new Error('Prepara primero las colecciones de MongoDB con npm run preparar-demo.');
      // Hasta terminar puede verse una copia parcial: consistencia eventual, sin transacción distribuida.
      for (const nombre of ['mangas','clientes','ventas']) {
        if (docs[nombre].length) await this.dbMongo.collection(nombre).bulkWrite(docs[nombre].map(doc => ({ replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })));
      }
      const resumen = Object.fromEntries(Object.entries(docs).map(([k,v]) => [k,v.length]));
      await this.dbMongo.collection('sincronizacion').updateOne({ _id: 'oracle' }, { $set: { fecha: new Date(), resumen } }, { upsert: true });
      return resumen;
    } finally { await c.rollback(); await c.close(); }
  }
  async cerrar() { if (this.pool) await (await this.pool).close(0); }
}

export function convertirSnapshot(s) {
  const numero = valor => Number(valor);
  return {
    mangas: s.mangas.map(m => ({ _id: numero(m.ID), titulo: m.TITULO, numero_tomo: numero(m.NUMERO_TOMO), precio: numero(m.PRECIO), stock: numero(m.STOCK), editorial: m.EDITORIAL,
      autores: s.autores.filter(a=>a.MANGA_ID===m.ID).map(a=>({nombre:a.NOMBRE,apellido:a.APELLIDO})),
      generos: s.generos.filter(g=>g.MANGA_ID===m.ID).map(g=>g.NOMBRE) })),
    clientes: s.clientes.map(c => ({ _id: numero(c.ID), nombre: c.NOMBRE, apellido: c.APELLIDO, correo: c.CORREO, ...(c.TELEFONO ? {telefono:c.TELEFONO} : {}) })),
    ventas: s.ventas.map(v => ({ _id: numero(v.ID), cliente_id: numero(v.CLIENTE_ID), fecha: new Date(v.FECHA), origen:'Oracle', total: numero(v.TOTAL),
      detalle: s.detalle.filter(d=>d.VENTA_ID===v.ID).map(d=>({manga_id:numero(d.MANGA_ID), titulo:d.TITULO,numero_tomo:numero(d.NUMERO_TOMO),cantidad:numero(d.CANTIDAD),precio_unitario:numero(d.PRECIO_UNITARIO)})) }))
  };
}
