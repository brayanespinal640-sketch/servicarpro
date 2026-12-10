import { useState, useContext } from 'react';
import { AuthContext } from '../context/AuthContext';
import { Wrench, LogIn } from 'lucide-react';

export default function Login() {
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
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh', backgroundColor: '#121212' }}>
      <div className="card" style={{ width: '360px', padding: '30px', textAlign: 'center' }}>
        <Wrench size={40} style={{ color: 'var(--accent-yellow)', marginBottom: '10px' }} />
        <h2>ServicarPro</h2>
        <p style={{ color: 'var(--text-muted)', marginBottom: '20px' }}>Iniciar Sesión</p>

        {error && <div style={{ color: 'var(--accent-red)', marginBottom: '15px', fontSize: '14px' }}>{error}</div>}

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
          <input 
            type="text" 
            placeholder="Usuario" 
            value={username} 
            onChange={(e) => setUsername(e.target.value)} 
            required 
          />
          <input 
            type="password" 
            placeholder="Contraseña" 
            value={password} 
            onChange={(e) => setPassword(e.target.value)} 
            required 
          />
          <button type="submit" className="btn-refresh" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '8px' }}>
            <LogIn size={18} /> Ingresar
          </button>
        </form>
      </div>
    </div>
  );
}