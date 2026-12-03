import React, { useState, useEffect } from 'react';

const API = 'https://inbox-worker.YOUR_ACCOUNT.workers.dev'; // Replace after deploy

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [view, setView] = useState(token ? 'dashboard' : 'login');
  const [addresses, setAddresses] = useState([]);
  const [selected, setSelected] = useState(null);
  const [messages, setMessages] = useState([]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [newLocal, setNewLocal] = useState('');

  useEffect(() => {
    if (token) loadAddresses();
  }, [token]);

  const authHeader = () => ({ Authorization: `Bearer ${token}` });

  async function loadAddresses() {
    const res = await fetch(`${API}/api/addresses`, { headers: authHeader() });
    if (res.ok) setAddresses(await res.json());
  }

  async function login(e) {
    e.preventDefault();
    const res = await fetch(`${API}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('token', data.token);
      setToken(data.token);
      setView('dashboard');
    } else alert('Login failed');
  }

  async function register(e) {
    e.preventDefault();
    const res = await fetch(`${API}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem('token', data.token);
      setToken(data.token);
      setView('dashboard');
    } else alert('Registration failed');
  }

  async function createAddress() {
    const res = await fetch(`${API}/api/addresses`, {
      method: 'POST',
      headers: { ...authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({ localPart: newLocal || undefined })
    });
    if (res.ok) {
      setNewLocal('');
      loadAddresses();
    }
  }

  async function loadMessages(id) {
    setSelected(id);
    const res = await fetch(`${API}/api/addresses/${id}/messages`, { headers: authHeader() });
    if (res.ok) setMessages(await res.json());
  }

  async function deleteAddress(id) {
    if (!confirm('Delete this address and all its emails?')) return;
    await fetch(`${API}/api/addresses/${id}`, { method: 'DELETE', headers: authHeader() });
    loadAddresses();
    if (selected === id) setSelected(null);
  }

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-charcoal">
        <div className="w-full max-w-md p-8 bg-dark rounded-2xl shadow-2xl border border-gray-800">
          <h1 className="text-4xl font-bold text-red mb-8 text-center">INBOX</h1>
          <form onSubmit={view === 'login' ? login : register} className="space-y-4">
            <input type="email" placeholder="Email" value={email} onChange={e => setEmail(e.target.value)} className="w-full p-3 bg-charcoal rounded-lg border border-gray-700 focus:border-red outline-none" required />
            <input type="password" placeholder="Password" value={password} onChange={e => setPassword(e.target.value)} className="w-full p-3 bg-charcoal rounded-lg border border-gray-700 focus:border-red outline-none" required />
            <button type="submit" className="w-full py-3 bg-red hover:bg-red-600 rounded-lg font-semibold transition">{view === 'login' ? 'Sign In' : 'Create Account'}</button>
          </form>
          <button onClick={() => setView(view === 'login' ? 'register' : 'login')} className="mt-4 text-sm text-gray-400 hover:text-white w-full">
            {view === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-dark flex">
      <div className="w-80 bg-charcoal border-r border-gray-800 p-6 flex flex-col">
        <h1 className="text-2xl font-bold text-red mb-6">INBOX</h1>
        <div className="mb-4 flex gap-2">
          <input value={newLocal} onChange={e => setNewLocal(e.target.value)} placeholder="username or random" className="flex-1 p-2 bg-dark rounded border border-gray-700 text-sm" />
          <button onClick={createAddress} className="px-3 bg-red rounded text-sm font-medium">+</button>
        </div>
        <div className="flex-1 overflow-y-auto space-y-1">
          {addresses.map(a => (
            <div key={a.id} onClick={() => loadMessages(a.id)} className={`p-3 rounded-lg cursor-pointer flex justify-between items-center ${selected === a.id ? 'bg-red/20' : 'hover:bg-gray-800'}`}>
              <span className="truncate text-sm">{a.address}</span>
              <button onClick={(e) => { e.stopPropagation(); deleteAddress(a.id); }} className="text-gray-500 hover:text-red text-xs">✕</button>
            </div>
          ))}
        </div>
        <button onClick={() => { localStorage.removeItem('token'); setToken(null); }} className="mt-4 text-sm text-gray-500 hover:text-white">Sign out</button>
      </div>

      <div className="flex-1 p-6 overflow-y-auto">
        {selected ? (
          <div>
            <h2 className="text-xl font-semibold mb-4">Inbox</h2>
            <div className="space-y-2">
              {messages.map(m => (
                <div key={m.id} className={`p-4 rounded-lg border border-gray-800 ${m.is_read ? 'bg-charcoal' : 'bg-charcoal border-l-4 border-l-red'}`}>
                  <div className="flex justify-between text-sm">
                    <span className="font-medium">{m.from_email}</span>
                    <span className="text-gray-500">{new Date(m.received_at).toLocaleString()}</span>
                  </div>
                  <div className="font-semibold mt-1">{m.subject || '(no subject)'}</div>
                  <p className="text-sm text-gray-400 mt-1 line-clamp-2">{m.body_text}</p>
                </div>
              ))}
              {messages.length === 0 && <p className="text-gray-500">No messages yet. Send an email to this address.</p>}
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-full text-gray-500">
            Select an address or create a new one
          </div>
        )}
      </div>
    </div>
  );
}
