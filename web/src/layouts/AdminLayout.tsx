import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  QrCode,
  Users,
  ArrowLeftRight,
  FileText,
  LogOut,
  Search,
  Plus,
  Radio,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import apiClient from '../services/apiClient';
import type { ApiResponse, CampanaInventario } from '../types';
import { NuevoBienModal } from '../components/NuevoBienModal';

export const AdminLayout: React.FC = () => {
  const { user, isAdmin, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const navItems = [
    { name: 'Dashboard', path: '/', icon: LayoutDashboard },
    { name: 'Catálogo de Bienes', path: '/bienes', icon: Package },
    ...(isAdmin ? [{ name: 'Generador de QR (PDF)', path: '/generador-qr', icon: QrCode }] : []),
    { name: 'Oficinas y Trabajadores', path: '/oficinas-trabajadores', icon: Users },
    { name: 'Kits y Vinculaciones', path: '/kits', icon: ArrowLeftRight },
    { name: 'Campañas y Reportes', path: '/campanas-reportes', icon: FileText },
    ...(isAdmin ? [{ name: 'Usuarios', path: '/usuarios', icon: ShieldCheck }] : []),
  ];

  const [campanaActiva, setCampanaActiva] = useState<CampanaInventario | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Cargar campaña activa para el pill superior
  const loadCampanaActiva = () => {
    apiClient
      .get<ApiResponse<CampanaInventario | null>>('/campanas/activa')
      .then((res) => {
        if (res.data.success) {
          setCampanaActiva(res.data.data || null);
        }
      })
      .catch(() => {
        setCampanaActiva(null);
      });
  };

  useEffect(() => {
    loadCampanaActiva();

    const handleCampanaChange = () => {
      loadCampanaActiva();
    };

    window.addEventListener('campana-changed', handleCampanaChange);
    return () => window.removeEventListener('campana-changed', handleCampanaChange);
  }, [location.pathname]);

  // Manejo de atajo de teclado Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        const searchInput = document.getElementById('global-search-input');
        if (searchInput) searchInput.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (globalSearch.trim()) {
      navigate(`/bienes?search=${encodeURIComponent(globalSearch.trim())}`);
    }
  };

  // Obtener iniciales del usuario
  const getInitials = (name?: string) => {
    if (!name) return 'WS';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  // Título dinámico según ruta
  const getPageTitle = () => {
    const path = location.pathname;
    if (path === '/') return 'Dashboard Ejecutivo';
    if (path.startsWith('/bienes')) return 'Catálogo de Bienes';
    if (path.startsWith('/generador-qr')) return 'Generador Masivo de Etiquetas QR (PDF)';
    if (path.startsWith('/oficinas-trabajadores')) return 'Oficinas y Trabajadores Custodios';
    if (path.startsWith('/kits')) return 'Kits y Vinculaciones Patrimoniales';
    if (path.startsWith('/campanas-reportes')) return 'Campañas y Reportes Oficiales';
    if (path.startsWith('/usuarios')) return 'Gestión de Usuarios del Sistema';
    return 'Panel Administrativo';
  };

  return (
    <div className="flex h-screen bg-[#F8FAFC] font-sans overflow-hidden">
      {/* Sidebar Fijo */}
      <aside className="w-64 bg-white border-r border-[#E2E8F0] flex flex-col justify-between shrink-0 select-none z-20">
        <div>
          {/* Cabecera Sidebar con Escudo */}
          <div className="h-16 px-5 border-b border-[#E2E8F0] flex items-center gap-3">
            <img
              src="/images/escudo-marcona.png"
              alt="Escudo Marcona"
              className="w-9 h-9 object-contain"
            />
            <div className="leading-tight">
              <h1 className="text-sm font-bold text-slate-800 tracking-tight">Patrimonio Marcona</h1>
              <p className="text-[11px] text-slate-500 font-medium">Panel Administrativo</p>
            </div>
          </div>

          {/* Menú de Navegación */}
          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                item.path === '/'
                  ? location.pathname === '/'
                  : location.pathname.startsWith(item.path);

              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    size={17}
                    className={isActive ? 'text-[#B91C1C]' : 'text-slate-400 group-hover:text-slate-600'}
                  />
                  <span>{item.name}</span>
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Pie de Sidebar con Perfil de Usuario */}
        <div className="p-4 border-t border-[#E2E8F0] bg-white">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-full bg-[#1E3A8A] text-white flex items-center justify-center font-bold text-xs tracking-wider shadow-sm">
              {getInitials(user?.name)}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-slate-800 truncate">{user?.name || 'Usuario'}</p>
              <p className="text-[11px] text-slate-500 truncate">
                {user?.rol?.toUpperCase() === 'ADMIN' ? 'Administrador' : 'Inventariador'}
              </p>
            </div>
          </div>

          <button
            onClick={logout}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors"
          >
            <LogOut size={14} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>

      {/* Contenedor Principal: Topbar + Contenido Dinámico */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Topbar Superior */}
        <header className="h-16 bg-white border-b border-[#E2E8F0] px-6 flex items-center justify-between shrink-0 z-10">
          {/* Título de la Sección */}
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-slate-800 tracking-tight">{getPageTitle()}</h2>
          </div>

          {/* Controles de la derecha */}
          <div className="flex items-center gap-3">
            {/* Pill de Campaña Activa */}
            {campanaActiva ? (
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-[#FEF3C7] border border-[#FDE68A] text-[#92400E] rounded-full text-xs font-semibold">
                <Radio size={13} className="text-amber-600 animate-pulse" />
                <span>Campaña: {campanaActiva.nombre} · En curso</span>
              </div>
            ) : (
              <NavLink
                to="/campanas-reportes"
                className="hidden lg:flex items-center gap-2 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-600 rounded-full text-xs font-semibold transition-colors"
                title="Haga clic para crear o activar una campaña"
              >
                <span className="w-2 h-2 rounded-full bg-slate-400" />
                <span>Sin campaña activa</span>
              </NavLink>
            )}

            {/* Buscador Global Rápido (Ctrl+K) */}
            <form onSubmit={handleGlobalSearchSubmit} className="relative w-48 sm:w-64">
              <Search size={14} className="absolute left-3 top-2.5 text-slate-400" />
              <input
                id="global-search-input"
                type="text"
                placeholder="Buscar (Ctrl+K)"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 hover:bg-slate-100 focus:bg-white border border-slate-200 rounded-lg text-slate-700 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500 transition-all"
              />
            </form>

            {/* Botón Primario Rojo + Nuevo Bien */}
            <button
              onClick={() => setIsModalOpen(true)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors shrink-0"
            >
              <Plus size={15} strokeWidth={2.5} />
              <span>Nuevo Bien</span>
            </button>
          </div>
        </header>

        {/* Vista Específica con Scroll */}
        <main className="flex-1 overflow-y-auto p-6">
          <Outlet />
        </main>
      </div>

      {/* Modal Global para Registrar Nuevo Bien */}
      <NuevoBienModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onCreated={() => {
          // Si estamos en catálogo de bienes, emitir recarga o navegar
          if (location.pathname === '/bienes') {
            window.location.reload();
          }
        }}
      />
    </div>
  );
};

export default AdminLayout;
