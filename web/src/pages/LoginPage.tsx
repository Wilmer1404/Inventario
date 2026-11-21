import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  QrCode,
  Smartphone,
  FileCheck,
  User,
  Lock,
  Eye,
  EyeOff,
  ArrowRight,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [loginInput, setLoginInput] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!loginInput.trim() || !password) {
      setErrorMessage('Por favor ingrese su usuario y contraseña.');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    const result = await login(loginInput.trim(), password, remember);

    if (result.success) {
      navigate('/');
    } else {
      setErrorMessage(result.message || 'Credenciales incorrectas');
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen w-full bg-white select-none">
      {/* Panel Izquierdo Azul Marino (50%) */}
      <div className="hidden lg:flex lg:w-1/2 relative bg-[#1E3A8A] flex-col justify-between p-12 overflow-hidden text-white">
        {/* Fondo decorativo geométrico con gradientes sutiles */}
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,rgba(255,255,255,0.08)_0,transparent_50%)]" />
        <div className="absolute -bottom-24 -right-24 w-96 h-96 bg-blue-900/40 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-1/2 -left-20 w-80 h-80 bg-blue-700/20 rounded-full blur-2xl pointer-events-none" />

        <div className="relative z-10">
          {/* Pill Institucional Superior */}
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-semibold text-blue-100 shadow-sm">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Municipalidad Distrital de Marcona · Perú</span>
          </div>

          {/* Logo Escudo en Caja Blanca */}
          <div className="mt-14 inline-block p-3.5 bg-white rounded-2xl shadow-xl shadow-blue-950/20">
            <img
              src="/images/escudo-marcona.png"
              alt="Escudo de Marcona"
              className="w-16 h-16 object-contain"
            />
          </div>

          {/* Título y Descripción Principal */}
          <h1 className="mt-8 text-3xl xl:text-4xl font-extrabold tracking-tight text-white leading-tight">
            Sistema de Control <br /> Patrimonial
          </h1>
          <p className="mt-4 text-sm text-blue-100/90 max-w-md leading-relaxed font-normal">
            Gestión centralizada de bienes físicos, trazabilidad QR e inventario municipal en tiempo real.
          </p>

          {/* 3 Viñetas con Íconos */}
          <div className="mt-10 space-y-4 max-w-lg">
            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <div className="p-2 rounded-lg bg-blue-600/30 text-blue-200">
                <QrCode size={18} />
              </div>
              <span className="text-xs font-medium text-blue-100">
                Etiquetado QR masivo en formato A4 y térmica
              </span>
            </div>

            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <div className="p-2 rounded-lg bg-blue-600/30 text-blue-200">
                <Smartphone size={18} />
              </div>
              <span className="text-xs font-medium text-blue-100">
                Auditoría móvil en tiempo real desde campo
              </span>
            </div>

            <div className="flex items-center gap-3.5 p-3 rounded-xl bg-white/5 border border-white/10 backdrop-blur-sm">
              <div className="p-2 rounded-lg bg-blue-600/30 text-blue-200">
                <FileCheck size={18} />
              </div>
              <span className="text-xs font-medium text-blue-100">
                Actas de cargo patrimonial y reportes oficiales
              </span>
            </div>
          </div>
        </div>

        {/* Pie del Panel Izquierdo */}
        <div className="relative z-10 pt-8 border-t border-white/10 flex items-center justify-between text-[11px] text-blue-200/80">
          <span>Patrimonio Marcona · Plataforma Administrativa v2.4</span>
          <span>SBN / MEF Compatible</span>
        </div>
      </div>

      {/* Panel Derecho Blanco / Formulario (50%) */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 sm:p-12 bg-[#F8FAFC]">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl shadow-slate-200/60 border border-slate-200/80 p-8 sm:p-10">
          {/* Logo visible solo en mobile */}
          <div className="lg:hidden flex items-center gap-3 mb-6">
            <img src="/images/escudo-marcona.png" alt="Escudo Marcona" className="w-10 h-10 object-contain" />
            <div>
              <h2 className="text-sm font-bold text-slate-800">Patrimonio Marcona</h2>
              <p className="text-[11px] text-slate-500">M.D. Marcona</p>
            </div>
          </div>

          {/* Etiqueta Roja Superior */}
          <span className="text-[11px] font-bold tracking-wider uppercase text-[#B91C1C]">
            ACCESO ADMINISTRATIVO
          </span>

          <h2 className="text-2xl font-extrabold text-slate-900 mt-1">Iniciar Sesión</h2>
          <p className="text-xs text-slate-500 mt-1">
            Ingresa tus credenciales institucionales para continuar.
          </p>

          {/* Banner de Error */}
          {errorMessage && (
            <div className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-700">
              <ShieldAlert size={16} className="shrink-0 mt-0.5 text-red-600" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Formulario */}
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            {/* Input DNI o Correo */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                DNI o Correo Institucional
              </label>
              <div className="relative">
                <User size={16} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="Ej: 10000001 o wsamir@munimarcona.gob.pe"
                  value={loginInput}
                  onChange={(e) => setLoginInput(e.target.value)}
                  required
                  autoFocus
                  className="w-full pl-10 pr-4 py-2.5 text-xs bg-slate-50 hover:bg-slate-100/60 focus:bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all font-medium"
                />
              </div>
            </div>

            {/* Input Contraseña */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Contraseña
              </label>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-3 text-slate-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full pl-10 pr-10 py-2.5 text-xs bg-slate-50 hover:bg-slate-100/60 focus:bg-white border border-slate-200 rounded-xl text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-600 transition-all font-medium"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 p-0.5"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Checkbox Recordar y Enlace Olvidaste clave */}
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="w-4 h-4 rounded text-red-700 focus:ring-red-500 border-slate-300 accent-red-700"
                />
                <span className="text-xs text-slate-600 font-medium">Recordar sesión</span>
              </label>

              <button
                type="button"
                onClick={() => alert('Para restablecer su contraseña, contacte a la Subgerencia de Logística y TI.')}
                className="text-xs font-semibold text-blue-700 hover:text-blue-900 transition-colors"
              >
                ¿Olvidaste tu clave?
              </button>
            </div>

            {/* Botón Rojo Ancho */}
            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 py-3 px-4 rounded-xl bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold shadow-md shadow-red-700/20 flex items-center justify-center gap-2 transition-all disabled:opacity-60"
            >
              {loading ? (
                <span>Validando credenciales...</span>
              ) : (
                <>
                  <span>Ingresar al Panel</span>
                  <ArrowRight size={15} />
                </>
              )}
            </button>
          </form>

          {/* Pie de Página de la Tarjeta */}
          <div className="mt-8 pt-6 border-t border-slate-100 text-center">
            <p className="text-[11px] font-medium text-slate-400">
              Subgerencia de Logística y Control Patrimonial
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
