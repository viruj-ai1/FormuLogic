import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, FlaskConical, FolderKanban, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { api, type Product, type ProductDeleteSummary } from '../api/client';
import { CardGridSkeleton, EmptyState, ErrorBanner } from '../components/ui';
import { ModalFooter, ModalHeader, ModalShell } from '../components/ui/Modal';
import { useNavigate } from 'react-router-dom';
import { GuideButton } from '../guides/GuideButton';

interface ProductsPageProps {
  onSelectProduct: (product: Product) => void;
}

export const ProductsPage: React.FC<ProductsPageProps> = ({ onSelectProduct }) => {
  const navigate = useNavigate();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [deleteMode, setDeleteMode] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleteSummary, setDeleteSummary] = useState<ProductDeleteSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [confirmName, setConfirmName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const cancelDeleteBtnRef = useRef<HTMLButtonElement | null>(null);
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
    return () => {
      setDeleteMode(false);
    };
  }, []);

  useEffect(() => {
    if (!deleteMode || deleteTarget) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDeleteMode(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [deleteMode, deleteTarget]);

  const openDeleteDialog = async (product: Product) => {
    setDeleteTarget(product);
    setDeleteSummary(null);
    setSummaryError(null);
    setConfirmName('');
    setSummaryLoading(true);
    setTimeout(() => cancelDeleteBtnRef.current?.focus(), 0);
    try {
      const summary = await api.getProductDeleteSummary(product.id);
      setDeleteSummary(summary);
    } catch (err) {
      setSummaryError(err instanceof Error ? err.message : 'Failed to load deletion details');
    } finally {
      setSummaryLoading(false);
    }
  };

  const closeDeleteDialog = () => {
    if (deleting) return;
    setDeleteTarget(null);
    setDeleteSummary(null);
    setSummaryError(null);
    setConfirmName('');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.api_name.trim()) return;
    try {
      await api.createProduct(form);
      toast.success(`Created product "${form.name.trim()}"`);
      setForm({ name: '', api_name: '', therapeutic_area: '', description: '' });
      setShowModal(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create product');
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteProduct(deleteTarget.id);
      toast.success(`Deleted product "${deleteTarget.name}"`);
      setDeleteTarget(null);
      setDeleteSummary(null);
      setSummaryError(null);
      setConfirmName('');
      setDeleteMode(false);
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete product');
    } finally {
      setDeleting(false);
    }
  };

  const projectCountForConfirm = deleteSummary?.projects ?? deleteTarget?.project_count ?? 0;
  const requiresNameConfirm = projectCountForConfirm > 0;
  const isConfirmReady =
    Boolean(deleteTarget) &&
    !summaryLoading &&
    !summaryError &&
    deleteSummary !== null &&
    (!requiresNameConfirm || confirmName.trim() === deleteTarget?.name);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-[var(--text-primary)]">API Products</h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            Step 1: Create a Drug Substance / API product to organize all development projects and process data.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <GuideButton guideId="dashboard" ariaLabel="Open Dashboard guide" />
          <button
            type="button"
            aria-pressed={deleteMode}
            onClick={() => setDeleteMode((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
              deleteMode
                ? 'border-[#B42318] bg-red-50 text-[#B42318] hover:bg-red-100'
                : 'border-[var(--border)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:text-[#B42318] hover:border-[#B42318]'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            {deleteMode ? 'Done' : 'Delete product'}
          </button>
          <button
            type="button"
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--color-primary)] text-white text-sm font-medium hover:bg-[var(--color-primary-hover)] shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Product
          </button>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem('auth_token');
              navigate('/login');
            }}
            className="inline-flex items-center px-3.5 py-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-card)] text-sm font-medium text-[var(--text-secondary)] hover:text-rose-600 hover:border-rose-300 transition-colors cursor-pointer"
          >
            Logout
          </button>
        </div>
      </div>

      {deleteMode && (
        <div
          role="status"
          className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50/80 px-4 py-2.5 text-sm text-[#B42318]"
        >
          <Trash2 className="w-4 h-4 shrink-0" />
          <span>Delete mode is on. Select the trash icon on a product to remove it.</span>
        </div>
      )}

      {loading ? (
        <CardGridSkeleton count={3} />
      ) : error ? (
        <ErrorBanner message={`Unable to load API products: ${error}`} onRetry={load} />
      ) : products.length === 0 ? (
        <EmptyState
          icon={<FlaskConical className="w-5 h-5" />}
          title="No API products yet"
          description="Create your first product (e.g., Fosravuconazole) to start building development projects."
          actionLabel="Create Product"
          onAction={() => setShowModal(true)}
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-step-in">
          {products.map((p) => (
            <div
              key={p.id}
              onClick={deleteMode ? undefined : () => onSelectProduct(p)}
              aria-disabled={deleteMode || undefined}
              className={`card-surface p-5 flex flex-col justify-between transition-colors ${
                deleteMode
                  ? 'border-2 border-dashed border-red-300 cursor-default'
                  : 'card-interactive hover:border-[var(--color-primary-border)] cursor-pointer group'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-lg bg-[var(--color-primary-soft)] border border-[var(--color-primary-border)] text-[var(--color-primary)] flex items-center justify-center shrink-0 mt-0.5">
                      <FlaskConical className="w-4 h-4" />
                    </div>
                    <div>
                      <h3
                        className={`font-semibold text-[var(--text-primary)] transition-colors ${
                          deleteMode ? '' : 'group-hover:text-[var(--color-primary)]'
                        }`}
                      >
                        {p.name}
                      </h3>
                      <p className="text-xs font-medium text-[var(--color-primary)] mt-0.5">
                        API: {p.api_name}
                      </p>
                    </div>
                  </div>
                  {deleteMode && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDeleteDialog(p);
                      }}
                      className="p-1.5 rounded-md text-[#B42318] bg-red-50 hover:bg-red-100 transition-colors cursor-pointer shrink-0"
                      title={`Delete ${p.name}`}
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                {p.therapeutic_area && (
                  <span className="inline-block mt-3 text-xs px-2.5 py-0.5 rounded-full bg-[var(--color-primary-soft)] text-[var(--color-primary)] font-medium border border-[var(--color-primary-border)]">
                    {p.therapeutic_area}
                  </span>
                )}
                {p.description && (
                  <p className="text-sm text-[var(--text-secondary)] mt-3 line-clamp-2 leading-relaxed">{p.description}</p>
                )}
              </div>
              <div className="mt-5 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs text-[var(--text-secondary)]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-secondary)] tabular-nums">
                  <FolderKanban className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                  {p.project_count} {p.project_count === 1 ? 'Project' : 'Projects'}
                </span>
                <span
                  aria-disabled={deleteMode || undefined}
                  className={`inline-flex items-center gap-1 font-medium ${
                    deleteMode
                      ? 'text-[var(--text-muted)] opacity-50 pointer-events-none'
                      : 'text-[var(--color-primary)] group-hover:translate-x-0.5 transition-transform'
                  }`}
                >
                  Open <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalShell
        open={showModal}
        onClose={() => setShowModal(false)}
        labelledBy="create-product-title"
        size="sm"
      >
        <ModalHeader title="Create API Product" titleId="create-product-title" />
        <form onSubmit={handleCreate} className="flex flex-col min-h-0">
          <div className="px-6 py-2 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Product Name *
                </label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g., Fosravuconazole"
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  API / Drug Substance Name *
                </label>
                <input
                  required
                  value={form.api_name}
                  onChange={(e) => setForm({ ...form, api_name: e.target.value })}
                  placeholder="e.g., Fosravuconazole L-lysine ethanolate"
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Therapeutic Area
                </label>
                <input
                  value={form.therapeutic_area}
                  onChange={(e) => setForm({ ...form, therapeutic_area: e.target.value })}
                  placeholder="e.g., Antifungal"
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief overview of the drug substance..."
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
          </div>
          <ModalFooter onCancel={() => setShowModal(false)} submitLabel="Create Product" />
        </form>
      </ModalShell>
      <ModalShell
        open={Boolean(deleteTarget)}
        onClose={closeDeleteDialog}
        labelledBy="delete-product-title"
        size="sm"
      >
        <ModalHeader
          title={`Delete ${deleteTarget?.name ?? 'product'}?`}
          titleId="delete-product-title"
        />
        <div className="px-6 py-2 space-y-4 text-sm text-[var(--text-secondary)]">
          <p>
            This permanently deletes <span className="font-semibold text-[var(--text-primary)]">{deleteTarget?.name}</span> and all associated data. This action cannot be undone.
          </p>
          {summaryLoading ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-3 text-xs text-[var(--text-secondary)]">
              Loading associated counts…
            </div>
          ) : summaryError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-[#B42318]">
              {summaryError}
            </div>
          ) : deleteSummary ? (
            <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] px-3.5 py-3 space-y-1 text-xs">
              <div className="flex items-center justify-between">
                <span>Development projects</span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">{deleteSummary.projects}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>DoE studies</span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">{deleteSummary.studies}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Data records (QTPP, CQAs, stages, parameters, runs, analyses)</span>
                <span className="font-semibold text-[var(--text-primary)] tabular-nums">{deleteSummary.data_records}</span>
              </div>
            </div>
          ) : null}

          {requiresNameConfirm && (
            <div>
              <label
                htmlFor="confirm-delete-product-name"
                className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Type <span className="font-semibold text-[var(--text-primary)]">{deleteTarget?.name}</span> to confirm deletion
              </label>
              <input
                id="confirm-delete-product-name"
                type="text"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={deleteTarget?.name}
                disabled={deleting}
                autoComplete="off"
                className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-red-500"
              />
            </div>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 px-6 pb-6 pt-4 shrink-0">
          <button
            ref={cancelDeleteBtnRef}
            type="button"
            onClick={closeDeleteDialog}
            disabled={deleting}
            className="px-4 py-2 rounded-lg text-sm font-medium text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] disabled:opacity-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={!isConfirmReady || deleting}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </ModalShell>
    </div>
  );
};
