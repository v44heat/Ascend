import { randomUUID } from 'node:crypto';
import type { Category, CategoryInput } from '../../shared/tasks';
import { AppError } from '../errors';
import type { CategoryRepository } from '../repositories/category-repository';

export class CategoryService {
  constructor(
    private readonly repository: CategoryRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  list(): Category[] {
    return this.repository.list();
  }

  create(input: CategoryInput): Category {
    this.requireFreeName(input.name);
    const id = randomUUID();
    this.repository.insert(id, input, this.now().toISOString());
    return { id, ...input };
  }

  update(id: string, input: CategoryInput): Category {
    if (!this.repository.find(id)) throw this.missing();
    this.requireFreeName(input.name, id);
    this.repository.update(id, input, this.now().toISOString());
    return { id, ...input };
  }

  delete(id: string): null {
    if (this.repository.delete(id) === 0) throw this.missing();
    return null;
  }

  private requireFreeName(name: string, exceptId?: string) {
    if (this.repository.nameTaken(name, exceptId)) {
      throw new AppError('CONFLICT', `A category called “${name}” already exists.`);
    }
  }

  private missing() {
    return new AppError('NOT_FOUND', 'That category no longer exists.');
  }
}
