import { useEffect, useState } from 'react';
import { apiFetch } from '../services/api';

interface KbReviewRule {
  rule_id: string;
  rejected: number;
  edited: number;
  total_flagged: number;
  comments: string[];
}

export function KbReviewPage() {
  const [rules, setRules] = useState<KbReviewRule[]>([]);

  useEffect(() => {
    apiFetch<{ rules: KbReviewRule[] }>('/api/qbd/kb-review')
      .then((res) => setRules(res.rules || []))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Knowledge Base Rule Review</h2>
      <p className="text-sm text-[var(--text-secondary)]">
        Rules most often rejected or edited by chemists, for qualified review and versioning.
      </p>
      <div className="rounded border border-[var(--border)] bg-[var(--surface-card)] p-4">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b text-[var(--text-secondary)]">
              <th className="py-2">Rule ID</th><th>Rejected</th><th>Edited</th><th>Total Flagged</th><th>Comments</th>
            </tr>
          </thead>
          <tbody>
            {rules.length === 0 && (
              <tr><td colSpan={5} className="py-4 text-center text-[var(--text-secondary)]">No flagged rules yet.</td></tr>
            )}
            {rules.map((r) => (
              <tr key={r.rule_id} className="border-b">
                <td className="py-2 font-medium">{r.rule_id}</td>
                <td className="py-2">{r.rejected}</td>
                <td className="py-2">{r.edited}</td>
                <td className="py-2">{r.total_flagged}</td>
                <td className="py-2 text-xs text-[var(--text-secondary)]">{r.comments.join('; ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
