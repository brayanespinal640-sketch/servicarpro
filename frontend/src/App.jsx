import { useState, useEffect, createContext, useContext } from 'react';
import axios from 'axios';
import { 
  Wrench, 
  Users, 
  Boxes, 
  Activity,
  CheckCircle2,
  XCircle,
  LogIn,
  LogOut,
  ShieldCheck,
  Truck,
  Trash2,
  Calendar,
  ClipboardList,
  ArrowLeftRight,
  Car,
  LayoutDashboard,
  FileText,
  AlertTriangle,
  UserCog,
  Eye,
  RotateCcw,
  Plus,
  Receipt,
  CreditCard,
  BarChart3,
  Ban
} from 'lucide-react';

const API_BASE = 'https://hip-ghosts-add.loca.lt/api/v1';
axios.defaults.headers.common['bypass-tunnel-reminder'] = 'true';

// Componente reutilizable de formato de moneda (Sprint 7)
function Currency({ amount }) {
  const num = Number(parseFloat(amount || 0));
  return (
    <span style={{ fontVariantNumeric: 'tabular-nums' }}>
      L. {num.toLocaleString('es-HN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
    </span>
  );
}

// Contexto de Autenticación
const AuthContext = createContext();

function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token') || null);

  useEffect(() => {
    const savedUser = localStorage.getItem('user');
    if (token && savedUser) {
      setUser(JSON.parse(savedUser));
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    }
  }, [token]);

  const login = async (username, password) => {
    try {
      const res = await axios.post(`${API_BASE}/auth/login`, { username, password });
      if (res.data.success) {
        const { token, user } = res.data;
        setToken(token);
        setUser(user);
        localStorage.setItem('token', token);
        localStorage.setItem('user', JSON.stringify(user));
        axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
        return { success: true };
      }
    } catch (err) {
      return { 
        success: false, 
        message: err.response?.data?.message || 'Error al iniciar sesión' 
      };
    }
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    delete axios.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// Pantalla P-01: Inicio de Sesión
function LoginView() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const { login } = useContext(AuthContext);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const result = await login(username, password);
    if (!result.success) {
      setError(result.message);
    }
  };

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', backgroundColor: '#121212', color: '#fff' }}>
      <div className="card" style={{ width: '380px', padding: '30px', textAlign: 'center', background: '#1e1e1e', borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.5)' }}>
        <Wrench size={40} style={{ color: 'var(--accent-yellow, #f59e0b)', marginBottom: '10px' }} />
        <h2 style={{ marginBottom: '5px' }}>ServicarPro</h2>
        <p style={{ color: '#aaa', marginBottom: '20px', fontSize: '14px' }}>Sistema de Gestión de Taller</p>

        {error && (
          <div style={{ color: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.1)', padding: '10px', borderRadius: '4px', marginBottom: '15px', fontSize: '14px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <input 
            type="text" 
            placeholder="Usuario" 
            value={username} 
            onChange={(e) => setUsername(e.target.value)} 
            required 
            style={{ padding: '10px', borderRadius: '4px', border: '1px solid #333', background: '#2a2a2a', color: '#fff' }}
          />
          <input 
            type="password" 
            placeholder="Contraseña" 
            value={password} 
            onChange={(e) => setPassword(e.target.value)} 
            required 
            style={{ padding: '10px', borderRadius: '4px', border: '1px solid #333', background: '#2a2a2a', color: '#fff' }}
          />
          <button type="submit" className="btn-refresh" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px', padding: '10px', background: 'var(--accent-yellow, #f59e0b)', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}>
            <LogIn size={18} /> Iniciar Sesión
          </button>
        </form>
      </div>
    </div>
  );
}

// Dashboard Principal
function Dashboard() {
  const { user, logout } = useContext(AuthContext);
  const [activeTab, setActiveTab] = useState('dashboard');

  // Estados Generales
  const [gatewayStatus, setGatewayStatus] = useState({ loading: true, online: false, data: null });
  const [customers, setCustomers] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [parts, setParts] = useState([]);
  const [lowStockAlerts, setLowStockAlerts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [mechanics, setMechanics] = useState([]);
  const [movements, setMovements] = useState([]);

  // Estados Órdenes (P-07 y P-08)
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailTab, setDetailTab] = useState('services');
  const [orderFilters, setOrderFilters] = useState({ estado: '', mecanico_id: '', search: '', soloMias: false });
  const [catalogSubTab, setCatalogSubTab] = useState('services');

  // Estados Sprint 7: Facturación y Pagos (P-12)
  const [invoices, setInvoices] = useState([]);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [selectedOrderForBilling, setSelectedOrderForBilling] = useState('');
  const [paymentForm, setPaymentForm] = useState({ importe: '', metodo: 'EFECTIVO', referencia: '' });

  // Estados Sprint 8: Reportes Consolidados (P-13)
  const [reportDates, setReportDates] = useState({ fecha_inicio: '', fecha_fin: '' });
  const [reportData, setReportData] = useState(null);

  // Formularios
  const [newCustomer, setNewCustomer] = useState({ nombres: '', apellidos: '', telefono: '', correo: '', direccion: '' });
  const [newVehicle, setNewVehicle] = useState({ cliente_id: '', placa: '', marca: '', modelo: '', anio: '', color: '' });
  const [newPart, setNewPart] = useState({ codigo: '', nombre: '', costo: '', precio_venta: '', stock_actual: '', stock_minimo: '5' });
  const [newSupplier, setNewSupplier] = useState({ nombre: '', telefono: '', correo: '', direccion: '' });
  const [newAppointment, setNewAppointment] = useState({ cliente_id: '', vehiculo_id: '', fecha_hora: '', motivo: '' });
  const [newService, setNewService] = useState({ nombre: '', descripcion: '', precio_base: '' });
  const [newMechanic, setNewMechanic] = useState({ nombre: '', especialidad: '', telefono: '' });
  const [newMovement, setNewMovement] = useState({ repuesto_id: '', tipo: 'ENTRADA', cantidad: '', referencia: '' });
  const [newOrder, setNewOrder] = useState({ cliente_id: '', vehiculo_id: '', cita_id: '', mecanico_id: '', descripcion_problema: '' });
  const [orderServiceForm, setOrderServiceForm] = useState({ servicio_id: '', cantidad: '1' });
  const [orderPartForm, setOrderPartForm] = useState({ repuesto_id: '', cantidad: '1' });
  const [diagnosisText, setDiagnosisText] = useState('');
  const [selectedMechanicId, setSelectedMechanicId] = useState('');

  // ==========================================
  // FUNCIONES DE CARGA
  // ==========================================
  const checkHealth = async () => {
    setGatewayStatus({ loading: true, online: false, data: null });
    try {
      const res = await axios.get(`${API_BASE}/health`);
      setGatewayStatus({ loading: false, online: true, data: res.data });
    } catch {
      setGatewayStatus({ loading: false, online: false, data: null });
    }
  };

  const fetchCustomers = async () => {
    try {
      const res = await axios.get(`${API_BASE}/customers`);
      if (res.data.success) setCustomers(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchVehicles = async () => {
    try {
      const res = await axios.get(`${API_BASE}/vehicles`);
      if (res.data.success) setVehicles(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchParts = async () => {
    try {
      const [partsRes, alertsRes] = await Promise.all([
        axios.get(`${API_BASE}/inventory/parts`),
        axios.get(`${API_BASE}/inventory/alerts/low-stock`)
      ]);
      if (partsRes.data.success) setParts(partsRes.data.data);
      if (alertsRes.data.success) setLowStockAlerts(alertsRes.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchSuppliers = async () => {
    try {
      const res = await axios.get(`${API_BASE}/inventory/suppliers`);
      if (res.data.success) setSuppliers(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchAppointments = async () => {
    try {
      const res = await axios.get(`${API_BASE}/operations/appointments`);
      if (res.data.success) setAppointments(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchServices = async () => {
    try {
      const res = await axios.get(`${API_BASE}/operations/services`);
      if (res.data.success) setServices(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchMechanics = async () => {
    try {
      const res = await axios.get(`${API_BASE}/operations/mechanics`);
      if (res.data.success) setMechanics(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchMovements = async () => {
    try {
      const res = await axios.get(`${API_BASE}/inventory/movements`);
      if (res.data.success) setMovements(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchOrders = async (customFilters = orderFilters) => {
    try {
      const params = new URLSearchParams();
      if (customFilters.estado) params.append('estado', customFilters.estado);
      if (customFilters.mecanico_id) params.append('mecanico_id', customFilters.mecanico_id);
      if (customFilters.search) params.append('search', customFilters.search);
      if (customFilters.soloMias && user?.id) params.append('usuario_id', user.id);

      const res = await axios.get(`${API_BASE}/operations/orders?${params.toString()}`);
      if (res.data.success) setOrders(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchOrderDetail = async (orderId) => {
    try {
      const res = await axios.get(`${API_BASE}/operations/orders/${orderId}`);
      if (res.data.success) {
        setSelectedOrder(res.data.data);
        setDiagnosisText(res.data.data.diagnostico || '');
        setSelectedMechanicId(res.data.data.mecanico_id || '');
      }
    } catch {
      alert('Error al cargar detalle de orden');
    }
  };

  const fetchInvoices = async () => {
    try {
      const res = await axios.get(`${API_BASE}/billing/invoices`);
      if (res.data.success) setInvoices(res.data.data);
    } catch (err) { console.error(err); }
  };

  const fetchInvoiceDetail = async (invoiceId) => {
    try {
      const res = await axios.get(`${API_BASE}/billing/invoices/${invoiceId}`);
      if (res.data.success) {
        setSelectedInvoice(res.data.data);
        setPaymentForm({ importe: res.data.data.saldo_pendiente, metodo: 'EFECTIVO', referencia: '' });
      }
    } catch {
      alert('Error al cargar detalle de factura');
    }
  };

  const fetchReports = async (dates = reportDates) => {
    try {
      const qs = new URLSearchParams();
      if (dates.fecha_inicio) qs.append('fecha_inicio', dates.fecha_inicio);
      if (dates.fecha_fin) qs.append('fecha_fin', dates.fecha_fin);
      const res = await axios.get(`${API_BASE}/reports/dashboard-summary?${qs.toString()}`);
      if (res.data.success) setReportData(res.data);
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    checkHealth();
    fetchCustomers();
    fetchVehicles();
    fetchParts();
    fetchSuppliers();
    fetchAppointments();
    fetchServices();
    fetchMechanics();
    fetchMovements();
    fetchInvoices();
    fetchReports();
  }, []);

  useEffect(() => {
    if (user) {
      const initialFilters = { ...orderFilters, soloMias: user.rol === 'MECANICO' };
      setOrderFilters(initialFilters);
      fetchOrders(initialFilters);
    }
  }, [user]);

  // ==========================================
  // HANDLERS GENERALES Y ÓRDENES
  // ==========================================
  const handleSaveCustomer = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/customers`, newCustomer);
      if (res.data.success || res.status === 201) {
        setNewCustomer({ nombres: '', apellidos: '', telefono: '', correo: '', direccion: '' });
        fetchCustomers();
      }
    } catch (err) { alert('Error al guardar cliente: ' + (err.response?.data?.error || err.message)); }
  };

  const handleSaveVehicle = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/vehicles`, newVehicle);
      if (res.data.success || res.status === 201) {
        setNewVehicle({ cliente_id: '', placa: '', marca: '', modelo: '', anio: '', color: '' });
        fetchVehicles();
      }
    } catch (err) { alert('Error al guardar vehículo: ' + (err.response?.data?.error || err.message)); }
  };

  const handleSavePart = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/inventory/parts`, {
        proveedor_id: 1,
        codigo: newPart.codigo,
        nombre: newPart.nombre,
        costo: parseFloat(newPart.costo) || 0,
        precio_venta: parseFloat(newPart.precio_venta) || 0,
        stock_actual: parseInt(newPart.stock_actual, 10) || 0,
        stock_minimo: parseInt(newPart.stock_minimo, 10) || 5
      });
      if (res.data.success || res.status === 201) {
        setNewPart({ codigo: '', nombre: '', costo: '', precio_venta: '', stock_actual: '', stock_minimo: '5' });
        fetchParts();
      }
    } catch (err) { alert('Error al guardar repuesto'); }
  };

  const handleSaveMovement = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/inventory/movements`, {
        repuesto_id: parseInt(newMovement.repuesto_id, 10),
        tipo: newMovement.tipo,
        cantidad: parseInt(newMovement.cantidad, 10),
        referencia: newMovement.referencia
      });
      if (res.data.success || res.status === 201) {
        setNewMovement({ repuesto_id: '', tipo: 'ENTRADA', cantidad: '', referencia: '' });
        fetchParts();
        fetchMovements();
      }
    } catch (err) { alert(err.response?.data?.message || 'Error al registrar movimiento'); }
  };

  const handleSaveSupplier = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/inventory/suppliers`, newSupplier);
      if (res.data.success || res.status === 201) {
        setNewSupplier({ nombre: '', telefono: '', correo: '', direccion: '' });
        fetchSuppliers();
      }
    } catch { alert('Error al guardar proveedor'); }
  };

  const handleDeleteSupplier = async (id) => {
    if (!confirm('¿Deseas deshabilitar este proveedor?')) return;
    try {
      await axios.delete(`${API_BASE}/inventory/suppliers/${id}`);
      fetchSuppliers();
    } catch { alert('Error al eliminar proveedor'); }
  };

  const handleSaveAppointment = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/operations/appointments`, {
        cliente_id: parseInt(newAppointment.cliente_id, 10),
        vehiculo_id: parseInt(newAppointment.vehiculo_id, 10),
        fecha_hora: newAppointment.fecha_hora,
        motivo: newAppointment.motivo
      });
      if (res.data.success || res.status === 201) {
        setNewAppointment({ cliente_id: '', vehiculo_id: '', fecha_hora: '', motivo: '' });
        fetchAppointments();
      }
    } catch (err) { alert(err.response?.data?.message || 'Error al agendar cita'); }
  };

  const handleCancelAppointment = async (id) => {
    if (!confirm('¿Deseas cancelar esta cita?')) return;
    try {
      await axios.put(`${API_BASE}/operations/appointments/${id}`, { estado: 'CANCELADA' });
      fetchAppointments();
    } catch { alert('Error al cancelar cita'); }
  };

  const handleRescheduleAppointment = async (id) => {
    const nuevaFecha = prompt('Ingresa la nueva fecha y hora (YYYY-MM-DD HH:MM):', '2026-11-25 10:00');
    if (!nuevaFecha) return;
    try {
      await axios.put(`${API_BASE}/operations/appointments/${id}`, { fecha_hora: nuevaFecha, estado: 'REPROGRAMADA' });
      fetchAppointments();
    } catch (err) { alert(err.response?.data?.message || 'Error al reprogramar cita'); }
  };

  const handleSaveService = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/operations/services`, {
        nombre: newService.nombre,
        descripcion: newService.descripcion,
        precio_base: parseFloat(newService.precio_base)
      });
      if (res.data.success || res.status === 201) {
        setNewService({ nombre: '', descripcion: '', precio_base: '' });
        fetchServices();
      }
    } catch { alert('Error al guardar servicio'); }
  };

  const handleDeleteService = async (id) => {
    if (!confirm('¿Desactivar este servicio del catálogo?')) return;
    try {
      await axios.delete(`${API_BASE}/operations/services/${id}`);
      fetchServices();
    } catch { alert('Error al desactivar servicio'); }
  };

  const handleSaveMechanic = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/operations/mechanics`, newMechanic);
      if (res.data.success || res.status === 201) {
        setNewMechanic({ nombre: '', especialidad: '', telefono: '' });
        fetchMechanics();
      }
    } catch { alert('Error al registrar mecánico'); }
  };

  const handleDeleteMechanic = async (id) => {
    if (!confirm('¿Desactivar este mecánico?')) return;
    try {
      await axios.delete(`${API_BASE}/operations/mechanics/${id}`);
      fetchMechanics();
    } catch { alert('Error al desactivar mecánico'); }
  };

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    try {
      const res = await axios.post(`${API_BASE}/operations/orders`, {
        vehiculo_id: parseInt(newOrder.vehiculo_id, 10),
        cita_id: newOrder.cita_id ? parseInt(newOrder.cita_id, 10) : null,
        mecanico_id: newOrder.mecanico_id ? parseInt(newOrder.mecanico_id, 10) : null,
        descripcion_problema: newOrder.descripcion_problema,
        usuario_responsable: user?.nombre
      });
      if (res.data.success || res.status === 201) {
        setNewOrder({ cliente_id: '', vehiculo_id: '', cita_id: '', mecanico_id: '', descripcion_problema: '' });
        fetchOrders();
        fetchAppointments();
        fetchOrderDetail(res.data.data.id);
      }
    } catch (err) { alert(err.response?.data?.message || 'Error al abrir orden'); }
  };

  const handleAssignMechanicToOrder = async (e) => {
    e.preventDefault();
    if (!selectedMechanicId || !selectedOrder) return;
    try {
      await axios.put(`${API_BASE}/operations/orders/${selectedOrder.id}/mechanic`, {
        mecanico_id: parseInt(selectedMechanicId, 10),
        usuario_responsable: user?.nombre
      });
      fetchOrderDetail(selectedOrder.id);
      fetchOrders();
    } catch (err) { alert(err.response?.data?.message || 'Error al asignar mecánico'); }
  };

  const handleChangeOrderStatus = async (nuevoEstado) => {
    if (!selectedOrder) return;
    const esReapertura = ['TERMINADA', 'ENTREGADA'].includes(selectedOrder.estado) && nuevoEstado === 'EN_REPARACION';
    const observacion = prompt(
      esReapertura
        ? 'REAPERTURA DE ORDEN: Ingrese el motivo obligatorio:'
        : `Observación opcional para pasar a ${nuevoEstado}:`,
      ''
    );
    if (observacion === null) return;

    try {
      await axios.put(`${API_BASE}/operations/orders/${selectedOrder.id}/status`, {
        nuevo_estado: nuevoEstado,
        observacion,
        usuario_responsable: user?.nombre
      });
      fetchOrderDetail(selectedOrder.id);
      fetchOrders();
    } catch (err) {
      alert(err.response?.data?.message || 'Transición de estado no permitida');
    }
  };

  const handleSaveDiagnosis = async (e) => {
    e.preventDefault();
    if (!selectedOrder) return;
    try {
      await axios.put(`${API_BASE}/operations/orders/${selectedOrder.id}/diagnosis`, {
        diagnostico: diagnosisText,
        usuario_responsable: user?.nombre
      });
      alert('Diagnóstico guardado correctamente');
      fetchOrderDetail(selectedOrder.id);
    } catch { alert('Error al guardar diagnóstico'); }
  };

  const handleAddServiceToOrder = async (e) => {
    e.preventDefault();
    if (!selectedOrder || !orderServiceForm.servicio_id) return;
    try {
      await axios.post(`${API_BASE}/operations/orders/${selectedOrder.id}/services`, {
        servicio_id: parseInt(orderServiceForm.servicio_id, 10),
        cantidad: parseInt(orderServiceForm.cantidad, 10) || 1
      });
      setOrderServiceForm({ servicio_id: '', cantidad: '1' });
      fetchOrderDetail(selectedOrder.id);
      fetchOrders();
    } catch { alert('Error al agregar servicio'); }
  };

  const handleRemoveServiceFromOrder = async (itemId) => {
    if (!selectedOrder) return;
    try {
      await axios.delete(`${API_BASE}/operations/orders/${selectedOrder.id}/services/${itemId}`);
      fetchOrderDetail(selectedOrder.id);
      fetchOrders();
    } catch { alert('Error al quitar servicio'); }
  };

  const handleAddPartToOrder = async (e) => {
    e.preventDefault();
    if (!selectedOrder || !orderPartForm.repuesto_id) return;
    try {
      const res = await axios.post(`${API_BASE}/operations/orders/${selectedOrder.id}/parts`, {
        repuesto_id: parseInt(orderPartForm.repuesto_id, 10),
        cantidad: parseInt(orderPartForm.cantidad, 10) || 1
      });
      if (res.data.alerta_stock_bajo) {
        alert('Repuesto agregado. ALERTA: El stock quedó por debajo del mínimo.');
      }
      setOrderPartForm({ repuesto_id: '', cantidad: '1' });
      fetchOrderDetail(selectedOrder.id);
      fetchOrders();
      fetchParts();
      fetchMovements();
    } catch (err) { alert(err.response?.data?.message || 'Stock insuficiente'); }
  };

  const handleRemovePartFromOrder = async (itemId) => {
    if (!selectedOrder || !confirm('¿Devolver este repuesto al inventario?')) return;
    try {
      await axios.delete(`${API_BASE}/operations/orders/${selectedOrder.id}/parts/${itemId}`);
      fetchOrderDetail(selectedOrder.id);
      fetchOrders();
      fetchParts();
      fetchMovements();
    } catch { alert('Error al devolver repuesto'); }
  };

  // ==========================================
  // HANDLERS DE FACTURACIÓN Y PAGOS (SPRINT 7)
  // ==========================================
  const handleGenerateInvoice = async (e) => {
    e.preventDefault();
    if (!selectedOrderForBilling) return;
    try {
      const res = await axios.post(`${API_BASE}/billing/invoices`, {
        orden_id: parseInt(selectedOrderForBilling, 10)
      });
      if (res.data.success || res.status === 201) {
        setSelectedOrderForBilling('');
        fetchInvoices();
        fetchInvoiceDetail(res.data.data.id);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error al emitir factura');
    }
  };

  const handleRegisterPayment = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    try {
      const res = await axios.post(`${API_BASE}/billing/invoices/${selectedInvoice.id}/payments`, {
        importe: parseFloat(paymentForm.importe),
        metodo: paymentForm.metodo,
        referencia: paymentForm.referencia,
        cajero_responsable: user?.nombre
      });
      if (res.data.success || res.status === 201) {
        fetchInvoices();
        fetchInvoiceDetail(selectedInvoice.id);
      }
    } catch (err) {
      alert(err.response?.data?.message || 'Error al registrar el pago');
    }
  };

  const handleCancelInvoice = async (invoiceId) => {
    if (!confirm('¿Deseas anular esta factura?')) return;
    try {
      await axios.put(`${API_BASE}/billing/invoices/${invoiceId}/cancel`);
      fetchInvoices();
      if (selectedInvoice?.id === invoiceId) setSelectedInvoice(null);
    } catch (err) {
      alert(err.response?.data?.message || 'No se puede anular la factura');
    }
  };

  const customerVehicles = vehicles.filter(v => Number(v.cliente_id) === Number(newAppointment.cliente_id));
  const orderCustomerVehicles = vehicles.filter(v => Number(v.cliente_id) === Number(newOrder.cliente_id));
  const isRole = (...roles) => roles.includes(user?.rol);

  const getStatusBadgeStyle = (estado) => {
    const map = {
      ABIERTA: { bg: 'rgba(59,130,246,0.2)', color: '#60a5fa' },
      EN_DIAGNOSTICO: { bg: 'rgba(245,158,11,0.2)', color: '#fbbf24' },
      EN_REPARACION: { bg: 'rgba(168,85,247,0.2)', color: '#c084fc' },
      TERMINADA: { bg: 'rgba(34,197,94,0.2)', color: '#4ade80' },
      ENTREGADA: { bg: 'rgba(156,163,175,0.2)', color: '#9ca3af' },
      CANCELADA: { bg: 'rgba(239,68,68,0.2)', color: '#f87171' },
      PENDIENTE: { bg: 'rgba(245,158,11,0.2)', color: '#fbbf24' },
      PARCIAL: { bg: 'rgba(59,130,246,0.2)', color: '#60a5fa' },
      PAGADA: { bg: 'rgba(34,197,94,0.2)', color: '#4ade80' },
      ANULADA: { bg: 'rgba(239,68,68,0.2)', color: '#f87171' }
    };
    return map[estado] || { bg: '#333', color: '#fff' };
  };

  // Totales rápidos para tarjetas de Cajero (Sprint 7)
  const totalFacturado = invoices.filter(i => i.estado !== 'ANULADA').reduce((acc, i) => acc + parseFloat(i.total || 0), 0);
  const totalRecaudado = invoices.filter(i => i.estado !== 'ANULADA').reduce((acc, i) => acc + parseFloat(i.total_pagado || 0), 0);
  const totalPorCobrar = invoices.filter(i => ['PENDIENTE', 'PARCIAL'].includes(i.estado)).reduce((acc, i) => acc + parseFloat(i.saldo_pendiente || 0), 0);

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <div className="sidebar">
        <div className="brand">
          <Wrench className="brand-icon" size={24} />
          ServicarPro
        </div>

        <div style={{ padding: '12px 15px', margin: '0 10px 15px', background: '#252525', borderRadius: '6px', fontSize: '13px' }}>
          <div style={{ fontWeight: 'bold', color: '#fff' }}>{user?.nombre}</div>
          <div style={{ color: 'var(--accent-yellow, #f59e0b)', fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
            <ShieldCheck size={12} /> Rol: {user?.rol}
          </div>
        </div>

        <ul className="nav-list">
          <li className={`nav-item ${activeTab === 'dashboard' ? 'active' : ''}`} onClick={() => { setActiveTab('dashboard'); setSelectedOrder(null); setSelectedInvoice(null); }}>
            <LayoutDashboard size={18} />
            Dashboard (KPIs)
          </li>

          {isRole('ADMIN', 'RECEPCION', 'MECANICO') && (
            <li className={`nav-item ${activeTab === 'orders' ? 'active' : ''}`} onClick={() => { setActiveTab('orders'); setSelectedOrder(null); fetchOrders(); }}>
              <FileText size={18} />
              Órdenes de Trabajo
            </li>
          )}

          {isRole('ADMIN', 'CAJA', 'RECEPCION') && (
            <li className={`nav-item ${activeTab === 'billing' ? 'active' : ''}`} onClick={() => { setActiveTab('billing'); setSelectedInvoice(null); fetchInvoices(); fetchOrders(); }}>
              <Receipt size={18} />
              Facturación y Pagos
            </li>
          )}

          {isRole('ADMIN', 'RECEPCION') && (
            <>
              <li className={`nav-item ${activeTab === 'customers' ? 'active' : ''}`} onClick={() => setActiveTab('customers')}>
                <Users size={18} />
                Clientes y Vehículos
              </li>
              <li className={`nav-item ${activeTab === 'appointments' ? 'active' : ''}`} onClick={() => setActiveTab('appointments')}>
                <Calendar size={18} />
                Agenda de Citas
              </li>
            </>
          )}

          {isRole('ADMIN', 'RECEPCION', 'MECANICO') && (
            <li className={`nav-item ${activeTab === 'services' ? 'active' : ''}`} onClick={() => setActiveTab('services')}>
              <ClipboardList size={18} />
              Servicios y Mecánicos
            </li>
          )}

          {isRole('ADMIN', 'INVENTARIO', 'MECANICO') && (
            <li className={`nav-item ${activeTab === 'inventory' ? 'active' : ''}`} onClick={() => setActiveTab('inventory')}>
              <Boxes size={18} />
              Inventario y Kardex
              {lowStockAlerts.length > 0 && (
                <span style={{ marginLeft: 'auto', background: '#ef4444', color: '#fff', borderRadius: '10px', padding: '1px 6px', fontSize: '11px' }}>
                  {lowStockAlerts.length}
                </span>
              )}
            </li>
          )}

          {isRole('ADMIN', 'INVENTARIO') && (
            <li className={`nav-item ${activeTab === 'suppliers' ? 'active' : ''}`} onClick={() => setActiveTab('suppliers')}>
              <Truck size={18} />
              Proveedores
            </li>
          )}

          {isRole('ADMIN', 'CAJA', 'RECEPCION') && (
            <li className={`nav-item ${activeTab === 'reports' ? 'active' : ''}`} onClick={() => { setActiveTab('reports'); fetchReports(); }}>
              <BarChart3 size={18} />
              Reportes Gerenciales
            </li>
          )}

          <li className={`nav-item ${activeTab === 'status' ? 'active' : ''}`} onClick={() => setActiveTab('status')}>
            <Activity size={18} />
            Estado del Sistema
          </li>
        </ul>

        <button 
          onClick={logout} 
          style={{ margin: 'auto 15px 20px', background: 'transparent', border: '1px solid #ef4444', color: '#ef4444', padding: '8px 12px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}>
          <LogOut size={16} /> Cerrar Sesión
        </button>
      </div>

      {/* Main Content */}
      <div className="main-content">
        <div className="header">
          <h1>ServicarPro - Sistema de Gestión de Taller</h1>
          <span style={{ color: 'var(--text-muted)' }}>Versión Final | 13 Pantallas y 5 Microservicios</span>
        </div>

        {/* ======================================================= */}
        {/* P-02: DASHBOARD FINAL POR ROL (INCLUYE CAJERO)          */}
        {/* ======================================================= */}
        {activeTab === 'dashboard' && (
          <div>
            <h2 style={{ marginBottom: '15px', color: 'var(--accent-yellow)' }}>
              Panel de Control — Rol {user?.rol}
            </h2>

            {/* Tarjetas específicas de Caja / Admin (Sprint 7) */}
            {isRole('ADMIN', 'CAJA') && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                <div className="card" style={{ borderLeft: '4px solid #22c55e' }}>
                  <div style={{ color: '#aaa', fontSize: '13px' }}>Ingresos Recaudados en Caja</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '5px', color: '#4ade80' }}>
                    <Currency amount={totalRecaudado} />
                  </div>
                </div>
                <div className="card" style={{ borderLeft: '4px solid #f59e0b' }}>
                  <div style={{ color: '#aaa', fontSize: '13px' }}>Cuentas por Cobrar (Saldo)</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '5px', color: '#fbbf24' }}>
                    <Currency amount={totalPorCobrar} />
                  </div>
                </div>
                <div className="card" style={{ borderLeft: '4px solid #3b82f6' }}>
                  <div style={{ color: '#aaa', fontSize: '13px' }}>Órdenes Listas para Facturar</div>
                  <div style={{ fontSize: '24px', fontWeight: 'bold', marginTop: '5px', color: '#60a5fa' }}>
                    {orders.filter(o => o.estado === 'TERMINADA').length}
                  </div>
                </div>
              </div>
            )}

            {/* Tarjetas operativas generales */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '15px', marginBottom: '20px' }}>
              <div className="card" style={{ borderLeft: '4px solid #3b82f6' }}>
                <div style={{ color: '#aaa', fontSize: '13px' }}>Órdenes Activas en Taller</div>
                <div style={{ fontSize: '26px', fontWeight: 'bold', marginTop: '5px' }}>
                  {orders.filter(o => ['ABIERTA', 'EN_DIAGNOSTICO', 'EN_REPARACION'].includes(o.estado)).length}
                </div>
              </div>

              <div className="card" style={{ borderLeft: '4px solid #22c55e' }}>
                <div style={{ color: '#aaa', fontSize: '13px' }}>Órdenes Terminadas</div>
                <div style={{ fontSize: '26px', fontWeight: 'bold', marginTop: '5px', color: '#4ade80' }}>
                  {orders.filter(o => o.estado === 'TERMINADA').length}
                </div>
              </div>

              <div className="card" style={{ borderLeft: '4px solid #a855f7' }}>
                <div style={{ color: '#aaa', fontSize: '13px' }}>Citas Programadas</div>
                <div style={{ fontSize: '26px', fontWeight: 'bold', marginTop: '5px', color: '#c084fc' }}>
                  {appointments.filter(a => a.estado === 'PROGRAMADA').length}
                </div>
              </div>

              <div className="card" style={{ borderLeft: '4px solid #ef4444' }}>
                <div style={{ color: '#aaa', fontSize: '13px' }}>Alertas Stock Bajo</div>
                <div style={{ fontSize: '26px', fontWeight: 'bold', marginTop: '5px', color: '#f87171' }}>
                  {lowStockAlerts.length}
                </div>
              </div>
            </div>

            {lowStockAlerts.length > 0 && isRole('ADMIN', 'INVENTARIO') && (
              <div className="card" style={{ border: '1px solid #ef4444' }}>
                <h3 style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={18} /> Repuestos Críticos Bajo el Mínimo
                </h3>
                <table style={{ width: '100%', marginTop: '10px', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                      <th>Código</th><th>Repuesto</th><th>Stock Actual</th><th>Mínimo</th><th>Proveedor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lowStockAlerts.map(item => (
                      <tr key={item.id} style={{ borderBottom: '1px solid #222' }}>
                        <td>{item.codigo}</td>
                        <td>{item.nombre}</td>
                        <td style={{ color: '#ef4444', fontWeight: 'bold' }}>{item.stock_actual}</td>
                        <td>{item.stock_minimo}</td>
                        <td>{item.proveedor_nombre || 'N/A'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {isRole('ADMIN', 'RECEPCION', 'MECANICO') && (
              <div className="card">
                <h3>Órdenes Recientes</h3>
                <table style={{ width: '100%', marginTop: '10px', borderCollapse: 'collapse', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                      <th>N° Orden</th><th>Vehículo</th><th>Cliente</th><th>Mecánico</th><th>Estado</th><th>Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.slice(0, 5).map(o => {
                      const st = getStatusBadgeStyle(o.estado);
                      return (
                        <tr key={o.id} style={{ borderBottom: '1px solid #222' }}>
                          <td style={{ fontWeight: 'bold' }}>{o.numero_orden}</td>
                          <td>{o.placa} ({o.marca} {o.modelo})</td>
                          <td>{o.cliente_nombre}</td>
                          <td>{o.mecanico_nombre || 'Sin asignar'}</td>
                          <td><span style={{ background: st.bg, color: st.color, padding: '2px 8px', borderRadius: '4px', fontSize: '12px' }}>{o.estado}</span></td>
                          <td>
                            <button 
                              onClick={() => { setActiveTab('orders'); fetchOrderDetail(o.id); }}
                              style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                              Ver Orden
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* P-12: FACTURACIÓN Y REGISTRO DE PAGOS (SPRINT 7)        */}
        {/* ======================================================= */}
        {activeTab === 'billing' && isRole('ADMIN', 'CAJA', 'RECEPCION') && (
          <div>
            {!selectedInvoice ? (
              <>
                <div className="card">
                  <h3>Emitir Factura desde Orden Terminada (P-12)</h3>
                  <form onSubmit={handleGenerateInvoice} style={{ display: 'flex', gap: '10px', marginTop: '15px', flexWrap: 'wrap' }}>
                    <select 
                      value={selectedOrderForBilling} 
                      onChange={e => setSelectedOrderForBilling(e.target.value)} 
                      required 
                      style={{ flex: 1, minWidth: '280px' }}
                    >
                      <option value="">-- Seleccione una Orden Terminada --</option>
                      {orders.filter(o => o.estado === 'TERMINADA').map(o => {
                        const est = parseFloat(o.total_servicios || 0) + parseFloat(o.total_repuestos || 0);
                        return (
                          <option key={o.id} value={o.id}>
                            {o.numero_orden} — {o.cliente_nombre} ({o.placa}) | Subtotal: L. {est.toFixed(2)}
                          </option>
                        );
                      })}
                    </select>
                    <button type="submit" className="btn-refresh">
                      <Receipt size={16} style={{ display: 'inline', marginRight: '6px' }} />
                      Generar Factura (ISV 15%)
                    </button>
                  </form>
                </div>

                <div className="card">
                  <h3>Historial de Facturas Emitidas ({invoices.length})</h3>
                  <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>N° Factura</th><th>Orden</th><th>Cliente / Placa</th><th>Total</th><th>Pagado</th><th>Saldo</th><th>Estado</th><th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoices.map(inv => {
                        const st = getStatusBadgeStyle(inv.estado);
                        return (
                          <tr key={inv.id} style={{ borderBottom: '1px solid #222' }}>
                            <td style={{ fontWeight: 'bold', color: 'var(--accent-yellow)' }}>{inv.numero_factura}</td>
                            <td>{inv.numero_orden}</td>
                            <td>{inv.cliente_nombre} ({inv.vehiculo_placa})</td>
                            <td><Currency amount={inv.total} /></td>
                            <td style={{ color: '#4ade80' }}><Currency amount={inv.total_pagado} /></td>
                            <td style={{ color: parseFloat(inv.saldo_pendiente) > 0 ? '#fbbf24' : '#aaa', fontWeight: 'bold' }}>
                              <Currency amount={inv.saldo_pendiente} />
                            </td>
                            <td>
                              <span style={{ background: st.bg, color: st.color, padding: '3px 8px', borderRadius: '4px', fontSize: '12px' }}>
                                {inv.estado}
                              </span>
                            </td>
                            <td style={{ display: 'flex', gap: '6px' }}>
                              <button 
                                onClick={() => fetchInvoiceDetail(inv.id)}
                                style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                                Cobrar / Ver
                              </button>
                              {inv.estado === 'PENDIENTE' && parseFloat(inv.total_pagado) === 0 && (
                                <button 
                                  onClick={() => handleCancelInvoice(inv.id)}
                                  style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                                  Anular
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              /* Detalle de Factura y Registro de Pagos */
              <div>
                <button 
                  onClick={() => setSelectedInvoice(null)}
                  style={{ marginBottom: '15px', background: '#333', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '4px', cursor: 'pointer' }}>
                  ← Volver a Facturación
                </button>

                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px' }}>
                    <div>
                      <h2 style={{ color: 'var(--accent-yellow)' }}>{selectedInvoice.numero_factura}</h2>
                      <p style={{ color: '#ccc', marginTop: '4px' }}>
                        <strong>Orden:</strong> {selectedInvoice.numero_orden} | <strong>Cliente:</strong> {selectedInvoice.cliente_nombre} | <strong>Placa:</strong> {selectedInvoice.vehiculo_placa}
                      </p>
                      <p style={{ color: '#aaa', fontSize: '13px', marginTop: '2px' }}>
                        Fecha de emisión: {new Date(selectedInvoice.fecha).toLocaleString()}
                      </p>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ ...getStatusBadgeStyle(selectedInvoice.estado), padding: '5px 12px', borderRadius: '4px', fontWeight: 'bold' }}>
                        {selectedInvoice.estado}
                      </span>
                      <div style={{ marginTop: '10px', fontSize: '14px' }}>
                        <div>Subtotal: <Currency amount={selectedInvoice.subtotal} /></div>
                        <div>ISV (15%): <Currency amount={selectedInvoice.impuesto} /></div>
                        <div style={{ fontSize: '18px', fontWeight: 'bold', color: 'var(--accent-yellow)' }}>
                          Total: <Currency amount={selectedInvoice.total} />
                        </div>
                        <div style={{ color: '#f87171', fontWeight: 'bold', marginTop: '4px' }}>
                          Saldo Pendiente: <Currency amount={selectedInvoice.saldo_pendiente} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Desglose de Ítems Facturados */}
                <div className="card">
                  <h3>Detalle de Conceptos Facturados (Precios Históricos)</h3>
                  <table style={{ width: '100%', marginTop: '10px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>Tipo</th><th>Descripción</th><th>Cant.</th><th>Precio Unit.</th><th>Subtotal</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedInvoice.detalles?.map(d => (
                        <tr key={d.id} style={{ borderBottom: '1px solid #222' }}>
                          <td>{d.tipo_item}</td>
                          <td>{d.descripcion}</td>
                          <td>{d.cantidad}</td>
                          <td><Currency amount={d.precio_unitario} /></td>
                          <td><Currency amount={d.subtotal} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Formulario de Registro de Pago (Validado sin exceder saldo) */}
                {['PENDIENTE', 'PARCIAL'].includes(selectedInvoice.estado) && isRole('ADMIN', 'CAJA') && (
                  <div className="card" style={{ border: '1px solid #22c55e' }}>
                    <h3><CreditCard size={18} style={{ display: 'inline', marginRight: '6px' }} />Registrar Pago / Abono</h3>
                    <form onSubmit={handleRegisterPayment} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: '10px', marginTop: '15px' }}>
                      <input 
                        type="number" 
                        step="0.01" 
                        min="0.01"
                        placeholder="Importe (L.)" 
                        value={paymentForm.importe} 
                        onChange={e => setPaymentForm({ ...paymentForm, importe: e.target.value })} 
                        required 
                      />
                      <select value={paymentForm.metodo} onChange={e => setPaymentForm({ ...paymentForm, metodo: e.target.value })}>
                        <option value="EFECTIVO">EFECTIVO</option>
                        <option value="TARJETA">TARJETA POS</option>
                        <option value="TRANSFERENCIA">TRANSFERENCIA BANCARIA</option>
                      </select>
                      <input 
                        placeholder="Referencia / Comprobante" 
                        value={paymentForm.referencia} 
                        onChange={e => setPaymentForm({ ...paymentForm, referencia: e.target.value })} 
                      />
                      <button type="submit" className="btn-refresh">Aplicar Pago</button>
                    </form>
                  </div>
                )}

                {/* Historial de Pagos Aplicados */}
                <div className="card">
                  <h3>Pagos Registrados ({selectedInvoice.pagos?.length || 0})</h3>
                  <table style={{ width: '100%', marginTop: '10px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>Fecha</th><th>Método</th><th>Referencia</th><th>Cajero</th><th>Importe</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedInvoice.pagos?.map(p => (
                        <tr key={p.id} style={{ borderBottom: '1px solid #222' }}>
                          <td>{new Date(p.fecha).toLocaleString()}</td>
                          <td>{p.metodo}</td>
                          <td>{p.referencia || 'N/A'}</td>
                          <td>{p.cajero_responsable}</td>
                          <td style={{ color: '#4ade80', fontWeight: 'bold' }}><Currency amount={p.importe} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* P-07 Y P-08: ÓRDENES DE TRABAJO (VERSIÓN FINAL)         */}
        {/* ======================================================= */}
        {activeTab === 'orders' && isRole('ADMIN', 'RECEPCION', 'MECANICO') && (
          <div>
            {!selectedOrder ? (
              <>
                {isRole('ADMIN', 'RECEPCION') && (
                  <div className="card">
                    <h3>Abrir Nueva Orden de Trabajo (P-07)</h3>
                    <form onSubmit={handleCreateOrder} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginTop: '15px' }}>
                      <select value={newOrder.cliente_id} onChange={e => setNewOrder({ ...newOrder, cliente_id: e.target.value, vehiculo_id: '' })} required>
                        <option value="">1. Cliente</option>
                        {customers.map(c => <option key={c.id} value={c.id}>{c.nombres} {c.apellidos}</option>)}
                      </select>

                      <select value={newOrder.vehiculo_id} onChange={e => setNewOrder({ ...newOrder, vehiculo_id: e.target.value })} disabled={!newOrder.cliente_id} required>
                        <option value="">2. Vehículo</option>
                        {orderCustomerVehicles.map(v => <option key={v.id} value={v.id}>{v.placa} - {v.marca} {v.modelo}</option>)}
                      </select>

                      <select value={newOrder.mecanico_id} onChange={e => setNewOrder({ ...newOrder, mecanico_id: e.target.value })}>
                        <option value="">3. Asignar Mecánico (Opcional)</option>
                        {mechanics.map(m => <option key={m.id} value={m.id}>{m.nombre} ({m.especialidad})</option>)}
                      </select>

                      <select value={newOrder.cita_id} onChange={e => setNewOrder({ ...newOrder, cita_id: e.target.value })}>
                        <option value="">Vincular Cita Previa (Opcional)</option>
                        {appointments.filter(a => a.estado === 'PROGRAMADA').map(a => (
                          <option key={a.id} value={a.id}>Cita #{a.id} - {a.placa} ({a.motivo})</option>
                        ))}
                      </select>

                      <input placeholder="Descripción inicial / Falla reportada" value={newOrder.descripcion_problema} onChange={e => setNewOrder({ ...newOrder, descripcion_problema: e.target.value })} required style={{ gridColumn: 'span 2' }} />

                      <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 3' }}>
                        <Plus size={16} style={{ display: 'inline', marginRight: '5px' }} /> Abrir Orden de Trabajo
                      </button>
                    </form>
                  </div>
                )}

                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <h3>Listado de Órdenes de Trabajo ({orders.length})</h3>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                      <input 
                        placeholder="Buscar N° Orden, Placa o Cliente..." 
                        value={orderFilters.search}
                        onChange={e => { const u = { ...orderFilters, search: e.target.value }; setOrderFilters(u); fetchOrders(u); }}
                      />
                      <select 
                        value={orderFilters.estado}
                        onChange={e => { const u = { ...orderFilters, estado: e.target.value }; setOrderFilters(u); fetchOrders(u); }}
                      >
                        <option value="">Todos los Estados</option>
                        <option value="ABIERTA">ABIERTA</option>
                        <option value="EN_DIAGNOSTICO">EN_DIAGNOSTICO</option>
                        <option value="EN_REPARACION">EN_REPARACION</option>
                        <option value="TERMINADA">TERMINADA</option>
                        <option value="ENTREGADA">ENTREGADA</option>
                        <option value="CANCELADA">CANCELADA</option>
                      </select>
                      <select 
                        value={orderFilters.mecanico_id}
                        onChange={e => { const u = { ...orderFilters, mecanico_id: e.target.value }; setOrderFilters(u); fetchOrders(u); }}
                      >
                        <option value="">Todos los Mecánicos</option>
                        {mechanics.map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
                      </select>
                      {user?.rol === 'MECANICO' && (
                        <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px', cursor: 'pointer' }}>
                          <input 
                            type="checkbox" 
                            checked={orderFilters.soloMias}
                            onChange={e => { const u = { ...orderFilters, soloMias: e.target.checked }; setOrderFilters(u); fetchOrders(u); }}
                          />
                          Mis Órdenes
                        </label>
                      )}
                    </div>
                  </div>

                  <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>N° Orden</th><th>Fecha</th><th>Cliente / Vehículo</th><th>Mecánico</th><th>Total Estimado</th><th>Estado</th><th>Detalle</th>
                      </tr>
                    </thead>
                    <tbody>
                      {orders.map(o => {
                        const st = getStatusBadgeStyle(o.estado);
                        const totalOrden = parseFloat(o.total_servicios || 0) + parseFloat(o.total_repuestos || 0);
                        return (
                          <tr key={o.id} style={{ borderBottom: '1px solid #222' }}>
                            <td style={{ fontWeight: 'bold', color: 'var(--accent-yellow)' }}>{o.numero_orden}</td>
                            <td>{new Date(o.fecha_apertura).toLocaleDateString()}</td>
                            <td>{o.cliente_nombre} — <strong>{o.placa}</strong> ({o.marca})</td>
                            <td>{o.mecanico_nombre || <span style={{ color: '#888' }}>Sin asignar</span>}</td>
                            <td><Currency amount={totalOrden} /></td>
                            <td>
                              <span style={{ background: st.bg, color: st.color, padding: '3px 8px', borderRadius: '4px', fontSize: '12px' }}>
                                {o.estado}
                              </span>
                            </td>
                            <td>
                              <button 
                                onClick={() => { setDetailTab('services'); fetchOrderDetail(o.id); }}
                                style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '5px 10px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px' }}>
                                <Eye size={14} /> Gestionar
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              /* P-08: DETALLE INTEGRAL DE ORDEN (VERSIÓN FINAL CON ESTADO DE FACTURA) */
              <div>
                <button 
                  onClick={() => setSelectedOrder(null)}
                  style={{ marginBottom: '15px', background: '#333', color: '#fff', border: 'none', padding: '8px 14px', borderRadius: '4px', cursor: 'pointer' }}>
                  ← Volver al Listado de Órdenes
                </button>

                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '15px' }}>
                    <div>
                      <h2 style={{ color: 'var(--accent-yellow)', marginBottom: '5px' }}>
                        Orden {selectedOrder.numero_orden} — {selectedOrder.placa} ({selectedOrder.marca} {selectedOrder.modelo} {selectedOrder.anio})
                      </h2>
                      <p style={{ color: '#ccc', fontSize: '14px' }}>
                        <strong>Cliente:</strong> {selectedOrder.cliente_nombre} | <strong>Mecánico:</strong> {selectedOrder.mecanico_nombre || 'Sin asignar'}
                      </p>
                      <p style={{ color: '#aaa', fontSize: '13px', marginTop: '4px' }}>
                        <strong>Falla reportada:</strong> {selectedOrder.descripcion_problema}
                      </p>

                      {/* Indicador de Factura Vinculada en MS-05 (Sprint 7 & 8) */}
                      <div style={{ marginTop: '10px' }}>
                        {selectedOrder.factura ? (
                          <span style={{ background: 'rgba(34,197,94,0.15)', color: '#4ade80', padding: '4px 10px', borderRadius: '4px', fontSize: '12px' }}>
                            Factura Vigente: <strong>{selectedOrder.factura.numero_factura}</strong> ({selectedOrder.factura.estado} — Total: L. {parseFloat(selectedOrder.factura.total).toFixed(2)})
                          </span>
                        ) : (
                          <span style={{ background: 'rgba(245,158,11,0.15)', color: '#fbbf24', padding: '4px 10px', borderRadius: '4px', fontSize: '12px' }}>
                            Sin factura emitida (Requerida para entregar/cerrar la orden)
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ marginBottom: '10px' }}>
                        <span style={{ ...getStatusBadgeStyle(selectedOrder.estado), padding: '5px 12px', borderRadius: '4px', fontWeight: 'bold' }}>
                          Estado: {selectedOrder.estado}
                        </span>
                      </div>

                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {selectedOrder.estado === 'ABIERTA' && (
                          <button onClick={() => handleChangeOrderStatus('EN_DIAGNOSTICO')} className="btn-refresh" style={{ fontSize: '12px', padding: '6px 10px' }}>
                            Pasar a Diagnóstico
                          </button>
                        )}
                        {selectedOrder.estado === 'EN_DIAGNOSTICO' && (
                          <button onClick={() => handleChangeOrderStatus('EN_REPARACION')} className="btn-refresh" style={{ fontSize: '12px', padding: '6px 10px' }}>
                            Iniciar Reparación
                          </button>
                        )}
                        {selectedOrder.estado === 'EN_REPARACION' && (
                          <button onClick={() => handleChangeOrderStatus('TERMINADA')} style={{ background: '#22c55e', color: '#000', border: 'none', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold', fontSize: '12px' }}>
                            Marcar Terminada
                          </button>
                        )}
                        {selectedOrder.estado === 'TERMINADA' && (
                          <>
                            <button onClick={() => handleChangeOrderStatus('ENTREGADA')} style={{ background: '#3b82f6', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                              Entregar y Cerrar Orden
                            </button>
                            <button onClick={() => handleChangeOrderStatus('EN_REPARACION')} style={{ background: '#f59e0b', color: '#000', border: 'none', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                              <RotateCcw size={12} style={{ display: 'inline' }} /> Reabrir Orden
                            </button>
                          </>
                        )}
                        {selectedOrder.estado === 'ENTREGADA' && (
                          <button onClick={() => handleChangeOrderStatus('EN_REPARACION')} style={{ background: '#f59e0b', color: '#000', border: 'none', padding: '6px 10px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>
                            <RotateCcw size={12} style={{ display: 'inline' }} /> Reabrir por Garantía
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '10px', marginBottom: '15px', flexWrap: 'wrap' }}>
                  <button onClick={() => setDetailTab('services')} className="btn-refresh" style={{ opacity: detailTab === 'services' ? 1 : 0.6 }}>
                    1. Servicios ({selectedOrder.servicios?.length || 0})
                  </button>
                  <button onClick={() => setDetailTab('parts')} className="btn-refresh" style={{ opacity: detailTab === 'parts' ? 1 : 0.6 }}>
                    2. Repuestos ({selectedOrder.repuestos?.length || 0})
                  </button>
                  <button onClick={() => setDetailTab('diagnosis')} className="btn-refresh" style={{ opacity: detailTab === 'diagnosis' ? 1 : 0.6 }}>
                    3. Diagnóstico Técnico
                  </button>
                  <button onClick={() => setDetailTab('mechanics_history')} className="btn-refresh" style={{ opacity: detailTab === 'mechanics_history' ? 1 : 0.6 }}>
                    4. Mecánico e Historial ({selectedOrder.historial?.length || 0})
                  </button>
                </div>

                {detailTab === 'services' && (
                  <div className="card">
                    <h3>Servicios Aplicados a la Orden</h3>
                    <form onSubmit={handleAddServiceToOrder} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px', marginTop: '15px' }}>
                      <select value={orderServiceForm.servicio_id} onChange={e => setOrderServiceForm({ ...orderServiceForm, servicio_id: e.target.value })} required>
                        <option value="">-- Seleccione Servicio --</option>
                        {services.map(s => <option key={s.id} value={s.id}>{s.nombre} — L. {parseFloat(s.precio_base).toFixed(2)}</option>)}
                      </select>
                      <input type="number" min="1" placeholder="Cantidad" value={orderServiceForm.cantidad} onChange={e => setOrderServiceForm({ ...orderServiceForm, cantidad: e.target.value })} required />
                      <button type="submit" className="btn-refresh">Agregar Servicio</button>
                    </form>

                    <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                          <th>Servicio</th><th>Cantidad</th><th>Precio Histórico</th><th>Subtotal</th><th>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedOrder.servicios?.map(s => (
                          <tr key={s.id} style={{ borderBottom: '1px solid #222' }}>
                            <td>{s.servicio_nombre}</td>
                            <td>{s.cantidad}</td>
                            <td><Currency amount={s.precio_aplicado} /></td>
                            <td><Currency amount={s.cantidad * parseFloat(s.precio_aplicado)} /></td>
                            <td>
                              <button onClick={() => handleRemoveServiceFromOrder(s.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                                Quitar
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailTab === 'parts' && (
                  <div className="card">
                    <h3>Repuestos Consumidos</h3>
                    <form onSubmit={handleAddPartToOrder} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: '10px', marginTop: '15px' }}>
                      <select value={orderPartForm.repuesto_id} onChange={e => setOrderPartForm({ ...orderPartForm, repuesto_id: e.target.value })} required>
                        <option value="">-- Seleccione Repuesto --</option>
                        {parts.map(p => (
                          <option key={p.id} value={p.id}>
                            {p.codigo} - {p.nombre} | Stock: {p.stock_actual} | L. {parseFloat(p.precio_venta).toFixed(2)}
                          </option>
                        ))}
                      </select>
                      <input type="number" min="1" placeholder="Cantidad" value={orderPartForm.cantidad} onChange={e => setOrderPartForm({ ...orderPartForm, cantidad: e.target.value })} required />
                      <button type="submit" className="btn-refresh">Consumir Repuesto</button>
                    </form>

                    <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                          <th>Código</th><th>Repuesto</th><th>Cantidad</th><th>Precio Unitario</th><th>Subtotal</th><th>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedOrder.repuestos?.map(r => (
                          <tr key={r.id} style={{ borderBottom: '1px solid #222' }}>
                            <td>{r.codigo_repuesto}</td>
                            <td>{r.nombre_repuesto}</td>
                            <td>{r.cantidad}</td>
                            <td><Currency amount={r.precio_aplicado} /></td>
                            <td><Currency amount={r.cantidad * parseFloat(r.precio_aplicado)} /></td>
                            <td>
                              <button onClick={() => handleRemovePartFromOrder(r.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                                Devolver a Stock
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailTab === 'diagnosis' && (
                  <div className="card">
                    <h3>Diagnóstico Técnico del Vehículo</h3>
                    <form onSubmit={handleSaveDiagnosis} style={{ marginTop: '15px' }}>
                      <textarea 
                        rows="5" 
                        placeholder="Escriba los hallazgos técnicos..."
                        value={diagnosisText}
                        onChange={e => setDiagnosisText(e.target.value)}
                        style={{ width: '100%', padding: '10px', borderRadius: '4px', background: '#2a2a2a', color: '#fff', border: '1px solid #444', marginBottom: '10px' }}
                      />
                      <button type="submit" className="btn-refresh">Guardar Diagnóstico</button>
                    </form>
                  </div>
                )}

                {detailTab === 'mechanics_history' && (
                  <div>
                    <div className="card">
                      <h3>Asignación de Mecánico Responsable</h3>
                      <form onSubmit={handleAssignMechanicToOrder} style={{ display: 'flex', gap: '10px', marginTop: '15px' }}>
                        <select value={selectedMechanicId} onChange={e => setSelectedMechanicId(e.target.value)} required style={{ flex: 1 }}>
                          <option value="">-- Seleccione Mecánico --</option>
                          {mechanics.map(m => <option key={m.id} value={m.id}>{m.nombre} — {m.especialidad}</option>)}
                        </select>
                        <button type="submit" className="btn-refresh">Asignar Mecánico</button>
                      </form>
                    </div>

                    <div className="card">
                      <h3>Historial de Estados y Auditoría</h3>
                      <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                            <th>Fecha y Hora</th><th>Estado Anterior</th><th>Nuevo Estado</th><th>Observación</th><th>Responsable</th>
                          </tr>
                        </thead>
                        <tbody>
                          {selectedOrder.historial?.map(h => (
                            <tr key={h.id} style={{ borderBottom: '1px solid #222' }}>
                              <td>{new Date(h.fecha).toLocaleString()}</td>
                              <td>{h.estado_anterior || '—'}</td>
                              <td style={{ fontWeight: 'bold', color: 'var(--accent-yellow)' }}>{h.estado_nuevo}</td>
                              <td>{h.observacion}</td>
                              <td>{h.usuario_responsable}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* P-13: REPORTES CON FILTROS Y GRÁFICOS (SPRINT 8)        */}
        {/* ======================================================= */}
        {activeTab === 'reports' && isRole('ADMIN', 'CAJA', 'RECEPCION') && (
          <div>
            <div className="card">
              <h3>Filtros de Reportes Consolidados (P-13)</h3>
              <div style={{ display: 'flex', gap: '10px', marginTop: '12px', flexWrap: 'wrap', alignItems: 'center' }}>
                <label style={{ fontSize: '13px' }}>
                  Desde:{' '}
                  <input type="date" value={reportDates.fecha_inicio} onChange={e => setReportDates({ ...reportDates, fecha_inicio: e.target.value })} />
                </label>
                <label style={{ fontSize: '13px' }}>
                  Hasta:{' '}
                  <input type="date" value={reportDates.fecha_fin} onChange={e => setReportDates({ ...reportDates, fecha_fin: e.target.value })} />
                </label>
                <button onClick={() => fetchReports(reportDates)} className="btn-refresh">Aplicar Filtro</button>
                <button 
                  onClick={() => { const empty = { fecha_inicio: '', fecha_fin: '' }; setReportDates(empty); fetchReports(empty); }}
                  style={{ background: '#333', color: '#fff', border: 'none', padding: '8px 12px', borderRadius: '4px', cursor: 'pointer' }}>
                  Limpiar
                </button>
              </div>
            </div>

            {reportData && (
              <>
                {/* Indicadores Financieros y de Almacén */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '15px', marginBottom: '20px' }}>
                  <div className="card" style={{ borderLeft: '4px solid #22c55e' }}>
                    <div style={{ color: '#aaa', fontSize: '12px' }}>Total Facturado</div>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', marginTop: '5px' }}>
                      <Currency amount={reportData.financiero?.resumen?.total_facturado} />
                    </div>
                  </div>
                  <div className="card" style={{ borderLeft: '4px solid #3b82f6' }}>
                    <div style={{ color: '#aaa', fontSize: '12px' }}>Total Recaudado</div>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', marginTop: '5px', color: '#60a5fa' }}>
                      <Currency amount={reportData.financiero?.resumen?.total_recaudado} />
                    </div>
                  </div>
                  <div className="card" style={{ borderLeft: '4px solid #f59e0b' }}>
                    <div style={{ color: '#aaa', fontSize: '12px' }}>Valor Venta Inventario</div>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', marginTop: '5px', color: '#fbbf24' }}>
                      <Currency amount={reportData.inventario?.resumen?.valor_venta_total} />
                    </div>
                  </div>
                  <div className="card" style={{ borderLeft: '4px solid #a855f7' }}>
                    <div style={{ color: '#aaa', fontSize: '12px' }}>Unidades en Almacén</div>
                    <div style={{ fontSize: '22px', fontWeight: 'bold', marginTop: '5px', color: '#c084fc' }}>
                      {reportData.inventario?.resumen?.total_unidades || 0} uds.
                    </div>
                  </div>
                </div>

                {/* Gráficos de Barras Visuales */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginBottom: '20px' }}>
                  <div className="card">
                    <h3>Distribución de Órdenes por Estado</h3>
                    <div style={{ marginTop: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {reportData.operaciones?.ordenes_por_estado?.map(item => {
                        const maxVal = Math.max(...reportData.operaciones.ordenes_por_estado.map(x => Number(x.cantidad)), 1);
                        const pct = Math.round((Number(item.cantidad) / maxVal) * 100);
                        return (
                          <div key={item.estado}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                              <span>{item.estado}</span>
                              <strong>{item.cantidad}</strong>
                            </div>
                            <div style={{ width: '100%', background: '#2a2a2a', borderRadius: '4px', height: '10px' }}>
                              <div style={{ width: `${pct}%`, background: 'var(--accent-yellow, #f59e0b)', height: '10px', borderRadius: '4px' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="card">
                    <h3>Ingresos por Método de Pago</h3>
                    <div style={{ marginTop: '15px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      {reportData.financiero?.por_metodo?.length > 0 ? reportData.financiero.por_metodo.map(m => {
                        const maxVal = Math.max(...reportData.financiero.por_metodo.map(x => parseFloat(x.total)), 1);
                        const pct = Math.round((parseFloat(m.total) / maxVal) * 100);
                        return (
                          <div key={m.metodo}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', marginBottom: '4px' }}>
                              <span>{m.metodo} ({m.cantidad_pagos} pagos)</span>
                              <strong><Currency amount={m.total} /></strong>
                            </div>
                            <div style={{ width: '100%', background: '#2a2a2a', borderRadius: '4px', height: '10px' }}>
                              <div style={{ width: `${pct}%`, background: '#22c55e', height: '10px', borderRadius: '4px' }} />
                            </div>
                          </div>
                        );
                      }) : <p style={{ color: '#888', fontSize: '13px' }}>Aún no hay pagos registrados en este rango.</p>}
                    </div>
                  </div>
                </div>

                {/* Tabla de Reporte de Existencias (MS-04) */}
                <div className="card">
                  <h3>Reporte de Valorización de Existencias (MS-04)</h3>
                  <table style={{ width: '100%', marginTop: '10px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>Código</th><th>Repuesto</th><th>Stock</th><th>Mínimo</th><th>Costo Unit.</th><th>Valor Total Costo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reportData.inventario?.existencias?.map(r => (
                        <tr key={r.id} style={{ borderBottom: '1px solid #222' }}>
                          <td>{r.codigo}</td>
                          <td>{r.nombre}</td>
                          <td style={{ color: r.stock_actual <= r.stock_minimo ? '#ef4444' : '#4ade80', fontWeight: 'bold' }}>{r.stock_actual}</td>
                          <td>{r.stock_minimo}</td>
                          <td><Currency amount={r.costo} /></td>
                          <td><Currency amount={r.valor_inventario} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* P-09: CATÁLOGO DE SERVICIOS Y MECÁNICOS                 */}
        {/* ======================================================= */}
        {activeTab === 'services' && isRole('ADMIN', 'RECEPCION', 'MECANICO') && (
          <div>
            <div style={{ display: 'flex', gap: '10px', marginBottom: '15px' }}>
              <button onClick={() => setCatalogSubTab('services')} className="btn-refresh" style={{ opacity: catalogSubTab === 'services' ? 1 : 0.6 }}>
                Catálogo de Servicios ({services.length})
              </button>
              <button onClick={() => setCatalogSubTab('mechanics')} className="btn-refresh" style={{ opacity: catalogSubTab === 'mechanics' ? 1 : 0.6 }}>
                <UserCog size={16} style={{ display: 'inline', marginRight: '5px' }} />
                Mecánicos del Taller ({mechanics.length})
              </button>
            </div>

            {catalogSubTab === 'services' ? (
              <>
                {isRole('ADMIN') && (
                  <div className="card">
                    <h3>Agregar Servicio al Catálogo</h3>
                    <form onSubmit={handleSaveService} style={{ display: 'grid', gridTemplateColumns: '1fr 2fr 1fr', gap: '10px', marginTop: '15px' }}>
                      <input placeholder="Nombre del Servicio" value={newService.nombre} onChange={e => setNewService({...newService, nombre: e.target.value})} required />
                      <input placeholder="Descripción" value={newService.descripcion} onChange={e => setNewService({...newService, descripcion: e.target.value})} />
                      <input placeholder="Precio Base (L.)" type="number" step="0.01" value={newService.precio_base} onChange={e => setNewService({...newService, precio_base: e.target.value})} required />
                      <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 3' }}>Guardar Servicio</button>
                    </form>
                  </div>
                )}
                <div className="card">
                  <h3>Servicios Activos</h3>
                  <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>ID</th><th>Servicio</th><th>Descripción</th><th>Precio Base</th>{isRole('ADMIN') && <th>Acciones</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {services.map(s => (
                        <tr key={s.id} style={{ borderBottom: '1px solid #222' }}>
                          <td>{s.id}</td>
                          <td>{s.nombre}</td>
                          <td>{s.descripcion || 'N/A'}</td>
                          <td><Currency amount={s.precio_base} /></td>
                          {isRole('ADMIN') && (
                            <td>
                              <button onClick={() => handleDeleteService(s.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                                Desactivar
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <>
                {isRole('ADMIN') && (
                  <div className="card">
                    <h3>Registrar Nuevo Mecánico</h3>
                    <form onSubmit={handleSaveMechanic} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px', marginTop: '15px' }}>
                      <input placeholder="Nombre Completo" value={newMechanic.nombre} onChange={e => setNewMechanic({...newMechanic, nombre: e.target.value})} required />
                      <input placeholder="Especialidad" value={newMechanic.especialidad} onChange={e => setNewMechanic({...newMechanic, especialidad: e.target.value})} required />
                      <input placeholder="Teléfono" value={newMechanic.telefono} onChange={e => setNewMechanic({...newMechanic, telefono: e.target.value})} />
                      <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 3' }}>Guardar Mecánico</button>
                    </form>
                  </div>
                )}
                <div className="card">
                  <h3>Equipo de Mecánicos ({mechanics.length})</h3>
                  <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                        <th>ID</th><th>Nombre</th><th>Especialidad</th><th>Teléfono</th>{isRole('ADMIN') && <th>Acciones</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {mechanics.map(m => (
                        <tr key={m.id} style={{ borderBottom: '1px solid #222' }}>
                          <td>{m.id}</td>
                          <td>{m.nombre}</td>
                          <td>{m.especialidad}</td>
                          <td>{m.telefono || 'N/A'}</td>
                          {isRole('ADMIN') && (
                            <td>
                              <button onClick={() => handleDeleteMechanic(m.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer' }}>
                                Desactivar
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}

        {/* ======================================================= */}
        {/* P-04 Y P-05: CLIENTES Y VEHÍCULOS                       */}
        {/* ======================================================= */}
        {activeTab === 'customers' && isRole('ADMIN', 'RECEPCION') && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
              <div className="card">
                <h3>Registrar Nuevo Cliente</h3>
                <form onSubmit={handleSaveCustomer} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '15px' }}>
                  <input placeholder="Nombres" value={newCustomer.nombres} onChange={e => setNewCustomer({...newCustomer, nombres: e.target.value})} required />
                  <input placeholder="Apellidos" value={newCustomer.apellidos} onChange={e => setNewCustomer({...newCustomer, apellidos: e.target.value})} required />
                  <input placeholder="Teléfono" value={newCustomer.telefono} onChange={e => setNewCustomer({...newCustomer, telefono: e.target.value})} />
                  <input placeholder="Correo" value={newCustomer.correo} onChange={e => setNewCustomer({...newCustomer, correo: e.target.value})} />
                  <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 2' }}>Guardar Cliente</button>
                </form>
              </div>
              <div className="card">
                <h3><Car size={18} style={{ display: 'inline', marginRight: '6px' }} />Registrar Vehículo</h3>
                <form onSubmit={handleSaveVehicle} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '15px' }}>
                  <select value={newVehicle.cliente_id} onChange={e => setNewVehicle({...newVehicle, cliente_id: e.target.value})} required>
                    <option value="">-- Seleccione Cliente --</option>
                    {customers.map(c => <option key={c.id} value={c.id}>{c.nombres} {c.apellidos}</option>)}
                  </select>
                  <input placeholder="Placa" value={newVehicle.placa} onChange={e => setNewVehicle({...newVehicle, placa: e.target.value})} required />
                  <input placeholder="Marca" value={newVehicle.marca} onChange={e => setNewVehicle({...newVehicle, marca: e.target.value})} required />
                  <input placeholder="Modelo" value={newVehicle.modelo} onChange={e => setNewVehicle({...newVehicle, modelo: e.target.value})} required />
                  <input placeholder="Año" type="number" value={newVehicle.anio} onChange={e => setNewVehicle({...newVehicle, anio: e.target.value})} required />
                  <input placeholder="Color" value={newVehicle.color} onChange={e => setNewVehicle({...newVehicle, color: e.target.value})} />
                  <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 2' }}>Guardar Vehículo</button>
                </form>
              </div>
            </div>
            <div className="card">
              <h3>Listado de Clientes ({customers.length}) y Vehículos ({vehicles.length})</h3>
              <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                    <th>ID</th><th>Cliente</th><th>Teléfono</th><th>Vehículos Registrados</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map(c => {
                    const cVehs = vehicles.filter(v => Number(v.cliente_id) === Number(c.id));
                    return (
                      <tr key={c.id} style={{ borderBottom: '1px solid #222' }}>
                        <td>{c.id}</td>
                        <td>{c.nombres} {c.apellidos}</td>
                        <td>{c.telefono}</td>
                        <td>{cVehs.length > 0 ? cVehs.map(v => `${v.placa} (${v.marca} ${v.modelo})`).join(', ') : 'Sin vehículos'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* P-06: AGENDA DE CITAS                                   */}
        {/* ======================================================= */}
        {activeTab === 'appointments' && isRole('ADMIN', 'RECEPCION') && (
          <div>
            <div className="card">
              <h3>Agendar Nueva Cita</h3>
              <form onSubmit={handleSaveAppointment} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '15px' }}>
                <select value={newAppointment.cliente_id} onChange={e => setNewAppointment({...newAppointment, cliente_id: e.target.value, vehiculo_id: ''})} required>
                  <option value="">1. Seleccione el Cliente</option>
                  {customers.map(c => <option key={c.id} value={c.id}>{c.nombres} {c.apellidos}</option>)}
                </select>
                <select value={newAppointment.vehiculo_id} onChange={e => setNewAppointment({...newAppointment, vehiculo_id: e.target.value})} disabled={!newAppointment.cliente_id} required>
                  <option value="">2. Seleccione el Vehículo</option>
                  {customerVehicles.map(v => <option key={v.id} value={v.id}>{v.placa} - {v.marca} {v.modelo}</option>)}
                </select>
                <input type="datetime-local" value={newAppointment.fecha_hora} onChange={e => setNewAppointment({...newAppointment, fecha_hora: e.target.value})} required />
                <input placeholder="Motivo de la cita" value={newAppointment.motivo} onChange={e => setNewAppointment({...newAppointment, motivo: e.target.value})} required />
                <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 2' }}>Agendar Cita</button>
              </form>
            </div>
            <div className="card">
              <h3>Citas Programadas ({appointments.length})</h3>
              <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                    <th>Fecha y Hora</th><th>Cliente</th><th>Vehículo</th><th>Motivo</th><th>Estado</th><th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map(a => (
                    <tr key={a.id} style={{ borderBottom: '1px solid #222' }}>
                      <td>{new Date(a.fecha_hora).toLocaleString()}</td>
                      <td>{a.cliente_nombre}</td>
                      <td>{a.placa} ({a.marca} {a.modelo})</td>
                      <td>{a.motivo}</td>
                      <td>
                        <span style={{ padding: '3px 8px', borderRadius: '4px', fontSize: '12px', background: a.estado === 'CANCELADA' ? 'rgba(239,68,68,0.2)' : 'rgba(34,197,94,0.2)', color: a.estado === 'CANCELADA' ? '#ef4444' : '#22c55e' }}>
                          {a.estado}
                        </span>
                      </td>
                      <td style={{ display: 'flex', gap: '6px' }}>
                        {a.estado !== 'CANCELADA' && a.estado !== 'COMPLETADA' && (
                          <>
                            <button onClick={() => handleRescheduleAppointment(a.id)} style={{ background: '#f59e0b', color: '#000', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>Reprogramar</button>
                            <button onClick={() => handleCancelAppointment(a.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', fontSize: '12px' }}>Cancelar</button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* P-10: INVENTARIO Y MOVIMIENTOS                          */}
        {/* ======================================================= */}
        {activeTab === 'inventory' && isRole('ADMIN', 'INVENTARIO', 'MECANICO') && (
          <div>
            {lowStockAlerts.length > 0 && (
              <div className="card" style={{ border: '1px solid #ef4444', backgroundColor: 'rgba(239, 68, 68, 0.08)' }}>
                <h3 style={{ color: '#f87171', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <AlertTriangle size={18} /> Alerta de Inventario: {lowStockAlerts.length} repuesto(s) en o bajo el mínimo
                </h3>
                <div style={{ marginTop: '8px', fontSize: '13px', color: '#fca5a5' }}>
                  {lowStockAlerts.map(a => `${a.codigo} (${a.nombre}: ${a.stock_actual}/${a.stock_minimo})`).join('  •  ')}
                </div>
              </div>
            )}

            {isRole('ADMIN', 'INVENTARIO') && (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px' }}>
                <div className="card">
                  <h3>Registrar Nuevo Repuesto</h3>
                  <form onSubmit={handleSavePart} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '15px' }}>
                    <input placeholder="Código" value={newPart.codigo} onChange={e => setNewPart({...newPart, codigo: e.target.value})} required />
                    <input placeholder="Nombre" value={newPart.nombre} onChange={e => setNewPart({...newPart, nombre: e.target.value})} required />
                    <input placeholder="Costo" type="number" step="0.01" value={newPart.costo} onChange={e => setNewPart({...newPart, costo: e.target.value})} required />
                    <input placeholder="Precio Venta" type="number" step="0.01" value={newPart.precio_venta} onChange={e => setNewPart({...newPart, precio_venta: e.target.value})} required />
                    <input placeholder="Stock Inicial" type="number" value={newPart.stock_actual} onChange={e => setNewPart({...newPart, stock_actual: e.target.value})} required />
                    <input placeholder="Stock Mínimo" type="number" value={newPart.stock_minimo} onChange={e => setNewPart({...newPart, stock_minimo: e.target.value})} required />
                    <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 2' }}>Guardar Repuesto</button>
                  </form>
                </div>

                <div className="card">
                  <h3><ArrowLeftRight size={18} style={{ display: 'inline', marginRight: '6px' }} />Movimiento de Existencias</h3>
                  <form onSubmit={handleSaveMovement} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '15px' }}>
                    <select value={newMovement.repuesto_id} onChange={e => setNewMovement({...newMovement, repuesto_id: e.target.value})} required style={{ gridColumn: 'span 2' }}>
                      <option value="">-- Seleccione Repuesto --</option>
                      {parts.map(p => <option key={p.id} value={p.id}>{p.codigo} - {p.nombre} (Stock: {p.stock_actual})</option>)}
                    </select>
                    <select value={newMovement.tipo} onChange={e => setNewMovement({...newMovement, tipo: e.target.value})}>
                      <option value="ENTRADA">ENTRADA (+)</option>
                      <option value="SALIDA">SALIDA (-)</option>
                      <option value="AJUSTE">AJUSTE (=)</option>
                    </select>
                    <input placeholder="Cantidad" type="number" min="1" value={newMovement.cantidad} onChange={e => setNewMovement({...newMovement, cantidad: e.target.value})} required />
                    <input placeholder="Referencia" value={newMovement.referencia} onChange={e => setNewMovement({...newMovement, referencia: e.target.value})} style={{ gridColumn: 'span 2' }} />
                    <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 2' }}>Registrar Movimiento</button>
                  </form>
                </div>
              </div>
            )}

            <div className="card">
              <h3>Existencias Actuales ({parts.length})</h3>
              <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                    <th>Código</th><th>Nombre</th><th>Precio Venta</th><th>Stock</th><th>Mínimo</th><th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {parts.map(p => (
                    <tr key={p.id} style={{ borderBottom: '1px solid #222' }}>
                      <td>{p.codigo}</td>
                      <td>{p.nombre}</td>
                      <td><Currency amount={p.precio_venta} /></td>
                      <td style={{ fontWeight: 'bold', color: p.stock_actual <= p.stock_minimo ? '#ef4444' : '#22c55e' }}>{p.stock_actual}</td>
                      <td>{p.stock_minimo}</td>
                      <td>
                        {p.stock_actual <= p.stock_minimo ? (
                          <span style={{ background: 'rgba(239,68,68,0.2)', color: '#f87171', padding: '2px 8px', borderRadius: '4px', fontSize: '12px' }}>Stock Bajo</span>
                        ) : (
                          <span style={{ background: 'rgba(34,197,94,0.2)', color: '#4ade80', padding: '2px 8px', borderRadius: '4px', fontSize: '12px' }}>Óptimo</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="card">
              <h3>Historial de Movimientos ({movements.length})</h3>
              <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                    <th>Fecha</th><th>Repuesto</th><th>Tipo</th><th>Cantidad</th><th>Referencia</th>
                  </tr>
                </thead>
                <tbody>
                  {movements.map(m => (
                    <tr key={m.id} style={{ borderBottom: '1px solid #222' }}>
                      <td>{new Date(m.fecha).toLocaleString()}</td>
                      <td>{m.repuesto_codigo} - {m.repuesto_nombre}</td>
                      <td style={{ color: m.tipo === 'ENTRADA' ? '#22c55e' : m.tipo === 'SALIDA' ? '#ef4444' : '#f59e0b', fontWeight: 'bold' }}>{m.tipo}</td>
                      <td>{m.cantidad}</td>
                      <td>{m.referencia || 'N/A'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* P-11: PROVEEDORES                                       */}
        {/* ======================================================= */}
        {activeTab === 'suppliers' && isRole('ADMIN', 'INVENTARIO') && (
          <div>
            <div className="card">
              <h3>Registrar Nuevo Proveedor</h3>
              <form onSubmit={handleSaveSupplier} style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginTop: '15px' }}>
                <input placeholder="Nombre de la Empresa" value={newSupplier.nombre} onChange={e => setNewSupplier({...newSupplier, nombre: e.target.value})} required />
                <input placeholder="Teléfono" value={newSupplier.telefono} onChange={e => setNewSupplier({...newSupplier, telefono: e.target.value})} />
                <input placeholder="Correo Electrónico" value={newSupplier.correo} onChange={e => setNewSupplier({...newSupplier, correo: e.target.value})} />
                <input placeholder="Dirección" value={newSupplier.direccion} onChange={e => setNewSupplier({...newSupplier, direccion: e.target.value})} />
                <button type="submit" className="btn-refresh" style={{ gridColumn: 'span 2' }}>Guardar Proveedor</button>
              </form>
            </div>
            <div className="card">
              <h3>Catálogo de Proveedores ({suppliers.length})</h3>
              <table style={{ width: '100%', marginTop: '15px', borderCollapse: 'collapse', textAlign: 'left' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #333', color: 'var(--accent-yellow)' }}>
                    <th>ID</th><th>Empresa</th><th>Teléfono</th><th>Correo</th><th>Dirección</th><th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {suppliers.map(s => (
                    <tr key={s.id} style={{ borderBottom: '1px solid #222' }}>
                      <td>{s.id}</td>
                      <td>{s.nombre}</td>
                      <td>{s.telefono || 'N/A'}</td>
                      <td>{s.correo || 'N/A'}</td>
                      <td>{s.direccion || 'N/A'}</td>
                      <td>
                        <button onClick={() => handleDeleteSupplier(s.id)} style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <Trash2 size={14} /> Desactivar
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ======================================================= */}
        {/* ESTADO DEL SISTEMA                                      */}
        {/* ======================================================= */}
        {activeTab === 'status' && (
          <div className="card">
            <h2 style={{ color: 'var(--accent-yellow)', marginBottom: '15px' }}>Estado del Backend</h2>
            {gatewayStatus.online ? (
              <div className="status-badge status-online">
                <CheckCircle2 size={16} style={{ display: 'inline', marginRight: '6px' }} />
                API Gateway Online ({gatewayStatus.data?.service})
              </div>
            ) : (
              <div className="status-badge status-offline">
                <XCircle size={16} style={{ display: 'inline', marginRight: '6px' }} />
                API Gateway Desconectado
              </div>
            )}
            <button className="btn-refresh" onClick={checkHealth} style={{ marginTop: '15px' }}>Recomprobar</button>
          </div>
        )}
      </div>
    </div>
  );
}

function AppContent() {
  const { user } = useContext(AuthContext);
  return user ? <Dashboard /> : <LoginView />;
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}