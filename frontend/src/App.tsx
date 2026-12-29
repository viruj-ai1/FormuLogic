import { FactorResponseAnalysisPage } from './pages/FactorResponseAnalysisPage';
import { LoginPage } from './pages/LoginPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { useActiveProduct } from './hooks/useActiveProduct';

function RequireProduct({ children }: { children: React.ReactElement }) {
  const { productId } = useActiveProduct();
  if (!productId) {
    return <Navigate to="/" replace />;
  }
  return children;
}
import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AppShell } from './components/AppShell';
import { AnimatedBackground } from './components/AnimatedBackground';
import { Breadcrumbs } from './components/Breadcrumbs';
import { ProductsPage } from './pages/ProductsPage';
import { ProjectFlowPage } from './pages/ProjectFlowPage';
import { api, type Product, type Project } from './api/client';
import { EmptyState } from './components/ui';
import { Layers } from 'lucide-react';
import { ModalFooter, ModalHeader, ModalShell } from './components/ui/Modal';
import { toast } from 'sonner';

type FlowTab = 'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report';

function pickLastWorkedProject(projs: Project[], preferredId?: number): Project | null {
  if (projs.length === 0) return null;
  if (preferredId) {
    const match = projs.find((p) => p.id === preferredId);
    if (match) return match;
  }
  return [...projs].sort((a, b) => {
    const ta = new Date(a.updated_at || a.created_at).getTime() || 0;
    const tb = new Date(b.updated_at || b.created_at).getTime() || 0;
    return tb - ta;
  })[0];
}

