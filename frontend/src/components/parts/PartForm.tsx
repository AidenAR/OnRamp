import { useState } from 'react';
import type { Part, PartCreate } from '../../api/parts';

interface Props {
  initial?: Part;
  onSubmit: (data: PartCreate) => Promise<void>;
  onCancel: () => void;
}

export default function PartForm({ initial, onSubmit, onCancel }: Props) {
  const [form, setForm] = useState({
    part_number: initial?.part_number ?? '',
    name: initial?.name ?? '',
    description: initial?.description ?? '',
    category: initial?.category ?? '',
  });
  const [loading, setLoading] = useState(false);

  const handle = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      await onSubmit({
        ...form,
        description: form.description || undefined,
        category: form.category || undefined,
      });
    } finally {
      setLoading(false);
    }
  };

  const field =
    'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none';

  return (
    <form onSubmit={handle} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Part Number
        </label>
        <input
          className={field}
          required
          disabled={!!initial}
          value={form.part_number}
          onChange={(e) => setForm({ ...form, part_number: e.target.value })}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Name
        </label>
        <input
          className={field}
          required
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Description
        </label>
        <textarea
          className={field}
          rows={2}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
        />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium text-gray-700">
          Category
        </label>
        <input
          className={field}
          value={form.category}
          onChange={(e) => setForm({ ...form, category: e.target.value })}
        />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <button
          type="button"
          onClick={onCancel}
          className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={loading}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
        >
          {loading ? 'Saving...' : initial ? 'Update' : 'Create'}
        </button>
      </div>
    </form>
  );
}
