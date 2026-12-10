const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const swaggerUi = require('swagger-ui-express');
const { createProxyMiddleware } = require('http-proxy-middleware');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT_GATEWAY || 8000;
const JWT_SECRET = process.env.JWT_SECRET || 'servicarpro_secret_key_2026';

const MS_CUSTOMERS_URL = process.env.MS_CUSTOMERS_URL || 'http://ms-customers:3001';
const MS_OPERATIONS_URL = process.env.MS_OPERATIONS_URL || 'http://ms-operations:3002';
const MS_INVENTORY_URL = process.env.MS_INVENTORY_URL || 'http://ms-inventory:3003';
const MS_BILLING_URL = process.env.MS_BILLING_URL || 'http://ms-billing:3004';

app.use(cors());

// ==============================================================================
// DOCUMENTACIÓN SWAGGER / OPENAPI 3.0 (ACCESIBLE EN /api-docs)
// ==============================================================================
const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'ServicarPro — API Gateway',
    version: '1.0.0',
    description: 'Documentación centralizada de APIs y Microservicios de ServicarPro (Grupo 6 - UJCV)'
  },
  servers: [
    {
      url: `http://localhost:${PORT}/api/v1`,
      description: 'API Gateway Local'
    }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    }
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/health': {
      get: {
        summary: 'Verificar estado del API Gateway',
        tags: ['Sistema'],
        security: [],
        responses: {
          200: { description: 'Gateway activo y respondiendo' }
        }
      }
    },
    '/auth/login': {
      post: {
        summary: 'Iniciar sesión y obtener token JWT',
        tags: ['Autenticación (MS-01)'],
        security: [],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['username', 'password'],
                properties: {
                  username: { type: 'string', example: 'admin' },
                  password: { type: 'string', example: 'admin123' }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Autenticación exitosa, devuelve token JWT y datos del usuario' },
          401: { description: 'Credenciales inválidas o cuenta inactiva' }
        }
      }
    },
    '/customers': {
      get: {
        summary: 'Listar clientes registrados',
        tags: ['Clientes (MS-02)'],
        responses: {
          200: { description: 'Lista de clientes' }
        }
      },
      post: {
        summary: 'Registrar un nuevo cliente',
        tags: ['Clientes (MS-02)'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nombres', 'apellidos', 'telefono'],
                properties: {
                  nombres: { type: 'string', example: 'Juan Carlos' },
                  apellidos: { type: 'string', example: 'Pérez López' },
                  telefono: { type: 'string', example: '9988-1122' },
                  correo: { type: 'string', example: 'juan@mail.com' },
                  direccion: { type: 'string', example: 'Col. Kennedy, Tegucigalpa' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Cliente creado exitosamente' }
        }
      }
    },
    '/vehicles': {
      get: {
        summary: 'Listar vehículos registrados',
        tags: ['Vehículos (MS-02)'],
        responses: {
          200: { description: 'Lista de vehículos' }
        }
      },
      post: {
        summary: 'Registrar un nuevo vehículo asociado a un cliente',
        tags: ['Vehículos (MS-02)'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['cliente_id', 'placa', 'marca', 'modelo', 'anio'],
                properties: {
                  cliente_id: { type: 'integer', example: 1 },
                  placa: { type: 'string', example: 'HAA-1234' },
                  marca: { type: 'string', example: 'Toyota' },
                  modelo: { type: 'string', example: 'Hilux' },
                  anio: { type: 'integer', example: 2020 },
                  color: { type: 'string', example: 'Blanco' }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Vehículo registrado' }
        }
      }
    },
    '/operations/appointments': {
      get: {
        summary: 'Consultar agenda de citas',
        tags: ['Operaciones (MS-03)'],
        responses: {
          200: { description: 'Listado de citas' }
        }
      }
    },
    '/operations/orders': {
      get: {
        summary: 'Listar órdenes de trabajo',
        tags: ['Operaciones (MS-03)'],
        responses: {
          200: { description: 'Listado de órdenes de trabajo' }
        }
      }
    },
    '/inventory/parts': {
      get: {
        summary: 'Consultar catálogo y existencias de repuestos',
        tags: ['Inventario (MS-04)'],
        responses: {
          200: { description: 'Listado de repuestos' }
        }
      }
    },
    '/billing/invoices': {
      get: {
        summary: 'Listar facturas emitidas',
        tags: ['Facturación y Pagos (MS-05)'],
        responses: {
          200: { description: 'Listado de facturas' }
        }
      }
    },
    '/reports/dashboard-summary': {
      get: {
        summary: 'Resumen consolidado del dashboard',
        tags: ['Reportes'],
        responses: {
          200: { description: 'Resumen de métricas del taller' }
        }
      }
    }
  }
};

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// ==============================================================================
// MIDDLEWARE DE AUTENTICACIÓN JWT
// ==============================================================================
const verifyJWT = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Token no proporcionado' });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Token inválido o expirado' });
    }
    req.user = decoded;
    next();
  });
};

// ==============================================================================
// PROXIES A MICROSERVICIOS (TODOS CON LA MISMA LÓGICA SIN pathRewrite)
// ==============================================================================

app.use('/api/v1/auth', createProxyMiddleware({
  target: MS_CUSTOMERS_URL,
  changeOrigin: true
}));

app.use('/api/v1/customers', createProxyMiddleware({
  target: MS_CUSTOMERS_URL,
  changeOrigin: true
}));

app.use('/api/v1/vehicles', createProxyMiddleware({
  target: MS_CUSTOMERS_URL,
  changeOrigin: true
}));

app.use('/api/v1/operations', createProxyMiddleware({
  target: MS_OPERATIONS_URL,
  changeOrigin: true
}));

app.use('/api/v1/inventory', createProxyMiddleware({
  target: MS_INVENTORY_URL,
  changeOrigin: true
}));

app.use('/api/v1/billing', createProxyMiddleware({
  target: MS_BILLING_URL,
  changeOrigin: true
}));

// ==============================================================================
// RUTAS PROPIAS Y AGREGACIÓN DE DASHBOARD / REPORTES
// ==============================================================================
app.use(express.json());

app.get('/api/v1/health', (req, res) => {
  res.json({ status: 'UP', service: 'API Gateway ServicarPro', timestamp: new Date() });
});

app.get('/api/v1/reports/dashboard-summary', async (req, res) => {
  try {
    const { fecha_inicio, fecha_fin } = req.query;
    const qs = new URLSearchParams();
    if (fecha_inicio) qs.append('fecha_inicio', fecha_inicio);
    if (fecha_fin) qs.append('fecha_fin', fecha_fin);
    const queryStr = qs.toString() ? `?${qs.toString()}` : '';

    const [opsRes, invRes, billRes] = await Promise.all([
      fetch(`${MS_OPERATIONS_URL}/reports/operations${queryStr}`).then(r => r.json()).catch(() => ({})),
      fetch(`${MS_INVENTORY_URL}/reports/inventory`).then(r => r.json()).catch(() => ({})),
      fetch(`${MS_BILLING_URL}/reports/financial${queryStr}`).then(r => r.json()).catch(() => ({}))
    ]);

    res.json({
      success: true,
      operaciones: opsRes,
      inventario: invRes,
      financiero: billRes
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`API Gateway ejecutándose en el puerto ${PORT}`);
});