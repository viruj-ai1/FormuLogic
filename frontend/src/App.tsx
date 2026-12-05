import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { ProductsPage } from './pages/ProductsPage';
import { ProductDetailPage } from './pages/ProductDetailPage';
import { ProjectFlowPage } from './pages/ProjectFlowPage';
import { api, type Product, type Project } from './api/client';

type FlowTab = 'flow' | 'qtpp' | 'params' | 'risk' | 'doe' | 'report';

function WorkspaceView({ initialTab, autoLoadProject = false }: { initialTab?: FlowTab; autoLoadProject?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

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
        onSelectProduct={(p) => {
          setSelectedProduct(p);
          setSelectedProject(null);
          try {
            localStorage.setItem('qbd_active_product_id', String(p.id));
            localStorage.removeItem('qbd_active_project_id');
          } catch {
            // ignore storage errors
          }
          setSearchParams({ productId: String(p.id) });
        }}
      />
    );
  }
  if (!selectedProject) {
    return (
      <div>
        <button
          type="button"
          onClick={() => {
            setSelectedProduct(null);
            setSelectedProject(null);
            setSearchParams({});
          }}
          className="mb-4 text-sm text-slate-600 hover:text-slate-900"
        >
          ← Back to Products
        </button>
        <ProductDetailPage
          product={selectedProduct}
          onSelectProject={(pr) => {
            setSelectedProject(pr);
            try {
              localStorage.setItem('qbd_active_product_id', String(selectedProduct.id));
              localStorage.setItem('qbd_active_project_id', String(pr.id));
            } catch {
              // ignore storage errors
            }
            setSearchParams({ productId: String(selectedProduct.id), projectId: String(pr.id) });
          }}
        />
      </div>
    );
  }
  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setSelectedProject(null);
          setSearchParams({ productId: String(selectedProduct.id) });
        }}
        className="mb-4 text-sm text-slate-600 hover:text-slate-900"
      >
        ← Back to {selectedProduct.name}
      </button>
      <ProjectFlowPage
        project={selectedProject}
        initialTab={initialTab}
        onProjectUpdated={(updated) => setSelectedProject(updated)}
      />
    </div>
  );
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
      {wakingUp && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 text-center text-xs text-amber-900">
          Server waking up, please wait...
        </div>
      )}
      <AppShell>
        <Routes>
          <Route path="/" element={<WorkspaceView />} />
          <Route path="/process-flow" element={<WorkspaceView initialTab="flow" autoLoadProject />} />
          <Route path="/qtpp-cqas" element={<WorkspaceView initialTab="qtpp" autoLoadProject />} />
          <Route path="/cmas-cpps" element={<WorkspaceView initialTab="params" autoLoadProject />} />
          <Route path="/risk" element={<WorkspaceView initialTab="risk" autoLoadProject />} />
          <Route path="/doe-studies" element={<WorkspaceView initialTab="doe" autoLoadProject />} />
          <Route path="/reports" element={<WorkspaceView initialTab="report" autoLoadProject />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
