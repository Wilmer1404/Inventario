import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Search,
  Plus,
  Edit2,
  KeyRound,
  UserX,
  UserCheck,
  X,
  Eye,
  EyeOff,
  AlertTriangle,
  CheckCircle2,
  Shield,
  User as UserIcon,
} from 'lucide-react';
import apiClient from '../services/apiClient';
import { useAuth } from '../context/AuthContext';
import type { ApiResponse, UsuarioSistema, PaginationMeta } from '../types';
import TablePagination from '../components/TablePagination';

export const UsuariosPage: React.FC = () => {
  const { user: currentUser } = useAuth();

  const [usuarios, setUsuarios] = useState<UsuarioSistema[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>({
    current_page: 1,
    last_page: 1,
    per_page: 10,
    total: 0,
  });

  // Filtros
  const [search, setSearch] = useState('');
  const [filterRol, setFilterRol] = useState<'TODOS' | 'ADMIN' | 'INVENTARIADOR'>('TODOS');
  const [filterEstado, setFilterEstado] = useState<'TODOS' | 'ACTIVOS' | 'INACTIVOS'>('TODOS');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Alerta informativa / éxito
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Modales
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editUser, setEditUser] = useState<UsuarioSistema | null>(null);
  const [passwordUser, setPasswordUser] = useState<UsuarioSistema | null>(null);
  const [toggleEstadoUser, setToggleEstadoUser] = useState<UsuarioSistema | null>(null);

  // Formularios
  const [createForm, setCreateForm] = useState({
    name: '',
    dni: '',
    email: '',
    rol: 'INVENTARIADOR' as 'ADMIN' | 'INVENTARIADOR',
    password: '',
    password_confirmation: '',
  });
  const [showCreatePass, setShowCreatePass] = useState(false);
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [editForm, setEditForm] = useState({
    name: '',
    dni: '',
    email: '',
    rol: 'INVENTARIADOR' as 'ADMIN' | 'INVENTARIADOR',
  });
  const [editSubmitting, setEditSubmitting] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [passForm, setPassForm] = useState({
    password: '',
    password_confirmation: '',
  });
  const [showResetPass, setShowResetPass] = useState(false);
  const [passSubmitting, setPassSubmitting] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);

  const [estadoSubmitting, setEstadoSubmitting] = useState(false);

  const fetchUsuarios = async (page = 1) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.append('page', String(page));
      params.append('per_page', '10');

      if (search.trim()) params.append('search', search.trim());
      if (filterRol !== 'TODOS') params.append('rol', filterRol);
      if (filterEstado !== 'TODOS') params.append('estado', filterEstado);

      const res = await apiClient.get<ApiResponse<{ items: UsuarioSistema[]; meta: PaginationMeta }>>(
        `/usuarios?${params.toString()}`
      );

      if (res.data.success && res.data.data) {
        setUsuarios(res.data.data.items || []);
        setPagination(
          res.data.data.meta || {
            current_page: 1,
            last_page: 1,
            per_page: 10,
            total: 0,
          }
        );
        setCurrentPage(page);
      }
    } catch {
      setUsuarios([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsuarios(1);
  }, [filterRol, filterEstado]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetchUsuarios(1);
    }, 350);
  };

  // Abrir modal de edición
  const handleOpenEdit = (usuario: UsuarioSistema) => {
    setEditUser(usuario);
    setEditForm({
      name: usuario.name,
      dni: usuario.dni,
      email: usuario.email || '',
      rol: usuario.rol,
    });
    setEditError(null);
  };

  // Guardar edición
  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUser) return;

    if (!editForm.name.trim() || !editForm.dni.trim()) {
      setEditError('El nombre y DNI son obligatorios.');
      return;
    }

    try {
      setEditSubmitting(true);
      setEditError(null);
      const res = await apiClient.put<ApiResponse<UsuarioSistema>>(`/usuarios/${editUser.id}`, editForm);

      if (res.data.success) {
        setEditUser(null);
        setFeedback({ type: 'success', message: 'Usuario actualizado correctamente.' });
        fetchUsuarios(currentPage);
      }
    } catch (err: any) {
      const errors = err.response?.data?.errors;
      const details =
        errors && typeof errors === 'object'
          ? Object.values(errors).flat().join(' · ')
          : '';
      setEditError(details || err.response?.data?.message || 'Error al actualizar el usuario.');
    } finally {
      setEditSubmitting(false);
    }
  };

  // Crear usuario
  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim() || !createForm.dni.trim()) {
      setCreateError('El nombre y DNI son obligatorios.');
      return;
    }

    if (createForm.dni.trim().length !== 8) {
      setCreateError('El DNI debe tener exactamente 8 dígitos.');
      return;
    }

    if (createForm.password.length < 8) {
      setCreateError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (createForm.password !== createForm.password_confirmation) {
      setCreateError('Las contraseñas no coinciden.');
      return;
    }

    try {
      setCreateSubmitting(true);
      setCreateError(null);
      const res = await apiClient.post<ApiResponse<UsuarioSistema>>('/usuarios', createForm);

      if (res.data.success) {
        setCreateModalOpen(false);
        setCreateForm({
          name: '',
          dni: '',
          email: '',
          rol: 'INVENTARIADOR',
          password: '',
          password_confirmation: '',
        });
        setFeedback({ type: 'success', message: 'Usuario creado exitosamente.' });
        fetchUsuarios(1);
      }
    } catch (err: any) {
      const errors = err.response?.data?.errors;
      const details =
        errors && typeof errors === 'object'
          ? Object.values(errors).flat().join(' · ')
          : '';
      setCreateError(details || err.response?.data?.message || 'Error al crear el usuario.');
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Restablecer contraseña
  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordUser) return;

    if (passForm.password.length < 8) {
      setPassError('La nueva contraseña debe tener al menos 8 caracteres.');
      return;
    }

    if (passForm.password !== passForm.password_confirmation) {
      setPassError('Las contraseñas no coinciden.');
      return;
    }

    try {
      setPassSubmitting(true);
      setPassError(null);
      const res = await apiClient.patch<ApiResponse<null>>(`/usuarios/${passwordUser.id}/password`, passForm);

      if (res.data.success) {
        setPasswordUser(null);
        setPassForm({ password: '', password_confirmation: '' });
        setFeedback({
          type: 'success',
          message: `Contraseña de ${passwordUser.name} actualizada y sesiones activas revocadas.`,
        });
      }
    } catch (err: any) {
      setPassError(err.response?.data?.message || 'Error al restablecer la contraseña.');
    } finally {
      setPassSubmitting(false);
    }
  };

  // Alternar estado activo/inactivo
  const handleToggleEstadoSubmit = async () => {
    if (!toggleEstadoUser) return;

    try {
      setEstadoSubmitting(true);
      const nuevoEstado = !toggleEstadoUser.activo;
      const res = await apiClient.patch<ApiResponse<UsuarioSistema>>(`/usuarios/${toggleEstadoUser.id}/estado`, {
        activo: nuevoEstado,
      });

      if (res.data.success) {
        setToggleEstadoUser(null);
        setFeedback({
          type: 'success',
          message: nuevoEstado
            ? `Usuario ${toggleEstadoUser.name} activado exitosamente.`
            : `Usuario ${toggleEstadoUser.name} desactivado y sesiones cerradas.`,
        });
        fetchUsuarios(currentPage);
      }
    } catch (err: any) {
      alert(err.response?.data?.message || 'Error al cambiar el estado del usuario.');
    } finally {
      setEstadoSubmitting(false);
    }
  };

  const getInitials = (name?: string) => {
    if (!name) return 'US';
    const parts = name.trim().split(' ');
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return name.slice(0, 2).toUpperCase();
  };

  return (
    <div className="space-y-6">
      {/* Cabecera de Página */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-[#1E3A8A] flex items-center justify-center font-bold">
              <ShieldCheck size={20} />
            </div>
            <div>
              <h1 className="text-xl font-black text-slate-800 tracking-tight">Gestión de Usuarios del Sistema</h1>
              <p className="text-xs text-slate-500">
                Administración de cuentas de acceso, roles institucionales y seguridad operativa
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => {
            setCreateError(null);
            setCreateModalOpen(true);
          }}
          className="flex items-center justify-center gap-2 px-4 py-2 bg-[#B91C1C] hover:bg-red-800 text-white text-xs font-bold rounded-lg shadow-sm transition-colors shrink-0"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Nuevo Usuario</span>
        </button>
      </div>

      {/* Alerta de Feedback */}
      {feedback && (
        <div
          className={`flex items-center justify-between p-3.5 rounded-xl border text-xs font-medium ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle size={16} className="text-red-600 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            onClick={() => setFeedback(null)}
            className="p-1 hover:bg-black/5 rounded text-slate-500 hover:text-slate-800"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Barra de Filtros y Búsqueda */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3.5 top-3 text-slate-400" />
          <input
            type="text"
            placeholder="Buscar por DNI, nombre o correo electrónico..."
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1E3A8A] transition-all"
          />
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          {/* Filtro Rol */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-500">Rol:</span>
            <select
              value={filterRol}
              onChange={(e) => setFilterRol(e.target.value as any)}
              className="py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="TODOS">Todos los roles</option>
              <option value="ADMIN">Administrador</option>
              <option value="INVENTARIADOR">Inventariador</option>
            </select>
          </div>

          {/* Filtro Estado */}
          <div className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold text-slate-500">Estado:</span>
            <select
              value={filterEstado}
              onChange={(e) => setFilterEstado(e.target.value as any)}
              className="py-1.5 px-2.5 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-700 font-medium focus:outline-none focus:border-[#1E3A8A]"
            >
              <option value="TODOS">Todos</option>
              <option value="ACTIVOS">Solo Activos</option>
              <option value="INACTIVOS">Solo Inactivos</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabla de Usuarios */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
                <th className="py-3.5 px-4">Usuario</th>
                <th className="py-3.5 px-4">DNI</th>
                <th className="py-3.5 px-4">Rol en Sistema</th>
                <th className="py-3.5 px-4">Estado</th>
                <th className="py-3.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <div className="inline-block w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin mb-2" />
                    <p className="font-semibold">Cargando directorio de usuarios...</p>
                  </td>
                </tr>
              ) : usuarios.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    <UserIcon size={32} className="mx-auto mb-2 opacity-40 text-slate-500" />
                    <p className="font-semibold text-slate-600">No se encontraron usuarios</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">Prueba ajustando los filtros de búsqueda</p>
                  </td>
                </tr>
              ) : (
                usuarios.map((u) => {
                  const isCurrent = currentUser?.id === u.id;
                  const isAdmin = u.rol === 'ADMIN';

                  return (
                    <tr key={u.id} className="hover:bg-slate-50/80 transition-colors">
                      {/* Usuario */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs text-white shrink-0 ${
                              isAdmin ? 'bg-[#1E3A8A]' : 'bg-emerald-600'
                            }`}
                          >
                            {getInitials(u.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-800 truncate">{u.name}</span>
                              {isCurrent && (
                                <span className="bg-blue-100 text-blue-800 text-[10px] font-extrabold px-1.5 py-0.2 rounded-full border border-blue-200">
                                  Tú
                                </span>
                              )}
                            </div>
                            <span className="text-slate-400 text-[11px] block truncate">{u.email}</span>
                          </div>
                        </div>
                      </td>

                      {/* DNI */}
                      <td className="py-3 px-4 font-mono font-bold text-slate-700">{u.dni}</td>

                      {/* Rol */}
                      <td className="py-3 px-4">
                        {isAdmin ? (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                            <Shield size={12} />
                            <span>Administrador</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <UserIcon size={12} />
                            <span>Inventariador</span>
                          </span>
                        )}
                      </td>

                      {/* Estado */}
                      <td className="py-3 px-4">
                        {u.activo ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Activo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
                            <span>Inactivo</span>
                          </span>
                        )}
                      </td>

                      {/* Acciones */}
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          {/* Editar */}
                          <button
                            onClick={() => handleOpenEdit(u)}
                            className="p-1.5 text-slate-500 hover:text-slate-800 hover:bg-slate-100 rounded-lg transition-colors"
                            title="Editar datos del usuario"
                          >
                            <Edit2 size={15} />
                          </button>

                          {/* Reset Password */}
                          <button
                            onClick={() => {
                              setPasswordUser(u);
                              setPassForm({ password: '', password_confirmation: '' });
                              setPassError(null);
                            }}
                            className="p-1.5 text-slate-500 hover:text-amber-700 hover:bg-amber-50 rounded-lg transition-colors"
                            title="Restablecer contraseña"
                          >
                            <KeyRound size={15} />
                          </button>

                          {/* Activar / Desactivar */}
                          {isCurrent ? (
                            <button
                              disabled
                              className="p-1.5 text-slate-300 cursor-not-allowed rounded-lg"
                              title="No puedes desactivar tu propia cuenta"
                            >
                              <UserX size={15} />
                            </button>
                          ) : (
                            <button
                              onClick={() => setToggleEstadoUser(u)}
                              className={`p-1.5 rounded-lg transition-colors ${
                                u.activo
                                  ? 'text-slate-500 hover:text-red-700 hover:bg-red-50'
                                  : 'text-slate-500 hover:text-emerald-700 hover:bg-emerald-50'
                              }`}
                              title={u.activo ? 'Desactivar usuario' : 'Activar usuario'}
                            >
                              {u.activo ? <UserX size={15} /> : <UserCheck size={15} />}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Paginación */}
        <TablePagination
          currentPage={pagination.current_page}
          lastPage={pagination.last_page}
          total={pagination.total}
          perPage={pagination.per_page}
          from={pagination.from}
          to={pagination.to}
          onPageChange={(p) => fetchUsuarios(p)}
          itemLabel="usuarios"
        />
      </div>

      {/* ======================================================== */}
      {/* MODAL: NUEVO USUARIO                                     */}
      {/* ======================================================== */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-red-100 text-[#B91C1C] flex items-center justify-center font-bold">
                  <Plus size={18} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">Registrar Nuevo Usuario</h3>
                  <p className="text-[11px] text-slate-500">Crea una cuenta con acceso al sistema</p>
                </div>
              </div>
              <button
                onClick={() => setCreateModalOpen(false)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="p-5 space-y-4">
              {createError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-700">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">DNI (8 dígitos) *</label>
                <input
                  type="text"
                  maxLength={8}
                  placeholder="Ej. 45678901"
                  value={createForm.dni}
                  onChange={(e) => setCreateForm({ ...createForm, dni: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A] font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  placeholder="Ej. Juan Pérez Quispe"
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Correo Electrónico <span className="text-slate-400 font-normal">(Opcional)</span>
                </label>
                <input
                  type="email"
                  placeholder="ej. jperez@marcona.gob.pe"
                  value={createForm.email}
                  onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
                <p className="text-[10px] text-slate-400 mt-1">Si se omite, se generará DNI@marcona.gob.pe automáticamente</p>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rol Operativo *</label>
                <select
                  value={createForm.rol}
                  onChange={(e) => setCreateForm({ ...createForm, rol: e.target.value as any })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-bold focus:outline-none focus:border-[#1E3A8A]"
                >
                  <option value="INVENTARIADOR">Inventariador (Campo, Escaneo, Búsqueda y Kits)</option>
                  <option value="ADMIN">Administrador (Control Total del Sistema)</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">Contraseña *</label>
                    <button
                      type="button"
                      onClick={() => setShowCreatePass(!showCreatePass)}
                      className="text-slate-400 hover:text-slate-700"
                    >
                      {showCreatePass ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                  <input
                    type={showCreatePass ? 'text' : 'password'}
                    placeholder="Mín. 8 caracteres"
                    value={createForm.password}
                    onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Confirmar *</label>
                  <input
                    type={showCreatePass ? 'text' : 'password'}
                    placeholder="Repita la clave"
                    value={createForm.password_confirmation}
                    onChange={(e) => setCreateForm({ ...createForm, password_confirmation: e.target.value })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-4 py-2 text-xs font-bold bg-[#B91C1C] hover:bg-red-800 text-white rounded-lg transition-colors disabled:opacity-50"
                >
                  {createSubmitting ? 'Guardando...' : 'Crear Usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: EDITAR USUARIO                                    */}
      {/* ======================================================== */}
      {editUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-[#1E3A8A] flex items-center justify-center font-bold">
                  <Edit2 size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">Editar Usuario</h3>
                  <p className="text-[11px] text-slate-500">Actualiza datos y rol institucional</p>
                </div>
              </div>
              <button
                onClick={() => setEditUser(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-5 space-y-4">
              {editError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-700">
                  {editError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">DNI (8 dígitos) *</label>
                <input
                  type="text"
                  maxLength={8}
                  value={editForm.dni}
                  onChange={(e) => setEditForm({ ...editForm, dni: e.target.value.replace(/\D/g, '').slice(0, 8) })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A] font-mono font-bold"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Completo *</label>
                <input
                  type="text"
                  value={editForm.name}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Correo Electrónico</label>
                <input
                  type="email"
                  value={editForm.email}
                  onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Rol Operativo *</label>
                {currentUser?.id === editUser.id ? (
                  <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs font-bold text-slate-700 flex items-center justify-between">
                    <span>Administrador</span>
                    <span className="text-[10px] text-amber-700 font-semibold bg-amber-50 px-2 py-0.5 rounded border border-amber-200">
                      Rol propio bloqueado
                    </span>
                  </div>
                ) : (
                  <select
                    value={editForm.rol}
                    onChange={(e) => setEditForm({ ...editForm, rol: e.target.value as any })}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-800 font-bold focus:outline-none focus:border-[#1E3A8A]"
                  >
                    <option value="INVENTARIADOR">Inventariador (Campo, Escaneo, Búsqueda y Kits)</option>
                    <option value="ADMIN">Administrador (Control Total del Sistema)</option>
                  </select>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setEditUser(null)}
                  className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="px-4 py-2 text-xs font-bold bg-[#1E3A8A] hover:bg-blue-900 text-white rounded-lg transition-colors disabled:opacity-50"
                >
                  {editSubmitting ? 'Guardando...' : 'Guardar Cambios'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: RESTABLECER CONTRASEÑA                            */}
      {/* ======================================================== */}
      {passwordUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center font-bold">
                  <KeyRound size={16} />
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">Restablecer Contraseña</h3>
                  <p className="text-[11px] text-slate-500">Para: {passwordUser.name}</p>
                </div>
              </div>
              <button
                onClick={() => setPasswordUser(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-4">
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-start gap-2.5">
                <AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Al actualizar la clave se <strong>cerrarán todas las sesiones activas</strong> de este usuario en el
                  panel web y la aplicación móvil inmediatamente.
                </p>
              </div>

              {passError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs font-semibold text-red-700">
                  {passError}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-bold text-slate-700">Nueva Contraseña (mín. 8 caracteres) *</label>
                  <button
                    type="button"
                    onClick={() => setShowResetPass(!showResetPass)}
                    className="text-slate-400 hover:text-slate-700"
                  >
                    {showResetPass ? <EyeOff size={13} /> : <Eye size={13} />}
                  </button>
                </div>
                <input
                  type={showResetPass ? 'text' : 'password'}
                  placeholder="Ingrese nueva contraseña"
                  value={passForm.password}
                  onChange={(e) => setPassForm({ ...passForm, password: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Confirmar Nueva Contraseña *</label>
                <input
                  type={showResetPass ? 'text' : 'password'}
                  placeholder="Repita la nueva contraseña"
                  value={passForm.password_confirmation}
                  onChange={(e) => setPassForm({ ...passForm, password_confirmation: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:border-[#1E3A8A]"
                  required
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPasswordUser(null)}
                  className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={passSubmitting}
                  className="px-4 py-2 text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors disabled:opacity-50"
                >
                  {passSubmitting ? 'Actualizando...' : 'Actualizar Contraseña'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* MODAL: ACTIVAR / DESACTIVAR USUARIO                      */}
      {/* ======================================================== */}
      {toggleEstadoUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold ${
                    toggleEstadoUser.activo ? 'bg-red-100 text-[#B91C1C]' : 'bg-emerald-100 text-emerald-700'
                  }`}
                >
                  {toggleEstadoUser.activo ? <UserX size={18} /> : <UserCheck size={18} />}
                </div>
                <div>
                  <h3 className="text-sm font-black text-slate-800">
                    {toggleEstadoUser.activo ? 'Desactivar Usuario' : 'Activar Usuario'}
                  </h3>
                  <p className="text-[11px] text-slate-500">Confirmación de estado de cuenta</p>
                </div>
              </div>
              <button
                onClick={() => setToggleEstadoUser(null)}
                className="p-1 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-slate-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                ¿Estás seguro de que deseas{' '}
                <strong className={toggleEstadoUser.activo ? 'text-red-700' : 'text-emerald-700'}>
                  {toggleEstadoUser.activo ? 'desactivar' : 'activar'}
                </strong>{' '}
                al usuario <strong>{toggleEstadoUser.name}</strong> (DNI: {toggleEstadoUser.dni})?
              </p>

              {toggleEstadoUser.activo && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-start gap-2.5">
                  <AlertTriangle size={16} className="text-red-600 shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    Al desactivar esta cuenta, el usuario será <strong>expulsado de inmediato</strong> de la aplicación
                    móvil y del panel web. No podrá iniciar sesión hasta que sea reactivado.
                  </p>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setToggleEstadoUser(null)}
                  className="px-3 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleToggleEstadoSubmit}
                  disabled={estadoSubmitting}
                  className={`px-4 py-2 text-xs font-bold text-white rounded-lg transition-colors disabled:opacity-50 ${
                    toggleEstadoUser.activo ? 'bg-[#B91C1C] hover:bg-red-800' : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {estadoSubmitting
                    ? 'Procesando...'
                    : toggleEstadoUser.activo
                    ? 'Sí, Desactivar Cuenta'
                    : 'Sí, Activar Cuenta'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UsuariosPage;
