import { useState } from 'react';
import Modal from '../ui/Modal';
import type { InventoryRecord } from '../../api/inventory';
import { adjustInventory } from '../../api/inventory';

interface Props {
  record: InventoryRecord | null;
  onClose: () => void;
  onDone: () => void;
}

export default function AdjustModal({ record, onClose, onDone }: Props) {
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('');
  const [performedBy, setPerformedBy] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!record) return null;

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await adjustInventory({
        part_id: record.part_id,
        location_id: record.location_id,
        quantity_change: parseInt(qty, 10),
        reason,
        performed_by: performedBy,
        version: record.version,
      });
      onDone();
    } catch (err: any) {
      setError(err.response?.data?.detail ?? 'An error occurred.');
    } finally {
      setLoading(false);
    }
  };

  const field =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none';

  return (
    <Modal open title="Adjust Inventory" onClose={onClose}>
      <p className="mb-4 text-sm text-gray-500">
        <span className="font-medium text-gray-900">{record.part_name}</span> at{' '}
        <span className="font-medium text-gray-900">{record.location_name}</span>
        &nbsp;— Current: <strong>{record.quantity}</strong>
      </p>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <form onSubmit={handle} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Quantity Change (positive to add, negative to remove)
          </label>
          <input
            className={field}
            type="number"
            required
            value={qty}
            onChange={(e) => setQty(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Reason
          </label>
          <input
            className={field}
            required
            placeholder="e.g. Cycle count correction"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Performed By
          </label>
          <input
            className={field}
            required
            placeholder="Your name"
            value={performedBy}
            onChange={(e) => setPerformedBy(e.target.value)}
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {loading ? 'Saving...' : 'Adjust'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
