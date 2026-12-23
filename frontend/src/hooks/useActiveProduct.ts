import { useEffect, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { api } from '../api/client';

export interface ActiveProductState {
  productId: number | null;
  projectId: number | null;
  productName: string | null;
  isInsideProduct: boolean;
  hasProject: boolean;
}

export function useActiveProduct(): ActiveProductState {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const [productName, setProductName] = useState<string | null>(null);

  const paramProdId = Number(searchParams.get('productId') || 0);
  const paramProjId = Number(searchParams.get('projectId') || 0);

  let storedProdId = 0;
  let storedProjId = 0;
  try {
    storedProdId = Number(localStorage.getItem('qbd_active_product_id') || 0);
    storedProjId = Number(localStorage.getItem('qbd_active_project_id') || 0);
  } catch {
    // ignore storage errors
  }

  const productId = paramProdId || storedProdId || null;
  const projectId = paramProjId || storedProjId || null;
  const hasProject = Boolean(projectId);
  const isInsideProduct = Boolean(productId) && location.pathname !== '/';

  useEffect(() => {
    if (!productId) {
      setProductName(null);
      return;
    }
    let cancelled = false;
    api
      .getProduct(productId)
      .then((p) => {
        if (!cancelled) setProductName(p.name);
      })
      .catch(() => {
        if (!cancelled) setProductName(null);
      });
    return () => {
      cancelled = true;
    };
  }, [productId]);

  return { productId, projectId, productName, isInsideProduct, hasProject };
}
