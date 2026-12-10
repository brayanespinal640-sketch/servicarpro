const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT_INVENTORY || 3003;

app.use(cors());
app.use(express.json());

const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  user: process.env.DB_USER || 'servicar_user',
  password: process.env.DB_PASSWORD || 'servicar_pass',
  database: process.env.DB_NAME || 'servicarpro_db',
  port: process.env.DB_PORT || 5432,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
});


app.get('/health', (req, res) => {
  res.json({ status: 'UP', service: 'MS-04 Inventario y Proveedores' });
});

// ==========================================
// 1. MÓDULO DE PROVEEDORES
// ==========================================
const getSuppliers = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM proveedores WHERE activo = true ORDER BY id DESC');
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createSupplier = async (req, res) => {
  const { nombre, telefono, correo, direccion } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO proveedores (nombre, telefono, correo, direccion) VALUES ($1, $2, $3, $4) RETURNING *',
      [nombre, telefono || null, correo || null, direccion || null]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const updateSupplier = async (req, res) => {
  const { id } = req.params;
  const { nombre, telefono, correo, direccion } = req.body;
  try {
    const result = await pool.query(
      `UPDATE proveedores 
       SET nombre = $1, telefono = $2, correo = $3, direccion = $4 
       WHERE id = $5 AND activo = true RETURNING *`,
      [nombre, telefono, correo, direccion, id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Proveedor no encontrado' });
    }
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const deleteSupplier = async (req, res) => {
  const { id } = req.params;
  try {
    const result = await pool.query(
      'UPDATE proveedores SET activo = false WHERE id = $1 RETURNING *',
      [id]
    );
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Proveedor no encontrado' });
    }
    res.json({ success: true, message: 'Proveedor deshabilitado correctamente' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/suppliers', '/api/v1/inventory/suppliers'], getSuppliers);
app.post(['/suppliers', '/api/v1/inventory/suppliers'], createSupplier);
app.put(['/suppliers/:id', '/api/v1/inventory/suppliers/:id'], updateSupplier);
app.delete(['/suppliers/:id', '/api/v1/inventory/suppliers/:id'], deleteSupplier);

// ==========================================
// 2. MÓDULO DE REPUESTOS Y ALERTAS (HU-20)
// ==========================================
const getParts = async (req, res) => {
  try {
    const { low_stock } = req.query;
    let query = `
      SELECT r.*, p.nombre AS proveedor_nombre,
             (r.stock_actual <= r.stock_minimo) AS alerta_stock_bajo
      FROM repuestos r
      LEFT JOIN proveedores p ON r.proveedor_id = p.id
    `;
    if (low_stock === 'true') {
      query += ' WHERE r.stock_actual <= r.stock_minimo';
    }
    query += ' ORDER BY r.id DESC';

    const result = await pool.query(query);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Consulta en lote para llamadas internas desde MS-03 (Sprint 6)
const getPartsBatch = async (req, res) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return res.json({ success: true, data: [] });
  }
  try {
    const result = await pool.query(
      'SELECT * FROM repuestos WHERE id = ANY($1::int[])',
      [ids.map(Number)]
    );
    res.json({ success: true, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Endpoint dedicado de alertas bajo el mínimo (HU-20)
const getLowStockAlerts = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*, p.nombre AS proveedor_nombre,
             (r.stock_minimo - r.stock_actual) AS deficit
      FROM repuestos r
      LEFT JOIN proveedores p ON r.proveedor_id = p.id
      WHERE r.stock_actual <= r.stock_minimo
      ORDER BY r.stock_actual ASC
    `);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createPart = async (req, res) => {
  const { proveedor_id, codigo, nombre, costo, precio_venta, stock_actual, stock_minimo } = req.body;
  try {
    const stockInicial = parseInt(stock_actual, 10) || 0;
    if (stockInicial < 0) {
      return res.status(400).json({ success: false, message: 'El stock inicial no puede ser negativo' });
    }

    const result = await pool.query(
      `INSERT INTO repuestos (proveedor_id, codigo, nombre, costo, precio_venta, stock_actual, stock_minimo)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [proveedor_id || 1, codigo, nombre, costo, precio_venta, stockInicial, stock_minimo || 5]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/parts', '/api/v1/inventory/parts'], getParts);
app.post(['/parts/batch', '/api/v1/inventory/parts/batch'], getPartsBatch);
app.get(['/alerts/low-stock', '/api/v1/inventory/alerts/low-stock'], getLowStockAlerts);
app.post(['/parts', '/api/v1/inventory/parts'], createPart);

// ==========================================
// 3. MOVIMIENTOS DE INVENTARIO (HU-18 Y SALIDAS INTERNAS SPRINT 6)
// ==========================================
const getMovements = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*, r.codigo AS repuesto_codigo, r.nombre AS repuesto_nombre, r.stock_actual
      FROM movimientos_inventario m
      JOIN repuestos r ON m.repuesto_id = r.id
      ORDER BY m.fecha DESC, m.id DESC
    `);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createMovement = async (req, res) => {
  const { repuesto_id, tipo, cantidad, referencia } = req.body;
  const qty = parseInt(cantidad, 10);
  const tipoUpper = (tipo || '').toUpperCase();

  if (!['ENTRADA', 'SALIDA', 'AJUSTE'].includes(tipoUpper)) {
    return res.status(400).json({ success: false, message: 'Tipo de movimiento inválido (use ENTRADA, SALIDA o AJUSTE)' });
  }
  if (!qty || qty <= 0) {
    return res.status(400).json({ success: false, message: 'La cantidad debe ser mayor a cero' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Bloquear fila FOR UPDATE para concurrencia segura
    const partResult = await client.query(
      'SELECT id, codigo, nombre, precio_venta, stock_actual, stock_minimo FROM repuestos WHERE id = $1 FOR UPDATE',
      [repuesto_id]
    );

    if (partResult.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Repuesto no encontrado' });
    }

    const repuesto = partResult.rows[0];
    const stockPrevio = parseInt(repuesto.stock_actual, 10);
    let nuevoStock = stockPrevio;

    if (tipoUpper === 'ENTRADA') {
      nuevoStock = stockPrevio + qty;
    } else if (tipoUpper === 'SALIDA') {
      if (stockPrevio < qty) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          success: false,
          message: `Stock insuficiente para "${repuesto.nombre}". Disponible: ${stockPrevio}, Solicitado: ${qty}`
        });
      }
      nuevoStock = stockPrevio - qty;
    } else if (tipoUpper === 'AJUSTE') {
      nuevoStock = qty;
    }

    const movResult = await client.query(
      `INSERT INTO movimientos_inventario (repuesto_id, tipo, cantidad, referencia)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [repuesto_id, tipoUpper, qty, referencia || null]
    );

    await client.query(
      'UPDATE repuestos SET stock_actual = $1 WHERE id = $2',
      [nuevoStock, repuesto_id]
    );

    await client.query('COMMIT');

    res.status(201).json({
      success: true,
      data: movResult.rows[0],
      repuesto: {
        id: repuesto.id,
        codigo: repuesto.codigo,
        nombre: repuesto.nombre,
        precio_venta: repuesto.precio_venta,
        stock_minimo: repuesto.stock_minimo
      },
      stock_anterior: stockPrevio,
      stock_actual: nuevoStock,
      alerta_stock_bajo: nuevoStock <= repuesto.stock_minimo
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
};

app.get(['/movements', '/api/v1/inventory/movements'], getMovements);
app.post(['/movements', '/api/v1/inventory/movements'], createMovement);

// ==========================================
// 4. REPORTE DE EXISTENCIAS (SPRINT 8 - HU-23)
// ==========================================
const getInventoryReport = async (req, res) => {
  try {
    const [valuationRes, stockListRes] = await Promise.all([
      pool.query(`
        SELECT 
          COUNT(*) AS total_articulos,
          COALESCE(SUM(stock_actual), 0) AS total_unidades,
          COALESCE(SUM(stock_actual * costo), 0)::NUMERIC(12,2) AS valor_costo_total,
          COALESCE(SUM(stock_actual * precio_venta), 0)::NUMERIC(12,2) AS valor_venta_total,
          COUNT(*) FILTER (WHERE stock_actual <= stock_minimo) AS articulos_stock_bajo
        FROM repuestos
      `),
      pool.query(`
        SELECT r.*, p.nombre AS proveedor_nombre,
               (r.stock_actual * r.costo)::NUMERIC(10,2) AS valor_inventario
        FROM repuestos r
        LEFT JOIN proveedores p ON r.proveedor_id = p.id
        ORDER BY r.stock_actual ASC
      `)
    ]);

    res.json({
      success: true,
      resumen: valuationRes.rows[0],
      existencias: stockListRes.rows
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/reports/inventory', '/api/v1/inventory/reports/inventory'], getInventoryReport);

app.listen(PORT, () => {
  console.log(`Microservicio Inventario corriendo en puerto ${PORT}`);
});