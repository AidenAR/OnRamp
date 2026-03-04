import { useEffect, useState } from 'react';
import { getTransactions, type Transaction } from '../api/inventory';

const TYPE_COLORS: Record<string, string> = {
  ADD: 'bg-green-100 text-green-800',
  REMOVE: 'bg-red-100 text-red-800',
  ADJUST: 'bg-yellow-100 text-yellow-800',
  MOVE: 'bg-blue-100 text-blue-800',
};

export default function TransactionsPage() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [typeFilter, setTypeFilter] = useState('');

  const load = () =>
    getTransactions({
      transaction_type: typeFilter || undefined,
    }).then(setTransactions);

  useEffect(() => {
    load();
  }, [typeFilter]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Audit Log</h1>
      </div>

      <div className="mb-4">
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 outline-none"
        >
          <option value="">All Types</option>
          <option value="ADD">Add</option>
          <option value="REMOVE">Remove</option>
          <option value="ADJUST">Adjust</option>
          <option value="MOVE">Move</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600">Timestamp</th>
              <th className="px-4 py-3 font-medium text-gray-600">Type</th>
              <th className="px-4 py-3 font-medium text-gray-600">Part</th>
              <th className="px-4 py-3 font-medium text-gray-600">From</th>
              <th className="px-4 py-3 font-medium text-gray-600">To</th>
              <th className="px-4 py-3 font-medium text-gray-600 text-right">Qty</th>
              <th className="px-4 py-3 font-medium text-gray-600">Reason</th>
              <th className="px-4 py-3 font-medium text-gray-600">By</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {transactions.map((t) => (
              <tr key={t.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 text-gray-500 whitespace-nowrap">
                  {new Date(t.created_at).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${TYPE_COLORS[t.transaction_type] ?? ''}`}
                  >
                    {t.transaction_type}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-gray-900">
                  {t.part_number ?? t.part_id.slice(0, 8)}
                </td>
                <td className="px-4 py-3 text-gray-500">
                  {t.from_location_name ?? '—'}
                </td>
                <td className="px-4 py-3 text-gray-500">
                  {t.to_location_name ?? '—'}
                </td>
                <td className="px-4 py-3 text-right font-medium text-gray-900">
                  {t.quantity > 0 ? `+${t.quantity}` : t.quantity}
                </td>
                <td className="px-4 py-3 text-gray-600 max-w-xs truncate">
                  {t.reason ?? '—'}
                </td>
                <td className="px-4 py-3 text-gray-500">{t.performed_by ?? '—'}</td>
              </tr>
            ))}
            {transactions.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-gray-400">
                  No transactions found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
