import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import { moveInventory } from '../../api/inventory';
import { getLocations, type Location } from '../../api/locations';
import { getParts, type Part } from '../../api/parts';

interface Props {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}

export default function MoveModal({ open, onClose, onDone }: Props) {
  const [parts, setParts] = useState<Part[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [form, setForm] = useState({
    part_id: '',
    from_location_id: '',
    to_location_id: '',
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
    }
  }, [open]);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await moveInventory({
        ...form,
        quantity: parseInt(form.quantity, 10),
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
    <Modal open={open} title="Move Inventory" onClose={onClose}>
      {error && (
        <p className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}
      <form onSubmit={handle} className="space-y-4">
        <div>
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Part
          </label>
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
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              From Location
            </label>
            <select
              className={field}
              required
              value={form.from_location_id}
              onChange={(e) =>
                setForm({ ...form, from_location_id: e.target.value })
              }
            >
              <option value="">— Select —</option>
              {locations.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700">
              To Location
            </label>
            <select
              className={field}
              required
              value={form.to_location_id}
              onChange={(e) =>
                setForm({ ...form, to_location_id: e.target.value })
              }
            >
              <option value="">— Select —</option>
              {locations
                .filter((l) => l.id !== form.from_location_id)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
          </div>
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
          <label className="mb-1 block text-sm font-medium text-gray-700">
            Reason
          </label>
          <input
            className={field}
            required
            placeholder="e.g. Relocating stock to Warehouse B"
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
            {loading ? 'Moving...' : 'Move'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
