const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT_OPERATIONS || 3002;
const MS_CUSTOMERS_URL = process.env.MS_CUSTOMERS_URL || 'http://ms-customers:3001';
const MS_INVENTORY_URL = process.env.MS_INVENTORY_URL || 'http://ms-inventory:3003';
const MS_BILLING_URL = process.env.MS_BILLING_URL || 'http://ms-billing:3004';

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
    service: 'MS-03: Workshop Operations Service (Sprints 4-8)',
    timestamp: new Date()
  });
});

// ==========================================
// 1. CATÁLOGO DE SERVICIOS
// ==========================================
const getServices = async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM servicios WHERE activo = true ORDER BY id DESC');
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createService = async (req, res) => {
  const { nombre, descripcion, precio_base } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO servicios (nombre, descripcion, precio_base) VALUES ($1, $2, $3) RETURNING *',
      [nombre, descripcion || null, parseFloat(precio_base)]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const deleteService = async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('UPDATE servicios SET activo = false WHERE id = $1', [id]);
    res.json({ success: true, message: 'Servicio desactivado' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/services', '/api/v1/operations/services'], getServices);
app.post(['/services', '/api/v1/operations/services'], createService);
app.delete(['/services/:id', '/api/v1/operations/services/:id'], deleteService);

// ==========================================
// 2. GESTIÓN DE MECÁNICOS
// ==========================================
const getMechanics = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT m.*, u.username 
      FROM mecanicos m
      LEFT JOIN usuarios u ON m.usuario_id = u.id
      WHERE m.activo = true
      ORDER BY m.id ASC
    `);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createMechanic = async (req, res) => {
  const { nombre, especialidad, telefono, usuario_id } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO mecanicos (nombre, especialidad, telefono, usuario_id) VALUES ($1, $2, $3, $4) RETURNING *',
      [nombre, especialidad, telefono || null, usuario_id || null]
    );
    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const deleteMechanic = async (req, res) => {
  const { id } = req.params;
  try {
    await pool.query('UPDATE mecanicos SET activo = false WHERE id = $1', [id]);
    res.json({ success: true, message: 'Mecánico desactivado' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/mechanics', '/api/v1/operations/mechanics'], getMechanics);
app.post(['/mechanics', '/api/v1/operations/mechanics'], createMechanic);
app.delete(['/mechanics/:id', '/api/v1/operations/mechanics/:id'], deleteMechanic);

// ==========================================
// 3. GESTIÓN DE CITAS
// ==========================================
const getAppointments = async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT ci.*, 
             c.nombres || ' ' || c.apellidos AS cliente_nombre,
             v.placa, v.marca, v.modelo
      FROM citas ci
      JOIN clientes c ON ci.cliente_id = c.id
      JOIN vehiculos v ON ci.vehiculo_id = v.id
      ORDER BY ci.fecha_hora ASC
    `);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createAppointment = async (req, res) => {
  const { cliente_id, vehiculo_id, fecha_hora, motivo } = req.body;
  try {
    const vehicleRes = await fetch(`${MS_CUSTOMERS_URL}/vehicles/${vehiculo_id}`);
    if (!vehicleRes.ok) {
      return res.status(404).json({ success: false, message: 'El vehículo no existe en MS-02' });
    }
    const vehicleData = await vehicleRes.json();
    const vehiculo = vehicleData?.data;

    if (!vehiculo || Number(vehiculo.cliente_id) !== Number(cliente_id)) {
      return res.status(400).json({ success: false, message: 'El vehículo no pertenece al cliente indicado' });
    }

    const conflictCheck = await pool.query(
      `SELECT id FROM citas 
       WHERE estado != 'CANCELADA' 
       AND ABS(EXTRACT(EPOCH FROM (fecha_hora - $1::timestamp))) < 3600`,
      [fecha_hora]
    );

    if (conflictCheck.rowCount > 0) {
      return res.status(409).json({ success: false, message: 'Horario no disponible. Ya existe una cita en ese bloque de 1 hora.' });
    }

    const result = await pool.query(
      `INSERT INTO citas (cliente_id, vehiculo_id, fecha_hora, motivo, estado) 
       VALUES ($1, $2, $3, $4, 'PROGRAMADA') RETURNING *`,
      [cliente_id, vehiculo_id, fecha_hora, motivo]
    );

    res.status(201).json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const updateAppointmentStatus = async (req, res) => {
  const { id } = req.params;
  const { fecha_hora, estado } = req.body;
  try {
    if (fecha_hora && estado !== 'CANCELADA') {
      const conflictCheck = await pool.query(
        `SELECT id FROM citas 
         WHERE id != $1 AND estado != 'CANCELADA' 
         AND ABS(EXTRACT(EPOCH FROM (fecha_hora - $2::timestamp))) < 3600`,
        [id, fecha_hora]
      );
      if (conflictCheck.rowCount > 0) {
        return res.status(409).json({ success: false, message: 'El nuevo horario ya está ocupado.' });
      }
    }

    const result = await pool.query(
      `UPDATE citas 
       SET fecha_hora = COALESCE($1, fecha_hora), 
           estado = COALESCE($2, estado) 
       WHERE id = $3 RETURNING *`,
      [fecha_hora || null, estado || null, id]
    );

    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Cita no encontrada' });
    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/appointments', '/api/v1/operations/appointments'], getAppointments);
app.post(['/appointments', '/api/v1/operations/appointments'], createAppointment);
app.put(['/appointments/:id', '/api/v1/operations/appointments/:id'], updateAppointmentStatus);

// ==========================================
// 4. ÓRDENES DE TRABAJO (SPRINTS 5-8)
// ==========================================
const TRANSICIONES_PERMITIDAS = {
  ABIERTA: ['EN_DIAGNOSTICO', 'CANCELADA'],
  EN_DIAGNOSTICO: ['EN_REPARACION', 'CANCELADA'],
  EN_REPARACION: ['TERMINADA', 'EN_DIAGNOSTICO'],
  TERMINADA: ['ENTREGADA', 'EN_REPARACION'],
  ENTREGADA: ['EN_REPARACION'],
  CANCELADA: ['ABIERTA']
};

const getOrders = async (req, res) => {
  try {
    const { estado, mecanico_id, usuario_id, search } = req.query;
    let query = `
      SELECT o.*,
             v.placa, v.marca, v.modelo, v.anio,
             c.id AS cliente_id, c.nombres || ' ' || c.apellidos AS cliente_nombre, c.telefono AS cliente_telefono,
             m.nombre AS mecanico_nombre, m.especialidad AS mecanico_especialidad, m.usuario_id AS mecanico_usuario_id,
             COALESCE((SELECT SUM(os.cantidad * os.precio_aplicado) FROM orden_servicios os WHERE os.orden_id = o.id), 0) AS total_servicios,
             COALESCE((SELECT SUM(orp.cantidad * orp.precio_aplicado) FROM orden_repuestos orp WHERE orp.orden_id = o.id), 0) AS total_repuestos
      FROM ordenes_trabajo o
      JOIN vehiculos v ON o.vehiculo_id = v.id
      JOIN clientes c ON v.cliente_id = c.id
      LEFT JOIN mecanicos m ON o.mecanico_id = m.id
      WHERE 1=1
    `;
    const params = [];

    if (estado) {
      params.push(estado);
      query += ` AND o.estado = $${params.length}`;
    }
    if (mecanico_id) {
      params.push(parseInt(mecanico_id, 10));
      query += ` AND o.mecanico_id = $${params.length}`;
    }
    if (usuario_id) {
      params.push(parseInt(usuario_id, 10));
      query += ` AND m.usuario_id = $${params.length}`;
    }
    if (search) {
      params.push(`%${search}%`);
      query += ` AND (o.numero_orden ILIKE $${params.length} OR v.placa ILIKE $${params.length} OR c.nombres ILIKE $${params.length} OR c.apellidos ILIKE $${params.length})`;
    }

    query += ' ORDER BY o.id DESC';
    const result = await pool.query(query, params);
    res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Detalle integral de la orden (incluye consulta a MS-05 para ver estado de factura asociada)
const getOrderById = async (req, res) => {
  const { id } = req.params;
  try {
    const orderRes = await pool.query(`
      SELECT o.*,
             v.placa, v.marca, v.modelo, v.anio, v.color,
             c.nombres || ' ' || c.apellidos AS cliente_nombre, c.telefono AS cliente_telefono,
             m.nombre AS mecanico_nombre, m.especialidad AS mecanico_especialidad
      FROM ordenes_trabajo o
      JOIN vehiculos v ON o.vehiculo_id = v.id
      JOIN clientes c ON v.cliente_id = c.id
      LEFT JOIN mecanicos m ON o.mecanico_id = m.id
      WHERE o.id = $1
    `, [id]);

    if (orderRes.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Orden de trabajo no encontrada' });
    }

    const [servicesRes, partsRes, historyRes] = await Promise.all([
      pool.query(`
        SELECT os.*, s.nombre AS servicio_nombre, s.descripcion AS servicio_descripcion
        FROM orden_servicios os
        JOIN servicios s ON os.servicio_id = s.id
        WHERE os.orden_id = $1
        ORDER BY os.id ASC
      `, [id]),
      pool.query('SELECT * FROM orden_repuestos WHERE orden_id = $1 ORDER BY id ASC', [id]),
      pool.query('SELECT * FROM orden_historial_estados WHERE orden_id = $1 ORDER BY fecha DESC, id DESC', [id])
    ]);

    // Consultar factura asociada en MS-05 (integración Sprint 7 & 8)
    let facturaAsociada = null;
    try {
      const billRes = await fetch(`${MS_BILLING_URL}/orders/${id}/valid-invoice`);
      if (billRes.ok) {
        const billData = await billRes.json();
        facturaAsociada = billData.factura || null;
      }
    } catch {
      facturaAsociada = null;
    }

    res.json({
      success: true,
      data: {
        ...orderRes.rows[0],
        servicios: servicesRes.rows,
        repuestos: partsRes.rows,
        historial: historyRes.rows,
        factura: facturaAsociada
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const createOrder = async (req, res) => {
  const { vehiculo_id, cita_id, mecanico_id, descripcion_problema, usuario_responsable } = req.body;
  const client = await pool.connect();

  try {
    const vehicleRes = await fetch(`${MS_CUSTOMERS_URL}/vehicles/${vehiculo_id}`);
    if (!vehicleRes.ok) {
      return res.status(404).json({ success: false, message: 'Vehículo no encontrado en MS-02' });
    }

    await client.query('BEGIN');

    const seqRes = await client.query("SELECT COALESCE(MAX(id), 0) + 1 AS next_id FROM ordenes_trabajo");
    const nextNum = String(seqRes.rows[0].next_id).padStart(4, '0');
    const year = new Date().getFullYear();
    const numero_orden = `OT-${year}-${nextNum}`;

    const orderRes = await client.query(
      `INSERT INTO ordenes_trabajo (numero_orden, vehiculo_id, cita_id, mecanico_id, descripcion_problema, estado)
       VALUES ($1, $2, $3, $4, $5, 'ABIERTA') RETURNING *`,
      [numero_orden, vehiculo_id, cita_id || null, mecanico_id || null, descripcion_problema || 'Ingreso a taller']
    );

    const orden = orderRes.rows[0];

    await client.query(
      `INSERT INTO orden_historial_estados (orden_id, estado_anterior, estado_nuevo, observacion, usuario_responsable)
       VALUES ($1, NULL, 'ABIERTA', $2, $3)`,
      [orden.id, 'Apertura de orden de trabajo', usuario_responsable || 'Sistema']
    );

    if (cita_id) {
      await client.query("UPDATE citas SET estado = 'COMPLETADA' WHERE id = $1", [cita_id]);
    }

    await client.query('COMMIT');
    res.status(201).json({ success: true, data: orden });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ success: false, error: err.message });
  } finally {
    client.release();
  }
};

const assignMechanic = async (req, res) => {
  const { id } = req.params;
  const { mecanico_id, usuario_responsable } = req.body;
  try {
    const mechRes = await pool.query('SELECT nombre FROM mecanicos WHERE id = $1', [mecanico_id]);
    if (mechRes.rowCount === 0) return res.status(404).json({ success: false, message: 'Mecánico no encontrado' });

    const orderRes = await pool.query(
      'UPDATE ordenes_trabajo SET mecanico_id = $1 WHERE id = $2 RETURNING *',
      [mecanico_id, id]
    );
    if (orderRes.rowCount === 0) return res.status(404).json({ success: false, message: 'Orden no encontrada' });

    await pool.query(
      `INSERT INTO orden_historial_estados (orden_id, estado_anterior, estado_nuevo, observacion, usuario_responsable)
       VALUES ($1, $2, $2, $3, $4)`,
      [id, orderRes.rows[0].estado, `Mecánico asignado: ${mechRes.rows[0].nombre}`, usuario_responsable || 'Sistema']
    );

    res.json({ success: true, data: orderRes.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// Cambio de estado: Cierre/Entrega (ENTREGADA) condicionado a factura vigente en MS-05 (Sprint 7)
const changeOrderStatus = async (req, res) => {
  const { id } = req.params;
  const { nuevo_estado, observacion, usuario_responsable } = req.body;

  try {
    const currentRes = await pool.query('SELECT * FROM ordenes_trabajo WHERE id = $1', [id]);
    if (currentRes.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Orden no encontrada' });
    }

    const orden = currentRes.rows[0];
    const estadoActual = orden.estado;
    const permitidos = TRANSICIONES_PERMITIDAS[estadoActual] || [];

    if (!permitidos.includes(nuevo_estado)) {
      return res.status(400).json({
        success: false,
        message: `Transición no permitida de ${estadoActual} a ${nuevo_estado}.`
      });
    }

    // Regla Sprint 7: Cierre / Entrega de orden condicionado a factura vigente en MS-05
    if (nuevo_estado === 'ENTREGADA') {
      const billCheckRes = await fetch(`${MS_BILLING_URL}/orders/${id}/valid-invoice`);
      if (!billCheckRes.ok) {
        return res.status(502).json({
          success: false,
          message: 'No se pudo verificar la facturación en MS-05 para cerrar la orden.'
        });
      }
      const billCheckData = await billCheckRes.json();
      if (!billCheckData.has_valid_invoice) {
        return res.status(400).json({
          success: false,
          message: 'Bloqueado (Sprint 7): No se puede cerrar/entregar la orden sin emitir primero una factura vigente en Facturación y Pagos.'
        });
      }
    }

    const esReapertura = (estadoActual === 'TERMINADA' || estadoActual === 'ENTREGADA') && nuevo_estado === 'EN_REPARACION';
    if (esReapertura && (!observacion || observacion.trim() === '')) {
      return res.status(400).json({
        success: false,
        message: 'Debe ingresar un motivo obligatorio para reabrir una orden cerrada.'
      });
    }

    const fechaCierre = ['TERMINADA', 'ENTREGADA'].includes(nuevo_estado) ? new Date() : null;

    const updatedRes = await pool.query(
      'UPDATE ordenes_trabajo SET estado = $1, fecha_cierre = $2 WHERE id = $3 RETURNING *',
      [nuevo_estado, fechaCierre, id]
    );

    const textoObs = esReapertura
      ? `[REAPERTURA] ${observacion}`
      : (observacion || `Cambio de estado a ${nuevo_estado}`);

    await pool.query(
      `INSERT INTO orden_historial_estados (orden_id, estado_anterior, estado_nuevo, observacion, usuario_responsable)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, estadoActual, nuevo_estado, textoObs, usuario_responsable || 'Sistema']
    );

    res.json({ success: true, data: updatedRes.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const updateOrderDiagnosis = async (req, res) => {
  const { id } = req.params;
  const { diagnostico, usuario_responsable } = req.body;
  try {
    const result = await pool.query(
      'UPDATE ordenes_trabajo SET diagnostico = $1 WHERE id = $2 RETURNING *',
      [diagnostico, id]
    );
    if (result.rowCount === 0) return res.status(404).json({ success: false, message: 'Orden no encontrada' });

    await pool.query(
      `INSERT INTO orden_historial_estados (orden_id, estado_anterior, estado_nuevo, observacion, usuario_responsable)
       VALUES ($1, $2, $2, 'Actualización de diagnóstico técnico', $3)`,
      [id, result.rows[0].estado, usuario_responsable || 'Mecánico']
    );

    res.json({ success: true, data: result.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const addServiceToOrder = async (req, res) => {
  const { id } = req.params;
  const { servicio_id, cantidad } = req.body;
  const qty = parseInt(cantidad, 10) || 1;
  try {
    const srvRes = await pool.query('SELECT * FROM servicios WHERE id = $1 AND activo = true', [servicio_id]);
    if (srvRes.rowCount === 0) return res.status(404).json({ success: false, message: 'Servicio no encontrado' });

    const servicio = srvRes.rows[0];
    const insertRes = await pool.query(
      `INSERT INTO orden_servicios (orden_id, servicio_id, cantidad, precio_aplicado)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [id, servicio.id, qty, servicio.precio_base]
    );

    res.status(201).json({ success: true, data: insertRes.rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const removeServiceFromOrder = async (req, res) => {
  const { itemId } = req.params;
  try {
    await pool.query('DELETE FROM orden_servicios WHERE id = $1', [itemId]);
    res.json({ success: true, message: 'Servicio eliminado de la orden' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

const addPartToOrder = async (req, res) => {
  const { id } = req.params;
  const { repuesto_id, cantidad } = req.body;
  const qty = parseInt(cantidad, 10) || 1;

  if (qty <= 0) return res.status(400).json({ success: false, message: 'La cantidad debe ser mayor a cero' });

  let descuentoInventarioExitoso = false;
  let repuestoInfo = null;
  let numeroOrden = `OT-${id}`;

  try {
    const orderCheck = await pool.query('SELECT numero_orden, estado FROM ordenes_trabajo WHERE id = $1', [id]);
    if (orderCheck.rowCount === 0) return res.status(404).json({ success: false, message: 'Orden no encontrada' });
    if (['ENTREGADA', 'CANCELADA'].includes(orderCheck.rows[0].estado)) {
      return res.status(400).json({ success: false, message: 'No se pueden agregar repuestos a una orden entregada o cancelada' });
    }
    numeroOrden = orderCheck.rows[0].numero_orden;

    const invResponse = await fetch(`${MS_INVENTORY_URL}/movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repuesto_id: parseInt(repuesto_id, 10),
        tipo: 'SALIDA',
        cantidad: qty,
        referencia: `Consumo en ${numeroOrden}`
      })
    });

    const invData = await invResponse.json();
    if (!invResponse.ok || !invData.success) {
      return res.status(invResponse.status || 400).json({
        success: false,
        message: invData.message || 'Stock insuficiente en inventario'
      });
    }

    descuentoInventarioExitoso = true;
    repuestoInfo = invData.repuesto;

    const insertPartRes = await pool.query(
      `INSERT INTO orden_repuestos (orden_id, repuesto_id, codigo_repuesto, nombre_repuesto, cantidad, precio_aplicado)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [id, repuestoInfo.id, repuestoInfo.codigo, repuestoInfo.nombre, qty, repuestoInfo.precio_venta]
    );

    res.status(201).json({
      success: true,
      data: insertPartRes.rows[0],
      stock_restante: invData.stock_actual,
      alerta_stock_bajo: invData.alerta_stock_bajo
    });
  } catch (err) {
    if (descuentoInventarioExitoso) {
      try {
        await fetch(`${MS_INVENTORY_URL}/movements`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            repuesto_id: parseInt(repuesto_id, 10),
            tipo: 'ENTRADA',
            cantidad: qty,
            referencia: `COMPENSACIÓN fallo registro en ${numeroOrden}`
          })
        });
      } catch (compErr) {
        console.error('Error ejecutando compensación:', compErr);
      }
    }
    res.status(500).json({ success: false, error: 'Error registrando repuesto (compensado): ' + err.message });
  }
};

const removePartFromOrder = async (req, res) => {
  const { id, itemId } = req.params;
  try {
    const itemRes = await pool.query(
      `SELECT orp.*, o.numero_orden 
       FROM orden_repuestos orp 
       JOIN ordenes_trabajo o ON orp.orden_id = o.id 
       WHERE orp.id = $1 AND orp.orden_id = $2`,
      [itemId, id]
    );
    if (itemRes.rowCount === 0) return res.status(404).json({ success: false, message: 'Repuesto no encontrado en la orden' });

    const item = itemRes.rows[0];

    await fetch(`${MS_INVENTORY_URL}/movements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repuesto_id: item.repuesto_id,
        tipo: 'ENTRADA',
        cantidad: item.cantidad,
        referencia: `Devolución desde ${item.numero_orden}`
      })
    });

    await pool.query('DELETE FROM orden_repuestos WHERE id = $1', [itemId]);
    res.json({ success: true, message: 'Repuesto devuelto al inventario' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

// ==========================================
// 5. REPORTES DE ÓRDENES Y CITAS (SPRINT 8 - HU-23, HU-24)
// ==========================================
const getOperationsReport = async (req, res) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query;
    const params = [];
    let orderDateFilter = '';
    let apptDateFilter = '';

    if (fecha_inicio) {
      params.push(fecha_inicio);
      orderDateFilter += ` AND fecha_apertura::date >= $${params.length}::date`;
      apptDateFilter += ` AND fecha_hora::date >= $${params.length}::date`;
    }
    if (fecha_fin) {
      params.push(fecha_fin);
      orderDateFilter += ` AND fecha_apertura::date <= $${params.length}::date`;
      apptDateFilter += ` AND fecha_hora::date <= $${params.length}::date`;
    }

    const [ordersByStatusRes, ordersByMechRes, apptsByStatusRes] = await Promise.all([
      pool.query(`
        SELECT estado, COUNT(*) AS cantidad
        FROM ordenes_trabajo
        WHERE 1=1 ${orderDateFilter}
        GROUP BY estado
        ORDER BY cantidad DESC
      `, params),
      pool.query(`
        SELECT COALESCE(m.nombre, 'Sin Asignar') AS mecanico, COUNT(o.id) AS total_ordenes,
               COUNT(o.id) FILTER (WHERE o.estado IN ('TERMINADA', 'ENTREGADA')) AS completadas
        FROM ordenes_trabajo o
        LEFT JOIN mecanicos m ON o.mecanico_id = m.id
        WHERE 1=1 ${orderDateFilter.replace(/fecha_apertura/g, 'o.fecha_apertura')}
        GROUP BY m.nombre
        ORDER BY total_ordenes DESC
      `, params),
      pool.query(`
        SELECT estado, COUNT(*) AS cantidad
        FROM citas
        WHERE 1=1 ${apptDateFilter}
        GROUP BY estado
      `, params)
    ]);

    res.json({
      success: true,
      ordenes_por_estado: ordersByStatusRes.rows,
      ordenes_por_mecanico: ordersByMechRes.rows,
      citas_por_estado: apptsByStatusRes.rows
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};

app.get(['/orders', '/api/v1/operations/orders'], getOrders);
app.get(['/orders/:id', '/api/v1/operations/orders/:id'], getOrderById);
app.post(['/orders', '/api/v1/operations/orders'], createOrder);
app.put(['/orders/:id/mechanic', '/api/v1/operations/orders/:id/mechanic'], assignMechanic);
app.put(['/orders/:id/status', '/api/v1/operations/orders/:id/status'], changeOrderStatus);
app.put(['/orders/:id/diagnosis', '/api/v1/operations/orders/:id/diagnosis'], updateOrderDiagnosis);
app.post(['/orders/:id/services', '/api/v1/operations/orders/:id/services'], addServiceToOrder);
app.delete(['/orders/:id/services/:itemId', '/api/v1/operations/orders/:id/services/:itemId'], removeServiceFromOrder);
app.post(['/orders/:id/parts', '/api/v1/operations/orders/:id/parts'], addPartToOrder);
app.delete(['/orders/:id/parts/:itemId', '/api/v1/operations/orders/:id/parts/:itemId'], removePartFromOrder);
app.get(['/reports/operations', '/api/v1/operations/reports/operations'], getOperationsReport);

app.listen(PORT, () => {
  console.log(`Microservicio de Operaciones de Taller en puerto ${PORT}`);
});