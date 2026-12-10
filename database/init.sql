-- =====================================================
-- SERVICARPRO - DDL BASE DE DATOS COMPLETA (SPRINTS 1-8)
-- =====================================================

-- 1. TABLAS DE AUTENTICACIÓN Y USUARIOS
CREATE TABLE IF NOT EXISTS roles (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(50) UNIQUE NOT NULL,
    descripcion TEXT
);

CREATE TABLE IF NOT EXISTS usuarios (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    correo VARCHAR(100) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    nombre_completo VARCHAR(100) NOT NULL,
    rol_id INT REFERENCES roles(id),
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABLAS DE CLIENTES Y VEHÍCULOS
CREATE TABLE IF NOT EXISTS clientes (
    id SERIAL PRIMARY KEY,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    telefono VARCHAR(20),
    correo VARCHAR(100),
    direccion TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vehiculos (
    id SERIAL PRIMARY KEY,
    cliente_id INT REFERENCES clientes(id) ON DELETE CASCADE,
    placa VARCHAR(20) UNIQUE NOT NULL,
    marca VARCHAR(50) NOT NULL,
    modelo VARCHAR(50) NOT NULL,
    anio INT NOT NULL,
    color VARCHAR(30)
);

-- 3. TABLAS DE OPERACIONES DEL TALLER
CREATE TABLE IF NOT EXISTS mecanicos (
    id SERIAL PRIMARY KEY,
    usuario_id INT REFERENCES usuarios(id),
    nombre VARCHAR(100) NOT NULL,
    especialidad VARCHAR(100) NOT NULL,
    telefono VARCHAR(20),
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS citas (
    id SERIAL PRIMARY KEY,
    cliente_id INT REFERENCES clientes(id),
    vehiculo_id INT REFERENCES vehiculos(id),
    fecha_hora TIMESTAMP NOT NULL,
    motivo TEXT NOT NULL,
    estado VARCHAR(30) DEFAULT 'PROGRAMADA'
);

CREATE TABLE IF NOT EXISTS ordenes_trabajo (
    id SERIAL PRIMARY KEY,
    numero_orden VARCHAR(30) UNIQUE NOT NULL,
    vehiculo_id INT REFERENCES vehiculos(id),
    cita_id INT REFERENCES citas(id),
    mecanico_id INT REFERENCES mecanicos(id),
    fecha_apertura TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_cierre TIMESTAMP,
    descripcion_problema TEXT,
    diagnostico TEXT,
    estado VARCHAR(30) DEFAULT 'ABIERTA'
);

CREATE TABLE IF NOT EXISTS orden_historial_estados (
    id SERIAL PRIMARY KEY,
    orden_id INT REFERENCES ordenes_trabajo(id) ON DELETE CASCADE,
    estado_anterior VARCHAR(30),
    estado_nuevo VARCHAR(30) NOT NULL,
    observacion TEXT,
    usuario_responsable VARCHAR(100),
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS servicios (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT,
    precio_base NUMERIC(10,2) NOT NULL,
    activo BOOLEAN DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS orden_servicios (
    id SERIAL PRIMARY KEY,
    orden_id INT REFERENCES ordenes_trabajo(id) ON DELETE CASCADE,
    servicio_id INT REFERENCES servicios(id),
    cantidad INT DEFAULT 1,
    precio_aplicado NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. TABLAS DE INVENTARIO Y PROVEEDORES
CREATE TABLE IF NOT EXISTS proveedores (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL,
    telefono VARCHAR(20),
    correo VARCHAR(100),
    direccion TEXT,
    activo BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS repuestos (
    id SERIAL PRIMARY KEY,
    proveedor_id INT REFERENCES proveedores(id),
    codigo VARCHAR(50) UNIQUE NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    costo NUMERIC(10,2) NOT NULL,
    precio_venta NUMERIC(10,2) NOT NULL,
    stock_actual INT DEFAULT 0,
    stock_minimo INT DEFAULT 5,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS movimientos_inventario (
    id SERIAL PRIMARY KEY,
    repuesto_id INT REFERENCES repuestos(id),
    tipo VARCHAR(20) NOT NULL CHECK (tipo IN ('ENTRADA', 'SALIDA', 'AJUSTE')),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    referencia VARCHAR(100)
);

CREATE TABLE IF NOT EXISTS orden_repuestos (
    id SERIAL PRIMARY KEY,
    orden_id INT REFERENCES ordenes_trabajo(id) ON DELETE CASCADE,
    repuesto_id INT REFERENCES repuestos(id),
    codigo_repuesto VARCHAR(50),
    nombre_repuesto VARCHAR(100),
    cantidad INT NOT NULL CHECK (cantidad > 0),
    precio_aplicado NUMERIC(10,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. TABLAS Y VISTAS DE FACTURACIÓN Y PAGOS (SPRINT 7 Y 8)
CREATE TABLE IF NOT EXISTS facturas (
    id SERIAL PRIMARY KEY,
    numero_factura VARCHAR(30) UNIQUE NOT NULL,
    orden_id INT REFERENCES ordenes_trabajo(id),
    cliente_nombre VARCHAR(200),
    vehiculo_placa VARCHAR(30),
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    subtotal_servicios NUMERIC(10,2) DEFAULT 0,
    subtotal_repuestos NUMERIC(10,2) DEFAULT 0,
    subtotal NUMERIC(10,2) NOT NULL,
    impuesto NUMERIC(10,2) NOT NULL,
    total NUMERIC(10,2) NOT NULL,
    estado VARCHAR(30) DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'PARCIAL', 'PAGADA', 'ANULADA'))
);

CREATE TABLE IF NOT EXISTS factura_detalles (
    id SERIAL PRIMARY KEY,
    factura_id INT REFERENCES facturas(id) ON DELETE CASCADE,
    tipo_item VARCHAR(20) NOT NULL,
    descripcion VARCHAR(200) NOT NULL,
    cantidad INT NOT NULL,
    precio_unitario NUMERIC(10,2) NOT NULL,
    subtotal NUMERIC(10,2) NOT NULL
);

CREATE TABLE IF NOT EXISTS pagos (
    id SERIAL PRIMARY KEY,
    factura_id INT REFERENCES facturas(id) ON DELETE CASCADE,
    fecha TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    importe NUMERIC(10,2) NOT NULL CHECK (importe > 0),
    metodo VARCHAR(30) NOT NULL,
    referencia VARCHAR(100),
    cajero_responsable VARCHAR(100)
);

-- Vista de totales y saldos (Sprint 7)
CREATE OR REPLACE VIEW vw_facturas_saldos AS
SELECT 
    f.*,
    o.numero_orden,
    COALESCE(SUM(p.importe), 0)::NUMERIC(10,2) AS total_pagado,
    (f.total - COALESCE(SUM(p.importe), 0))::NUMERIC(10,2) AS saldo_pendiente
FROM facturas f
LEFT JOIN ordenes_trabajo o ON f.orden_id = o.id
LEFT JOIN pagos p ON f.id = p.factura_id
GROUP BY f.id, o.numero_orden;

-- Índices de rendimiento para reportes y consultas (Sprint 8)
CREATE INDEX IF NOT EXISTS idx_ordenes_estado ON ordenes_trabajo(estado);
CREATE INDEX IF NOT EXISTS idx_ordenes_fecha ON ordenes_trabajo(fecha_apertura);
CREATE INDEX IF NOT EXISTS idx_facturas_estado ON facturas(estado);
CREATE INDEX IF NOT EXISTS idx_facturas_fecha ON facturas(fecha);
CREATE INDEX IF NOT EXISTS idx_pagos_fecha ON pagos(fecha);
CREATE INDEX IF NOT EXISTS idx_movimientos_fecha ON movimientos_inventario(fecha);

-- =====================================================
-- REGISTROS DE PRUEBA (SEED DATA)
-- =====================================================

INSERT INTO roles (nombre, descripcion) VALUES 
('ADMIN', 'Acceso total al sistema'),
('RECEPCION', 'Atención a clientes, citas y apertura de órdenes'),
('MECANICO', 'Técnico encargado de diagnósticos y reparaciones'),
('INVENTARIO', 'Encargado de gestión de repuestos y proveedores'),
('CAJA', 'Gestión de facturas y cobros')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO usuarios (username, correo, password_hash, nombre_completo, rol_id) VALUES 
('admin', 'admin@servicarpro.hn', '$2b$10$EixZaYVK1fsbw1ZfbX3OXePaWxn96p36WQoeG6L6532292723792', 'Administrador General', 1),
('recepcion1', 'recepcion@servicarpro.hn', 'user123', 'Laura Recepción', 2),
('mecanico1', 'mecanico@servicarpro.hn', 'user123', 'Pedro Técnico', 3),
('inventario1', 'inventario@servicarpro.hn', 'user123', 'Mario Almacén', 4),
('cajero1', 'caja@servicarpro.hn', 'user123', 'Sofia Caja', 5)
ON CONFLICT (username) DO NOTHING;

INSERT INTO mecanicos (usuario_id, nombre, especialidad, telefono, activo) VALUES 
(3, 'Pedro Técnico', 'Mecánica General y Frenos', '9911-2233', TRUE),
(NULL, 'Roberto Mejía', 'Electrónica y Diagnóstico OBD-II', '8844-5566', TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO clientes (nombres, apellidos, telefono, correo, direccion) VALUES 
('Carlos', 'Pérez', '99887766', 'carlos@example.com', 'Col. Palmira, Tegucigalpa'),
('Maria', 'Rodríguez', '33221100', 'maria@example.com', 'Bo. La Hoya, Tegucigalpa'),
('José', 'Martínez', '98765432', 'jose.m@example.com', 'Res. El Trapiche, Tegucigalpa');

INSERT INTO vehiculos (cliente_id, placa, marca, modelo, anio, color) VALUES 
(1, 'HAB-1234', 'Toyota', 'Corolla', 2018, 'Gris'),
(2, 'PDE-5678', 'Honda', 'Civic', 2020, 'Negro'),
(3, 'HCN-9012', 'Ford', 'Ranger', 2019, 'Blanco');

INSERT INTO proveedores (nombre, telefono, correo, direccion) VALUES 
('Autopartes del Valle', '22345678', 'ventas@autovalle.hn', 'Tegucigalpa'),
('Importadora Repuestos HN', '25501122', 'contacto@imporhn.com', 'San Pedro Sula');

INSERT INTO repuestos (proveedor_id, codigo, nombre, costo, precio_venta, stock_actual, stock_minimo) VALUES 
(1, 'REP-088', 'Pastillas de Freno Bosch', 500.00, 850.00, 12, 5),
(2, 'REP-102', 'Aceite 10W-30 Sintético', 130.00, 220.00, 2, 10),
(1, 'REP-205', 'Filtro de Aceite Toyota Original', 180.00, 320.00, 18, 6);

INSERT INTO servicios (nombre, descripcion, precio_base, activo) VALUES 
('Cambio de Aceite y Filtro', 'Reemplazo de aceite sintético y filtro original', 850.00, TRUE),
('Alineación y Balanceo', 'Alineación computarizada 4 ruedas y balanceo', 650.00, TRUE),
('Diagnóstico por Escáner OBD-II', 'Lectura y borrado de códigos de falla electrónicos', 450.00, TRUE),
('Revisión General de Frenos', 'Inspección de pastillas, discos y líquido de frenos', 500.00, TRUE)
ON CONFLICT DO NOTHING;

INSERT INTO citas (cliente_id, vehiculo_id, fecha_hora, motivo, estado) VALUES 
(1, 1, '2026-11-20 09:00:00', 'Cambio de aceite y revisión general de 50,000 km', 'COMPLETADA'),
(2, 2, '2026-11-20 11:00:00', 'Ruido en frenos delanteros al frenar', 'PROGRAMADA'),
(3, 3, '2026-11-22 14:00:00', 'Alineación y balanceo preventivo', 'PROGRAMADA')
ON CONFLICT DO NOTHING;

-- Órdenes de demostración (una TERMINADA lista para facturar y otra EN_REPARACION)
INSERT INTO ordenes_trabajo (numero_orden, vehiculo_id, cita_id, mecanico_id, descripcion_problema, diagnostico, estado) VALUES 
('OT-2026-0001', 1, 1, 1, 'Mantenimiento preventivo 50,000 km y revisión de frenos', 'Pastillas delanteras reemplazadas y cambio de aceite realizado.', 'TERMINADA'),
('OT-2026-0002', 2, 2, 2, 'Chillido metálico en rueda delantera izquierda', 'Desgaste irregular en disco delantero izquierdo.', 'EN_REPARACION')
ON CONFLICT (numero_orden) DO NOTHING;

INSERT INTO orden_historial_estados (orden_id, estado_anterior, estado_nuevo, observacion, usuario_responsable) VALUES 
(1, NULL, 'ABIERTA', 'Apertura de orden desde recepción', 'Laura Recepción'),
(1, 'ABIERTA', 'EN_DIAGNOSTICO', 'Asignada a Pedro Técnico', 'Laura Recepción'),
(1, 'EN_DIAGNOSTICO', 'EN_REPARACION', 'Diagnóstico completado', 'Pedro Técnico'),
(1, 'EN_REPARACION', 'TERMINADA', 'Trabajo finalizado listo para facturación y entrega', 'Pedro Técnico'),
(2, NULL, 'ABIERTA', 'Apertura de orden de trabajo', 'Laura Recepción'),
(2, 'ABIERTA', 'EN_REPARACION', 'En proceso de revisión', 'Roberto Mejía')
ON CONFLICT DO NOTHING;

INSERT INTO orden_servicios (orden_id, servicio_id, cantidad, precio_aplicado) VALUES 
(1, 1, 1, 850.00),
(1, 4, 1, 500.00),
(2, 3, 1, 450.00)
ON CONFLICT DO NOTHING;

INSERT INTO orden_repuestos (orden_id, repuesto_id, codigo_repuesto, nombre_repuesto, cantidad, precio_aplicado) VALUES 
(1, 1, 'REP-088', 'Pastillas de Freno Bosch', 1, 850.00)
ON CONFLICT DO NOTHING;