function WorkspaceView({ initialTab, autoLoadProject = false }: { initialTab?: FlowTab; autoLoadProject?: boolean }) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [productProjects, setProductProjects] = useState<Project[]>([]);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const [loadingProject, setLoadingProject] = useState(false);
  const [showFirstProjModal, setShowFirstProjModal] = useState(false);
  const [firstProjForm, setFirstProjForm] = useState({
    name: '',
    development_stage: 'Process development',
    objective: '',
    owner: '',
  });

  const productIdParam = searchParams.get('productId');
  const projectIdParam = searchParams.get('projectId');

  useEffect(() => {
    if (!productIdParam) {
      setSelectedProduct(null);
      setSelectedProject(null);
      if (autoLoadProject) {
        api.listProducts().then(async (prods) => {
          if (prods.length > 0) {
            let storedProdId = 0;
            let storedProjId = 0;
            try {
              storedProdId = Number(localStorage.getItem('qbd_active_product_id') || 0);
              storedProjId = Number(localStorage.getItem('qbd_active_project_id') || 0);
            } catch {
              // ignore storage errors
            }
            const targetProd = prods.find((p) => p.id === storedProdId) ?? prods[0];
            setSelectedProduct(targetProd);
            const projs = await api.listProjects(targetProd.id);
            if (projs.length > 0) {
              const targetProj = projs.find((pr) => pr.id === storedProjId) ?? projs[0];
              setSelectedProject(targetProj);
              setSearchParams(
                { productId: String(targetProd.id), projectId: String(targetProj.id) },
                { replace: true }
              );
            } else {
              setSearchParams({ productId: String(targetProd.id) }, { replace: true });
            }
          }
        }).catch(() => {});
      }
      return;
    }

    const targetProductId = Number(productIdParam);
    if (!selectedProduct || selectedProduct.id !== targetProductId) {
      api.listProducts().then((prods) => {
        const match = prods.find((p) => p.id === targetProductId) ?? null;
        setSelectedProduct(match);
        if (!match) setSelectedProject(null);
      }).catch(() => {});
    }

    if (!projectIdParam) {
      setSelectedProject(null);
      return;
    }

    const targetProjectId = Number(projectIdParam);
    if (!selectedProject || selectedProject.id !== targetProjectId) {
      api.listProjects(targetProductId).then((projs) => {
        const match = projs.find((pr) => pr.id === targetProjectId) ?? null;
        setSelectedProject(match);
      }).catch(() => {});
    }
  }, [autoLoadProject, productIdParam, projectIdParam, selectedProduct, selectedProject, setSearchParams]);

  if (!selectedProduct) {
    return (
      <ProductsPage
        onSelectProduct={async (p) => {
          setSelectedProduct(p);
          setSelectedProject(null);
          try {
            localStorage.setItem('qbd_active_product_id', String(p.id));
            localStorage.removeItem('qbd_active_project_id');
          } catch {
            // ignore storage errors
          }
          setLoadingProject(true);
          try {
            const projs = await api.listProjects(p.id);
            setProductProjects(projs);
            const target = pickLastWorkedProject(projs);
            if (target) {
              setSelectedProject(target);
              try {
                localStorage.setItem('qbd_active_project_id', String(target.id));
              } catch {
                // ignore
              }
              navigate(`/process-flow?productId=${p.id}&projectId=${target.id}`);
            } else {
              navigate(`/process-flow?productId=${p.id}`);
            }
          } catch {
            navigate(`/process-flow?productId=${p.id}`);
          } finally {
            setLoadingProject(false);
          }
        }}
      />
    );
  }
  if (!selectedProject) {
    // Redirect old product route (/?productId=X) straight to /process-flow
    if (!loadingProject && productProjects.length > 0) {
      const target = pickLastWorkedProject(productProjects, Number(projectIdParam) || undefined);
      if (target) {
        return <Navigate to={`/process-flow?productId=${selectedProduct.id}&projectId=${target.id}`} replace />;
      }
    }

    const handleCreateFirstProject = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!firstProjForm.name.trim()) return;
      try {
        const created = await api.createProject(selectedProduct.id, firstProjForm);
        toast.success(`Created project "${created.name}"`);
        setFirstProjForm({ name: '', development_stage: 'Process development', objective: '', owner: '' });
        setShowFirstProjModal(false);
        setProductProjects([created]);
        setSelectedProject(created);
        try {
          localStorage.setItem('qbd_active_project_id', String(created.id));
        } catch {
          // ignore
        }
        navigate(`/process-flow?productId=${selectedProduct.id}&projectId=${created.id}`, { replace: true });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Failed to create project');
      }
    };

    return (
      <div>
        <Breadcrumbs
          items={[
            {
              label: 'Products',
              onClick: () => {
                setSelectedProduct(null);
                setSelectedProject(null);
                setSearchParams({});
              },
            },
            { label: selectedProduct.name },
          ]}
        />
        <EmptyState
          icon={<Layers className="w-5 h-5" />}
          title={`Create your first project for ${selectedProduct.name}`}
          description="Define its manufacturing process flow, CQAs, risk assessment, and DoE studies."
          actionLabel="Create your first project"
          onAction={() => setShowFirstProjModal(true)}
        />
        <ModalShell
          open={showFirstProjModal}
          onClose={() => setShowFirstProjModal(false)}
          labelledBy="first-project-title"
          size="md"
        >
          <ModalHeader
            title={`Create Project under ${selectedProduct.name}`}
            titleId="first-project-title"
          />
          <form onSubmit={handleCreateFirstProject} className="flex flex-col min-h-0">
            <div className="px-6 py-2 space-y-4 overflow-y-auto">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Project Name *
                </label>
                <input
                  required
                  value={firstProjForm.name}
                  onChange={(e) => setFirstProjForm({ ...firstProjForm, name: e.target.value })}
                  placeholder="e.g., Fosravuconazole API Development"
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Development Stage
                </label>
                <select
                  value={firstProjForm.development_stage}
                  onChange={(e) => setFirstProjForm({ ...firstProjForm, development_stage: e.target.value })}
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                >
                  <option>Route scouting</option>
                  <option>Process development</option>
                  <option>Process characterization</option>
                  <option>Scale-up / Tech transfer</option>
                  <option>Lifecycle management</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Development Objective
                </label>
                <input
                  value={firstProjForm.objective}
                  onChange={(e) => setFirstProjForm({ ...firstProjForm, objective: e.target.value })}
                  placeholder="e.g., Optimize synthesis process & establish design space"
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Development Owner (Assigned Scientist)
                </label>
                <input
                  value={firstProjForm.owner}
                  onChange={(e) => setFirstProjForm({ ...firstProjForm, owner: e.target.value })}
                  placeholder="e.g., Dr. A. Sharma"
                  className="w-full rounded-lg border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
                />
              </div>
            </div>
            <ModalFooter onCancel={() => setShowFirstProjModal(false)} submitLabel="Create Project" />
          </form>
        </ModalShell>
      </div>
    );
  }
  const TAB_LABELS: Record<FlowTab, string> = {
    flow: 'Process Flow',
    qtpp: 'DS-QTPP & CQAs',
    params: 'CMAs & CPPs',
    risk: 'Risk (FMEA)',
    doe: 'DoE Studies',
    report: 'Control & Report',
  };
  const currentTabLabel = initialTab ? TAB_LABELS[initialTab] : undefined;

  return (
    <div>
      <Breadcrumbs
        items={[
          {
            label: 'Products',
            onClick: () => {
              setSelectedProduct(null);
              setSelectedProject(null);
              setSearchParams({});
            },
          },
          {
            label: selectedProduct.name,
            onClick: () => {
              navigate(`/process-flow?productId=${selectedProduct.id}&projectId=${selectedProject.id}`);
            },
          },
          { label: currentTabLabel || 'Process Flow' },
        ]}
      />
      <ProjectFlowPage
        project={selectedProject}
        product={selectedProduct}
        projects={productProjects}
        initialTab={initialTab}
        onSelectProject={(pr) => {
          setSelectedProject(pr);
          try {
            localStorage.setItem('qbd_active_project_id', String(pr.id));
          } catch {
            // ignore
          }
          navigate(`/process-flow?productId=${selectedProduct.id}&projectId=${pr.id}`);
        }}
        onProjectCreated={(created) => {
          setProductProjects((prev) => [created, ...prev]);
          setSelectedProject(created);
          try {
            localStorage.setItem('qbd_active_project_id', String(created.id));
          } catch {
            // ignore
          }
          navigate(`/process-flow?productId=${selectedProduct.id}&projectId=${created.id}`);
        }}
        onProjectDeleted={(deletedId) => {
          setProductProjects((prev) => {
            const next = prev.filter((p) => p.id !== deletedId);
            const fallback = pickLastWorkedProject(next);
            setSelectedProject(fallback);
            if (fallback) {
              navigate(`/process-flow?productId=${selectedProduct.id}&projectId=${fallback.id}`);
            } else {
              navigate(`/process-flow?productId=${selectedProduct.id}`);
            }
            return next;
          });
        }}
        onProjectUpdated={(updated) => {
          setSelectedProject(updated);
          setProductProjects((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
        }}
      />
    </div>
  );
}

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export function App() {
  const [wakingUp, setWakingUp] = useState<boolean>(false);

  useEffect(() => {
    const timer = setTimeout(() => setWakingUp(true), 1500);
    const base = import.meta.env.VITE_API_URL ?? '';
    fetch(`${base}/health`)
      .catch(() => {})
      .finally(() => {
        clearTimeout(timer);
        setWakingUp(false);
      });
    return () => clearTimeout(timer);
  }, []);

  return (
    <BrowserRouter>
      <AnimatedBackground />
      <Toaster position="bottom-right" richColors closeButton />
      {wakingUp && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-900">
          Server waking up, please wait...
        </div>
      )}
      <AppShell>
        <ErrorBoundary>
          <Routes>
            <Route path="/studies/:studyId/factor-response-analysis" element={<RequireAuth><FactorResponseAnalysisPage /></RequireAuth>} />
            <Route path="/analysis" element={<RequireAuth><FactorResponseAnalysisPage /></RequireAuth>} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/" element={<RequireAuth><WorkspaceView /></RequireAuth>} />
            <Route path="/process-flow" element={<RequireAuth><RequireProduct><WorkspaceView initialTab="flow" autoLoadProject /></RequireProduct></RequireAuth>} />
            <Route path="/qtpp-cqas" element={<RequireAuth><RequireProduct><WorkspaceView initialTab="qtpp" autoLoadProject /></RequireProduct></RequireAuth>} />
            <Route path="/cmas-cpps" element={<RequireAuth><RequireProduct><WorkspaceView initialTab="params" autoLoadProject /></RequireProduct></RequireAuth>} />
            <Route path="/risk" element={<RequireAuth><RequireProduct><WorkspaceView initialTab="risk" autoLoadProject /></RequireProduct></RequireAuth>} />
            <Route path="/doe-studies" element={<RequireAuth><RequireProduct><WorkspaceView initialTab="doe" autoLoadProject /></RequireProduct></RequireAuth>} />
            <Route path="/reports" element={<RequireAuth><RequireProduct><WorkspaceView initialTab="report" autoLoadProject /></RequireProduct></RequireAuth>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ErrorBoundary>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
