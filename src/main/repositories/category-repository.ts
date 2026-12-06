import type { Category, CategoryInput } from '../../shared/tasks';
import type { Db } from '../db/database';

export class CategoryRepository {
  constructor(private readonly db: Db) {}

  list(): Category[] {
    return this.db
      .prepare('SELECT id, name, color FROM categories ORDER BY name COLLATE NOCASE')
      .all() as Category[];
  }

  find(id: string): Category | undefined {
    return this.db.prepare('SELECT id, name, color FROM categories WHERE id = ?').get(id) as
      Category | undefined;
  }

  nameTaken(name: string, exceptId?: string): boolean {
    // Compared in JavaScript because SQLite's NOCASE only folds ASCII letters.
    const wanted = name.toLocaleLowerCase();
    return this.list().some(
      (category) => category.id !== exceptId && category.name.toLocaleLowerCase() === wanted,
    );
  }

  insert(id: string, input: CategoryInput, at: string) {
    this.db
      .prepare(
        'INSERT INTO categories (id, name, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      )
      .run(id, input.name, input.color, at, at);
  }

  update(id: string, input: CategoryInput, at: string) {
    this.db
      .prepare('UPDATE categories SET name = ?, color = ?, updated_at = ? WHERE id = ?')
      .run(input.name, input.color, at, id);
  }

  /** Tasks in the category are kept and become uncategorised. */
  delete(id: string): number {
    return this.db.prepare('DELETE FROM categories WHERE id = ?').run(id).changes;
  }
}
