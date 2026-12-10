const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT_BILLING || 3004;
const MS_OPERATIONS_URL = process.env.MS_OPERATIONS_URL || 'http://ms-operations:3002';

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
  res.json({
    status: 'UP',
    service: 'MS-05: Billing and Payments Service',
    timestamp: new Date()
  });
});

// ==========================================
// 1. LISTADO Y CONSULTA DE FACTURAS (HU-21)
// ==========================================
const getInvoices = async (req, res) => {
  try {
    const { estado, search } = req.query;
    let query = 'SELECT * FROM vw_facturas_saldos WHERE 1=1';
    const params = [];

    if (estado) {
      params.push(estado);
      query += ` AND estado = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (numero_factura ILIKE $${params.length} OR numero_orden ILIKE $${params.length} OR cliente_nombre ILIKE $${params.length} OR vehiculo_placa ILIKE $${params.length})`;
    }

    query += ' ORDER BY id DESC';
    const result = await pool.query(query, params);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const getInvoiceById = async (req, res) => {
  const { id } = req.params;
  try {
    const invRes = await pool.query('SELECT * FROM vw_facturas_saldos WHERE id = $1', [id]);
    if (invRes.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Factura no encontrada' });
    }

    const [itemsRes, paymentsRes] = await Promise.all([
      pool.query('SELECT * FROM factura_detalles WHERE factura_id = $1 ORDER BY id ASC', [id]),
      pool.query('SELECT * FROM pagos WHERE factura_id = $1 ORDER BY fecha DESC, id DESC', [id])
    ]);

    res.json({
      success: true,
      data: {
        ...invRes.rows[0],
        detalles: itemsRes.rows,
        pagos: paymentsRes.rows
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Endpoint interno consultado por MS-03 antes de permitir entregar/cerrar una orden
const checkOrderValidInvoice = async (req, res) => {
  const { ordenId } = req.params;
  try {
    const result = await pool.query(
      `SELECT * FROM vw_facturas_saldos 
       WHERE orden_id = $1 AND estado != 'ANULADA' 
       ORDER BY id DESC LIMIT 1`,
      [ordenId]
    );

    if (result.rowCount === 0) {
      return res.json({ success: true, has_valid_invoice: false, factura: null });
    }

    res.json({
      success: true,
      has_valid_invoice: true,
      factura: result.rows[0]
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ==========================================
// 2. EMITIR FACTURA CON PRECIOS HISTÓRICOS (HU-21)
// ==========================================
const createInvoiceFromOrder = async (req, res) => {
  const { orden_id } = req.body;
  const client = await pool.connect();

  try {
    // 1. Verificar que no exista ya una factura activa (no anulada) para esa orden
    const existingRes = await client.query(
      "SELECT id, numero_factura FROM facturas WHERE orden_id = $1 AND estado != 'ANULADA'",
      [orden_id]
    );
    if (existingRes.rowCount > 0) {
      return res.status(409).json({
        success: false,
        message: `La orden ya cuenta con la factura vigente ${existingRes.rows[0].numero_factura}`
      });
    }

    // 2. Obtener detalle completo de la orden desde MS-03
    const orderRes = await fetch(`${MS_OPERATIONS_URL}/orders/${orden_id}`);
    if (!orderRes.ok) {
      return res.status(404).json({ success: false, message: 'Orden de trabajo no encontrada en MS-03' });
    }
    const orderPayload = await orderRes.json();
    const orden = orderPayload.data;

    if (!['TERMINADA', 'ENTREGADA'].includes(orden.estado)) {
      return res.status(400).json({
        success: false,
        message: `Solo se pueden facturar órdenes en estado TERMINADA (Estado actual: ${orden.estado})`
      });
    }

    const servicios = orden.servicios || [];
    const repuestos = orden.repuestos || [];

    if (servicios.length === 0 && repuestos.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'La orden no tiene servicios ni repuestos registrados para facturar'
      });
    }

    await client.query('BEGIN');

    // Calcular subtotales congelados desde los precios históricos de la orden
    let subtotalServicios = 0;
    const detalles = [];

    for (const s of servicios) {
      const sub = Number(s.cantidad) * parseFloat(s.precio_aplicado);
      subtotalServicios += sub;
      detalles.push({
        tipo_item: 'SERVICIO',
        descripcion: s.servicio_nombre,
        cantidad: Number(s.cantidad),
        precio_unitario: parseFloat(s.precio_aplicado),
        subtotal: sub
      });
    }

    let subtotalRepuestos = 0;
    for (const r of repuestos) {
      const sub = Number(r.cantidad) * parseFloat(r.precio_aplicado);
      subtotalRepuestos += sub;
      detalles.push({
        tipo_item: 'REPUESTO',
        descripcion: `${r.codigo_repuesto} - ${r.nombre_repuesto}`,
        cantidad: Number(r.cantidad),
        precio_unitario: parseFloat(r.precio_aplicado),
        subtotal: sub
      });
    }

    const subtotal = Number((subtotalServicios + subtotalRepuestos).toFixed(2));
    const impuesto = Number((subtotal * 0.15).toFixed(2)); // ISV 15% Honduras
    const total = Number((subtotal + impuesto).toFixed(2));

    // Generar correlativo único de factura
    const seqRes = await client.query('SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM facturas');
    const numeroFactura = `FAC-${new Date().getFullYear()}-${String(seqRes.rows[0].next_id).padStart(4, '0')}`;

    const invInsert = await client.query(
      `INSERT INTO facturas (
        numero_factura, orden_id, cliente_nombre, vehiculo_placa,
        subtotal_servicios, subtotal_repuestos, subtotal, impuesto, total, estado
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PENDIENTE') RETURNING *`,
      [
        numeroFactura,
        orden.id,
        orden.cliente_nombre,
        orden.placa,
        subtotalServicios,
        subtotalRepuestos,
        subtotal,
        impuesto,
        total
      ]
    );

    const factura = invInsert.rows[0];

    for (const item of detalles) {
      await client.query(
        `INSERT INTO factura_detalles (factura_id, tipo_item, descripcion, cantidad, precio_unitario, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [factura.id, item.tipo_item, item.descripcion, item.cantidad, item.precio_unitario, item.subtotal]
      );
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: factura });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
};

// Anular factura (solo si no tiene pagos aplicados)
const cancelInvoice = async (req, res) => {
  const { id } = req.params;
  try {
    const invRes = await pool.query('SELECT * FROM vw_facturas_saldos WHERE id = $1', [id]);
    if (invRes.rowCount === 0) return res.status(404).json({ success: false, message: 'Factura no encontrada' });

    const factura = invRes.rows[0];
    if (parseFloat(factura.total_pagado) > 0) {
      return res.status(400).json({ success: false, message: 'No se puede anular una factura que ya tiene pagos registrados' });
    }

    await pool.query("UPDATE facturas SET estado = 'ANULADA' WHERE id = $1", [id]);
    res.json({ success: true, message: 'Factura anulada correctamente' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ==========================================
// 3. REGISTRO DE PAGOS SIN EXCEDER SALDO (HU-22)
// ==========================================
const registerPayment = async (req, res) => {
  const { id } = req.params;
  const { importe, metodo, referencia, cajero_responsable } = req.body;
  const montoPago = Number(parseFloat(importe).toFixed(2));

  if (!montoPago || montoPago <= 0) {
    return res.status(400).json({ success: false, message: 'El importe del pago debe ser mayor a cero' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Bloquear factura para evitar pagos simultáneos que excedan el saldo
    const lockRes = await client.query('SELECT * FROM facturas WHERE id = $1 FOR UPDATE', [id]);
    if (lockRes.rowCount === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ success: false, message: 'Factura no encontrada' });
    }

    const factura = lockRes.rows[0];
    if (factura.estado === 'ANULADA') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'No se pueden registrar pagos en una factura anulada' });
    }
    if (factura.estado === 'PAGADA') {
      await client.query('ROLLBACK');
      return res.status(400).json({ success: false, message: 'Esta factura ya se encuentra pagada en su totalidad' });
    }

    const paidRes = await client.query('SELECT COALESCE(SUM(importe), 0) AS pagado FROM pagos WHERE factura_id = $1', [id]);
    const pagadoPrevio = Number(parseFloat(paidRes.rows[0].pagado).toFixed(2));
    const totalFactura = Number(parseFloat(factura.total).toFixed(2));
    const saldoActual = Number((totalFactura - pagadoPrevio).toFixed(2));

    // Validación estricta: Prohibir que el pago exceda el saldo pendiente
    if (montoPago > saldoActual) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        success: false,
        message: `El monto ingresado (L. ${montoPago.toFixed(2)}) excede el saldo pendiente de la factura (L. ${saldoActual.toFixed(2)})`
      });
    }

    const payInsert = await client.query(
      `INSERT INTO pagos (factura_id, importe, metodo, referencia, cajero_responsable)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, montoPago, metodo || 'EFECTIVO', referencia || null, cajero_responsable || 'Caja']
    );

    const nuevoPagado = Number((pagadoPrevio + montoPago).toFixed(2));
    const nuevoSaldo = Number((totalFactura - nuevoPagado).toFixed(2));
    const nuevoEstado = nuevoSaldo <= 0 ? 'PAGADA' : 'PARCIAL';

    await client.query('UPDATE facturas SET estado = $1 WHERE id = $2', [nuevoEstado, id]);

    await client.query('COMMIT');
    res.status(201).json({
      success: true,
      data: payInsert.rows[0],
      estado_factura: nuevoEstado,
      saldo_restante: nuevoSaldo
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
};

// ==========================================
// 4. REPORTES FINANCIEROS Y DE PAGOS (SPRINT 8 - HU-23)
// ==========================================
const getFinancialReport = async (req, res) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query;
    const params = [];
    let dateFilter = '';

    if (fecha_inicio) {
      params.push(fecha_inicio);
      dateFilter += ` AND fecha::date >= $${params.length}::date`;
    }
    if (fecha_fin) {
      params.push(fecha_fin);
      dateFilter += ` AND fecha::date <= $${params.length}::date`;
    }

    const [summaryRes, byMethodRes, paymentsListRes] = await Promise.all([
      pool.query(`
        SELECT 
          COUNT(*) FILTER (WHERE estado != 'ANULADA') AS facturas_emitidas,
          COUNT(*) FILTER (WHERE estado = 'PAGADA') AS facturas_pagadas,
          COUNT(*) FILTER (WHERE estado IN ('PENDIENTE', 'PARCIAL')) AS facturas_por_cobrar,
          COALESCE(SUM(total) FILTER (WHERE estado != 'ANULADA'), 0) AS total_facturado,
          COALESCE(SUM(total_pagado) FILTER (WHERE estado != 'ANULADA'), 0) AS total_recaudado,
          COALESCE(SUM(saldo_pendiente) FILTER (WHERE estado IN ('PENDIENTE', 'PARCIAL')), 0) AS total_pendiente
        FROM vw_facturas_saldos
        WHERE 1=1 ${dateFilter}
      `, params),
      pool.query(`
        SELECT metodo, COUNT(*) AS cantidad_pagos, COALESCE(SUM(importe), 0) AS total
        FROM pagos
        WHERE 1=1 ${dateFilter}
        GROUP BY metodo
        ORDER BY total DESC
      `, params),
      pool.query(`
        SELECT p.*, f.numero_factura, f.cliente_nombre
        FROM pagos p
        JOIN facturas f ON p.factura_id = f.id
        WHERE 1=1 ${dateFilter.replace(/fecha/g, 'p.fecha')}
        ORDER BY p.fecha DESC
        LIMIT 50
      `, params)
    ]);

    res.json({
      success: true,
      resumen: summaryRes.rows[0],
      por_metodo: byMethodRes.rows,
      pagos: paymentsListRes.rows
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/invoices', '/api/v1/billing/invoices'], getInvoices);
app.get(['/invoices/:id', '/api/v1/billing/invoices/:id'], getInvoiceById);
app.get(['/orders/:ordenId/valid-invoice', '/api/v1/billing/orders/:ordenId/valid-invoice'], checkOrderValidInvoice);
app.post(['/invoices', '/api/v1/billing/invoices'], createInvoiceFromOrder);
app.put(['/invoices/:id/cancel', '/api/v1/billing/invoices/:id/cancel'], cancelInvoice);
app.post(['/invoices/:id/payments', '/api/v1/billing/invoices/:id/payments'], registerPayment);
app.get(['/reports/financial', '/api/v1/billing/reports/financial'], getFinancialReport);

app.listen(PORT, () => {
  console.log(`Microservicio de Facturación y Pagos en puerto ${PORT}`);
});