import { Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  CATEGORY_COLORS,
  categoryInputSchema,
  type Category,
  type CategoryColor,
} from '../../../../shared/tasks';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Dialog } from '../../components/ui/Dialog';
import { Input, Select } from '../../components/ui/Field';
import { IconButton } from '../../components/ui/IconButton';
import { useTasks } from '../../stores/tasks';
import { useTaskView } from '../../stores/taskView';
import { COLOR_VALUES } from './labels';
import { CategoryDot } from './TaskMeta';

function CategoryForm({ category }: { category?: Category }) {
  const saveCategory = useTasks((state) => state.saveCategory);
  const [name, setName] = useState(category?.name ?? '');
  const [color, setColor] = useState<CategoryColor>(category?.color ?? 'violet');
  const [error, setError] = useState('');
  const changed = !category || name !== category.name || color !== category.color;
  const subject = category ? category.name : 'new category';

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const parsed = categoryInputSchema.safeParse({ name, color });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? 'Check this entry.');
    setError('');
    if ((await saveCategory(category?.id ?? null, parsed.data)) && !category) setName('');
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-1 flex-col gap-1">
      <div className="flex items-center gap-2">
        <span
          aria-hidden
          className="size-3 shrink-0 rounded-full"
          style={{ background: COLOR_VALUES[color] }}
        />
        <Input
          className="flex-1"
          aria-label={category ? `Name of ${subject}` : 'New category name'}
          placeholder="New category"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
        <Select
          aria-label={`Colour of ${subject}`}
          value={color}
          onChange={(event) => setColor(event.target.value as CategoryColor)}
          className="w-28 shrink-0 capitalize"
        >
          {CATEGORY_COLORS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </Select>
        <Button type="submit" variant={category ? 'secondary' : 'primary'} disabled={!changed}>
          {category ? 'Save' : 'Add'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="pl-5 text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

export function CategoryManager({ onClose }: { onClose: () => void }) {
  const categories = useTasks((state) => state.categories);
  const deleteCategory = useTasks((state) => state.deleteCategory);
  const [doomed, setDoomed] = useState<Category | null>(null);

  return (
    <>
      <Dialog label="Categories" onClose={onClose} className="max-w-lg">
        <div className="p-5">
          <h2 className="font-display text-base font-semibold">Categories</h2>
          <ul className="mt-4 flex max-h-72 flex-col gap-2 overflow-y-auto p-1">
            {categories.map((category) => (
              <li key={category.id} className="flex items-center gap-1">
                <CategoryForm category={category} />
                <IconButton
                  label={`Delete ${category.name}`}
                  icon={Trash2}
                  onClick={() => setDoomed(category)}
                />
              </li>
            ))}
            {categories.length === 0 && (
              <li className="flex items-center gap-2 text-[13px] text-muted">
                <CategoryDot category={{ id: '', name: '', color: 'slate' }} />
                No categories yet. Add one below.
              </li>
            )}
          </ul>
          <div className="mt-4 flex border-t border-line pt-4">
            <CategoryForm />
          </div>
          <div className="mt-5 flex justify-end">
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </Dialog>
      {doomed && (
        <ConfirmDialog
          title={`Delete “${doomed.name}”?`}
          message="Tasks in this category are kept and become uncategorised."
          confirmLabel="Delete category"
          destructive
          onCancel={() => setDoomed(null)}
          onConfirm={() => {
            setDoomed(null);
            void deleteCategory(doomed.id).then((deleted) => {
              // A filter on a category that no longer exists would hide every task.
              const { filters, setFilters } = useTaskView.getState();
              if (deleted && filters.category === doomed.id) setFilters({ category: 'any' });
            });
          }}
        />
      )}
    </>
  );
}
