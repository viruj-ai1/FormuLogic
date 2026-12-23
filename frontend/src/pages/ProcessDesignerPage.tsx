import { useCallback, useEffect, useState } from 'react';
import {
  ReactFlow,
  Background,
  Controls,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { apiFetch } from '../services/api';
import { api, type Product, type Project } from '../api/client';

interface ProcessNodeData {
  id: number;
  name: string;
  operation_type: string;
  sequence_order: number;
}

interface ProcessEdgeData {
  id?: number;
  source_uo_id: number;
  target_uo_id: number;
  edge_type: string;
  label: string;
}

export function ProcessDesignerPage({ projectId }: { projectId?: number }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [selectedProjectId, setSelectedProjectId] = useState<number>(projectId || 0);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [status, setStatus] = useState<string>('');

  // Load all products on mount
  useEffect(() => {
    api.listProducts().then((prods) => {
      setProducts(prods);
      if (prods.length === 0) return;
      let storedProdId = 0;
      try {
        storedProdId = Number(localStorage.getItem('qbd_active_product_id') || 0);
      } catch {
        storedProdId = 0;
      }
      const match = prods.find((p) => p.id === storedProdId);
      setSelectedProductId(match ? match.id : prods[0].id);
    }).catch(() => {});
  }, []);

  // Load projects whenever selectedProductId changes
  useEffect(() => {
    if (!selectedProductId) return;
    api.listProjects(selectedProductId).then((projs) => {
      setProjects(projs);
      if (projs.length === 0) {
        setSelectedProjectId(0);
        setNodes([]);
        setEdges([]);
        return;
      }
      let storedProjId = projectId || 0;
      if (!storedProjId) {
        try {
          storedProjId = Number(localStorage.getItem('qbd_active_project_id') || 0);
        } catch {
          storedProjId = 0;
        }
      }
      const match = projs.find((p) => p.id === storedProjId);
      setSelectedProjectId(match ? match.id : projs[0].id);
    }).catch(() => {});
  }, [selectedProductId, projectId, setNodes, setEdges]);

  // Load process graph whenever selectedProjectId changes
  useEffect(() => {
    if (!selectedProjectId) {
      setNodes([]);
      setEdges([]);
      return;
    }
    setStatus('');
    apiFetch<{ nodes: ProcessNodeData[]; edges: ProcessEdgeData[] }>(`/api/projects/${selectedProjectId}/process-graph`)
      .then((data) => {
        const sortedNodes = [...(data.nodes || [])].sort((a, b) => a.sequence_order - b.sequence_order);
        const rfNodes: Node[] = sortedNodes.map((n, idx) => ({
          id: String(n.id),
          position: { x: 80 + idx * 240, y: 110 + (idx % 2) * 80 },
          data: { label: `Stage ${n.sequence_order}: ${n.name} (${n.operation_type})` },
        }));
        let rfEdges: Edge[] = (data.edges || []).map((e, idx) => ({
          id: `e-${e.id ?? idx}`,
          source: String(e.source_uo_id),
          target: String(e.target_uo_id),
          label: e.label || e.edge_type,
        }));
        if (rfEdges.length === 0 && rfNodes.length > 1) {
          rfEdges = rfNodes.slice(0, -1).map((n, idx) => ({
            id: `e-auto-${idx}`,
            source: n.id,
            target: rfNodes[idx + 1].id,
            label: 'main stream',
          }));
        }
        setNodes(rfNodes);
        setEdges(rfEdges);
      })
      .catch(() => {});
  }, [selectedProjectId, setNodes, setEdges]);

  const onConnect = useCallback(
    (params: Connection) => setEdges((eds) => addEdge({ ...params, label: 'branch/recycle' }, eds)),
    [setEdges]
  );

  const handleSave = async () => {
    if (!selectedProjectId) return;
    const payloadEdges = edges.map((e) => ({
      source_uo_id: Number(e.source),
      target_uo_id: Number(e.target),
      edge_type: e.label === 'recycle' ? 'recycle' : 'normal',
      label: String(e.label || 'normal'),
    }));
    await apiFetch(`/api/projects/${selectedProjectId}/process-graph`, {
      method: 'PUT',
      body: JSON.stringify({ edges: payloadEdges }),
    });
    setStatus('Process graph saved.');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Process Flow Designer (React Flow — Branches & Recycles)</h2>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedProductId}
            onChange={(e) => {
              const pid = Number(e.target.value);
              setSelectedProductId(pid);
              try {
                localStorage.setItem('qbd_active_product_id', String(pid));
                localStorage.removeItem('qbd_active_project_id');
              } catch {
                // ignore
              }
            }}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)]"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select
            value={selectedProjectId}
            onChange={(e) => {
              const prId = Number(e.target.value);
              setSelectedProjectId(prId);
              try {
                localStorage.setItem('qbd_active_project_id', String(prId));
              } catch {
                // ignore
              }
            }}
            disabled={projects.length === 0}
            className="rounded-lg border border-[var(--border)] bg-[var(--surface-card)] px-3 py-1.5 text-sm font-medium text-[var(--text-secondary)] disabled:opacity-50"
          >
            {projects.length === 0 ? (
              <option value={0}>No projects</option>
            ) : (
              projects.map((pr) => (
                <option key={pr.id} value={pr.id}>
                  {pr.name}
                </option>
              ))
            )}
          </select>
          <button
            type="button"
            onClick={handleSave}
            disabled={!selectedProjectId}
            className="rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-sm font-medium text-white hover:bg-[var(--color-primary-hover)] disabled:opacity-50 cursor-pointer"
          >
            Save Graph
          </button>
        </div>
      </div>
      {status && <div className="text-sm text-emerald-700">{status}</div>}
      <div className="h-96 w-full rounded-xl border border-[var(--border)] bg-[var(--surface-card)] relative">
        {nodes.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-[var(--text-secondary)]">
            No unit operations found for the selected project. Add stages in the project&apos;s Process Flow tab first.
          </div>
        ) : (
          <ReactFlow
            nodes={nodes}
            edges={edges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            fitView
          >
            <Background />
            <Controls />
          </ReactFlow>
        )}
      </div>
    </div>
  );
}
