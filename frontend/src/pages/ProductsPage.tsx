import React, { useEffect, useState } from 'react';
import { Plus, Trash2, FlaskConical, FolderKanban, ArrowRight, AlertTriangle } from 'lucide-react';
import { api, type Product } from '../api/client';

interface ProductsPageProps {
  onSelectProduct: (product: Product) => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({ onSelectProduct }) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    name: '',
    api_name: '',
    therapeutic_area: '',
    description: '',
  });

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setProducts(await api.listProducts());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.api_name.trim()) return;
    await api.createProduct(form);
    setForm({ name: '', api_name: '', therapeutic_area: '', description: '' });
    setShowModal(false);
    load();
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!confirm('Delete this product and all its projects?')) return;
    await api.deleteProduct(id);
    load();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">API Products</h1>
          <p className="text-sm text-slate-600 mt-1">
            Step 1: Create a Drug Substance / API product to organize all development projects and process data.
          </p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 shadow-sm transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Product
        </button>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500 py-12 text-center">Loading products...</div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/70 p-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3 text-left">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-semibold text-rose-900">Unable to load API products</div>
              <p className="text-xs text-rose-800/90 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={load}
            className="btn-press px-4 py-2 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : products.length === 0 ? (
        <div className="bg-white rounded-xl border border-dashed border-slate-300 p-12 text-center">
          <FlaskConical className="w-10 h-10 text-slate-400 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-900">No API products yet</h3>
          <p className="text-sm text-slate-500 mt-1 mb-4">
            Create your first product (e.g., Fosravuconazole) to start building development projects.
          </p>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Create Product
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-step-in">
          {products.map((p) => (
            <div
              key={p.id}
              onClick={() => onSelectProduct(p)}
              className="card-surface card-interactive p-5 hover:border-indigo-300 cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                      <FlaskConical className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900 group-hover:text-indigo-600 transition-colors">
                        {p.name}
                      </h3>
                      <p className="text-xs font-medium text-indigo-600 mt-0.5">
                        API: {p.api_name}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => handleDelete(e, p.id)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                    title="Delete product"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                {p.therapeutic_area && (
                  <span className="inline-block mt-3 text-xs px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 font-medium border border-indigo-200/60">
                    {p.therapeutic_area}
                  </span>
                )}
                {p.description && (
                  <p className="text-sm text-slate-600 mt-3 line-clamp-2 leading-relaxed">{p.description}</p>
                )}
              </div>
              <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-700 tabular-nums">
                  <FolderKanban className="w-3.5 h-3.5 text-slate-400" />
                  {p.project_count} {p.project_count === 1 ? 'Project' : 'Projects'}
                </span>
                <span className="inline-flex items-center gap-1 text-indigo-600 font-medium group-hover:translate-x-0.5 transition-transform">
                  Open <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-4">Create API Product</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Product Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Fosravuconazole"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  API / Drug Substance Name *
                </label>
                <input
                  required
                  value={form.api_name}
                  onChange={(e) => setForm({ ...form, api_name: e.target.value })}
                  placeholder="e.g., Fosravuconazole L-lysine ethanolate"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Therapeutic Area
                </label>
                <input
                  value={form.therapeutic_area}
                  onChange={(e) => setForm({ ...form, therapeutic_area: e.target.value })}
                  placeholder="e.g., Antifungal"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief overview of the drug substance..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer"
                >
                  Create Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
