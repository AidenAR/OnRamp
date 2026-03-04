import { useEffect, useState } from 'react';
import { getParts, createPart, updatePart, deletePart, type Part } from '../api/parts';
import Modal from '../components/ui/Modal';
import PartForm from '../components/parts/PartForm';

export default function PartsPage() {
  const [parts, setParts] = useState<Part[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Part | null>(null);

  const load = () => getParts(search || undefined).then(setParts);

  useEffect(() => {
    load();
  }, [search]);

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Parts</h1>
        <button
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer"
        >
          + Add Part
        </button>
      </div>

      <input
        type="text"
        placeholder="Search by part number or name..."
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className="mb-4 w-full max-w-sm rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none"
      />

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              <th className="px-4 py-3 font-medium text-gray-600">Part Number</th>
              <th className="px-4 py-3 font-medium text-gray-600">Name</th>
              <th className="px-4 py-3 font-medium text-gray-600">Category</th>
              <th className="px-4 py-3 font-medium text-gray-600">Description</th>
              <th className="px-4 py-3 font-medium text-gray-600 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {parts.map((p) => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono font-medium text-gray-900">
                  {p.part_number}
                </td>
                <td className="px-4 py-3 text-gray-700">{p.name}</td>
                <td className="px-4 py-3 text-gray-500">{p.category ?? '—'}</td>
                <td className="px-4 py-3 text-gray-500 max-w-xs truncate">
                  {p.description ?? '—'}
                </td>
                <td className="px-4 py-3 text-right space-x-2">
                  <button
                    onClick={() => {
                      setEditing(p);
                      setShowForm(true);
                    }}
                    className="text-blue-600 hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    onClick={async () => {
                      if (confirm(`Deactivate part ${p.part_number}?`)) {
                        await deletePart(p.id);
                        load();
                      }
                    }}
                    className="text-red-600 hover:underline cursor-pointer"
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
            {parts.length === 0 && (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                  No parts found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        open={showForm}
        onClose={() => setShowForm(false)}
        title={editing ? 'Edit Part' : 'New Part'}
      >
        <PartForm
          initial={editing ?? undefined}
          onCancel={() => setShowForm(false)}
          onSubmit={async (data) => {
            if (editing) {
              await updatePart(editing.id, data);
            } else {
              await createPart(data);
            }
            setShowForm(false);
            load();
          }}
        />
      </Modal>
    </div>
  );
}
