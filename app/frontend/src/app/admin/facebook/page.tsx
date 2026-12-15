'use client';

import { SocialOAuthConnect } from '@/shared/components/molecules/SocialOAuthConnect';

import React, { useEffect, useState } from 'react';
import { Facebook, Plus, Trash2, CheckCircle, Info, ExternalLink, Send, Edit3, Power } from 'lucide-react';
import Swal from 'sweetalert2';

export default function FacebookAdminPage() {
    const [accounts, setAccounts] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        name: 'Mi Página de Facebook',
        pageId: '',
        pageAccessToken: '',
    });

    useEffect(() => {
        fetchAccounts();
    }, []);

    const fetchAccounts = async () => {
        try {
            const res = await fetch(`/api/admin/social/meta/facebook/accounts`);
            if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
            const data = await res.json();
            setAccounts(Array.isArray(data) ? data : []);
        } catch (error) {
            console.error('Error fetching Facebook accounts', error);
            setAccounts([]);
        } finally {
            setLoading(false);
        }
    };

    const handleEdit = (acc: any) => {
        setEditingId(acc.id);
        setFormData({
            name: acc.name,
            pageId: acc.pageId,
            pageAccessToken: '',
        });
        setShowForm(true);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            const payload = editingId ? { id: editingId, ...formData } : formData;
            const res = await fetch(`/api/admin/social/meta/facebook/accounts`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (res.ok) {
                Swal.fire('¡Éxito!', editingId ? 'Token actualizado correctamente.' : 'Página de Facebook conectada correctamente.', 'success');
                setFormData({ name: 'Mi Página de Facebook', pageId: '', pageAccessToken: '' });
                setEditingId(null);
                setShowForm(false);
                fetchAccounts();
            } else {
                const errorData = await res.json().catch(() => null);
                const msg = errorData?.message || 'No se pudo guardar la configuración.';
                Swal.fire('Error', msg, 'error');
            }
        } catch (error) {
            Swal.fire('Error', 'Error de conexión con el servidor.', 'error');
        }
    };

    const handleToggle = async (account: any) => {
        await fetch(`/api/admin/social/meta/facebook/accounts/${account.id}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isActive: !account.isActive }),
        });
        fetchAccounts();
    };

    const handleDelete = async (id: string) => {
        const result = await Swal.fire({
            title: '¿Estás seguro?',
            text: "Se eliminará la conexión con esta página de Facebook.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#d33',
            cancelButtonColor: '#3085d6',
            confirmButtonText: 'Sí, eliminar',
            cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
            try {
                await fetch(`/api/admin/social/meta/facebook/accounts/${id}`, { method: 'DELETE' });
                Swal.fire('Eliminado', 'La página ha sido desconectada.', 'success');
                fetchAccounts();
            } catch (error) {
                Swal.fire('Error', 'No se pudo eliminar.', 'error');
            }
        }
    };

    const handleTest = async (id: string) => {
        try {
            Swal.fire({
                title: 'Enviando prueba...',
                text: 'Esto publicará una foto de prueba en tu página.',
                allowOutsideClick: false,
                didOpen: () => {
                    Swal.showLoading();
                }
            });

            const res = await fetch(`/api/admin/social/meta/facebook/${id}/test`, { method: 'POST' });

            if (res.ok) {
                Swal.fire('¡Enviado!', 'Revisa tu página de Facebook para ver la publicación.', 'success');
            } else {
                const data = await res.json().catch(() => null);
                Swal.fire('Error', data?.message || 'No se pudo enviar la prueba.', 'error');
            }
        } catch (error) {
            Swal.fire('Error', 'Error de conexión con el servidor.', 'error');
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[var(--color-card)] p-6 rounded-3xl border border-white/5 shadow-xl">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 shadow-inner">
                        <Facebook size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black italic uppercase tracking-tighter uppercase font-serif">Facebook Pages</h1>
                        <p className="text-sm text-[var(--color-text-secondary)]">Publicación automática en tus páginas de Facebook</p>
                    </div>
                </div>
                <div className="space-y-3">
                    <SocialOAuthConnect provider="facebook" />
                    <button type="button"
                    onClick={() => {
                        if (showForm) {
                            setEditingId(null);
                            setFormData({ name: 'Mi Página de Facebook', pageId: '', pageAccessToken: '' });
                        }
                        setShowForm(!showForm);
                    }}
                        className="text-sm text-zinc-300 underline-offset-4 hover:underline"
                    >
                        {showForm ? 'Cerrar configuración manual' : 'Configurar manualmente'}
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Main List */}
                <div className="lg:col-span-2 space-y-6">
                    {loading ? (
                        <div className="flex items-center justify-center p-20 bg-[var(--color-card)] rounded-3xl border border-white/5">
                            <div className="w-8 h-8 border-4 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
                        </div>
                    ) : accounts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center p-20 bg-[var(--color-card)] rounded-3xl border border-white/5 text-center">
                            <Facebook size={48} className="text-white/10 mb-4" />
                            <h3 className="text-lg font-bold text-white/40">No hay páginas conectadas</h3>
                            <p className="text-sm text-white/20 mt-2">Conecta una página de Facebook para empezar la automatización.</p>
                        </div>
                    ) : (
                        <div className="grid gap-4">
                            {accounts.map((account) => (
                                <div key={account.id} className="group bg-[var(--color-card)] p-6 rounded-3xl border border-white/5 hover:border-blue-500/30 transition-all shadow-lg flex items-center justify-between">
                                    <div className="flex items-center gap-4">
                                        <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center text-blue-400 font-bold">
                                            {account.name.charAt(0)}
                                        </div>
                                        <div>
                                            <h3 className="font-bold text-white uppercase tracking-tight">{account.name}</h3>
                                            <p className="text-xs text-[var(--color-text-secondary)] font-mono opacity-50">ID: {account.pageId}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest mr-4 ${account.isActive ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'}`}>
                                            <CheckCircle size={12} /> {account.isActive ? 'Activo' : 'Inactivo'}
                                        </div>
                                        <button
                                            onClick={() => handleToggle(account)}
                                            className={`p-3 rounded-xl transition-all shadow-lg ${account.isActive ? 'bg-green-500/10 text-green-500 hover:bg-green-500 hover:text-white' : 'bg-white/5 text-white/30 hover:bg-white/10'}`}
                                            title={account.isActive ? 'Desactivar' : 'Activar'}
                                        >
                                            <Power size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleEdit(account)}
                                            className="p-3 bg-amber-500/10 text-amber-500 rounded-xl hover:bg-amber-500 hover:text-white transition-all shadow-lg"
                                            title="Actualizar Token"
                                        >
                                            <Edit3 size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleTest(account.id)}
                                            className="p-3 bg-blue-500/10 text-blue-500 rounded-xl hover:bg-blue-500 hover:text-white transition-all shadow-lg"
                                            title="Enviar Prueba"
                                        >
                                            <Send size={18} />
                                        </button>
                                        <button
                                            onClick={() => handleDelete(account.id)}
                                            className="p-3 bg-red-500/10 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all opacity-0 group-hover:opacity-100 shadow-lg"
                                            title="Eliminar"
                                        >
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Sidebar Guide/Form */}
                <div className="space-y-6">
                    {showForm ? (
                        <div className="bg-[var(--color-card)] p-8 rounded-3xl border border-[var(--color-primary)]/20 shadow-2xl animate-in slide-in-from-right duration-300">
                            <h2 className="text-xl font-black italic uppercase tracking-tighter mb-6 flex items-center gap-2">
                                {editingId ? <Edit3 size={20} className="text-amber-500" /> : <Plus size={20} className="text-[var(--color-primary)]" />}
                                {editingId ? 'Actualizar Token de Página' : 'Nueva Página'}
                            </h2>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-[var(--color-text-secondary)] mb-2 ml-1">Nombre Descriptivo</label>
                                    <input
                                        type="text"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-4 text-sm focus:outline-none focus:border-[var(--color-primary)] transition-all font-bold"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-[var(--color-text-secondary)] mb-2 ml-1">Page ID</label>
                                    <input
                                        type="text"
                                        placeholder="ej: 123456789"
                                        value={formData.pageId}
                                        onChange={(e) => setFormData({ ...formData, pageId: e.target.value })}
                                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-4 text-sm focus:outline-none focus:border-[var(--color-primary)] transition-all font-mono"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-[var(--color-text-secondary)] mb-2 ml-1">
                                        {editingId ? 'Nuevo Page Access Token' : 'Page Access Token'}
                                    </label>
                                    <textarea
                                        placeholder="EAA..."
                                        value={formData.pageAccessToken}
                                        onChange={(e) => setFormData({ ...formData, pageAccessToken: e.target.value })}
                                        className="w-full bg-black/40 border border-white/10 rounded-2xl p-4 text-sm focus:outline-none focus:border-[var(--color-primary)] transition-all font-mono min-h-[120px]"
                                        required
                                    />
                                </div>
                                <button
                                    type="submit"
                                    className={`w-full py-4 text-white font-black uppercase text-xs tracking-widest rounded-2xl hover:scale-[1.02] transition-all shadow-xl mt-4 active:scale-95 ${editingId ? 'bg-amber-600 shadow-amber-600/20' : 'bg-[var(--color-primary)] shadow-[var(--color-primary)]/20'}`}
                                >
                                    {editingId ? 'Actualizar Token' : 'Guardar Configuración'}
                                </button>
                            </form>
                        </div>
                    ) : (
                        <div className="bg-blue-500/5 p-8 rounded-3xl border border-blue-500/10 space-y-4 shadow-xl">
                            <div className="w-12 h-12 rounded-2xl bg-blue-500/10 flex items-center justify-center text-blue-500 mb-4">
                                <Info size={24} />
                            </div>
                            <h2 className="text-xl font-black italic uppercase tracking-tighter text-blue-400">Guía de Configuración</h2>
                            <p className="text-sm text-[var(--color-text-secondary)] leading-relaxed">
                                Para actualizar el token de Facebook cuando expire, haz clic en el botón de edición <span className="text-amber-400 font-bold">amarillo</span> junto a tu página.
                            </p>
                            <ul className="space-y-4 mt-6">
                                <li className="flex gap-3 text-sm text-[var(--color-text-secondary)]">
                                    <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 font-black text-[10px]">1</div>
                                    <span>Crea una App de tipo <b>&quot;Negocios&quot;</b> en Meta for Developers.</span>
                                </li>
                                <li className="flex gap-3 text-sm text-[var(--color-text-secondary)]">
                                    <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 font-black text-[10px]">2</div>
                                    <span>Obtén el <b>Page ID</b> en la configuración de tu página.</span>
                                </li>
                                <li className="flex gap-3 text-sm text-[var(--color-text-secondary)]">
                                    <div className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 font-black text-[10px]">3</div>
                                    <span>Genera un <b>Page Access Token</b> con permisos <code>pages_manage_posts</code> y <code>pages_show_list</code> desde el Graph API Explorer.</span>
                                </li>
                            </ul>
                            <a
                                href="https://developers.facebook.com/tools/explorer/"
                                target="_blank"
                                className="inline-flex items-center gap-2 mt-6 text-xs font-black uppercase tracking-widest text-blue-400 hover:text-blue-300 transition-colors"
                            >
                                Meta Graph Explorer <ExternalLink size={14} />
                            </a>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
