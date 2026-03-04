import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import { adjustInventory } from '../../api/inventory';
import { getLocations, type Location } from '../../api/locations';
import { getParts, type Part } from '../../api/parts';

interface Props {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}

export default function AddStockModal({ open, onClose, onDone }: Props) {
  const [parts, setParts] = useState<Part[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [form, setForm] = useState({
    part_id: '',
    location_id: '',
    quantity: '',
    reason: '',
    performed_by: '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      getParts().then(setParts);
      getLocations().then(setLocations);
      setForm({ part_id: '', location_id: '', quantity: '', reason: '', performed_by: '' });
      setError('');
    }
  }, [open]);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await adjustInventory({
        part_id: form.part_id,
        location_id: form.location_id,
        quantity_change: parseInt(form.quantity, 10),
        reason: form.reason,
        performed_by: form.performed_by,
        version: 1,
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
    <Modal open={open} title="Add Stock" onClose={onClose}>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>
      )}
      <form onSubmit={handle} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Part</label>
          <select
            className={field}
            required
            value={form.part_id}
            onChange={(e) => setForm({ ...form, part_id: e.target.value })}
          >
            <option value="">— Select Part —</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.part_number} — {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Location</label>
          <select
            className={field}
            required
            value={form.location_id}
            onChange={(e) => setForm({ ...form, location_id: e.target.value })}
          >
            <option value="">— Select Location —</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Quantity
          </label>
          <input
            className={field}
            type="number"
            min="1"
            required
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">Reason</label>
          <input
            className={field}
            required
            placeholder="e.g. Initial stock count"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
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
            value={form.performed_by}
            onChange={(e) => setForm({ ...form, performed_by: e.target.value })}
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
            {loading ? 'Adding...' : 'Add Stock'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
