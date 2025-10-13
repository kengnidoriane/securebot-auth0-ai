import { UserRole } from '../../services/auth0Service.js';

export interface AuthorizationContext {
  userId: string;
  userRole: UserRole;
  permissions: string[];
}

export interface BaseRepository<T> {
  findById(id: string, context: AuthorizationContext): Promise<T | null>;
  findMany(filters: any, context: AuthorizationContext): Promise<T[]>;
  create(data: Partial<T>, context: AuthorizationContext): Promise<T>;
  update(id: string, data: Partial<T>, context: AuthorizationContext): Promise<T>;
  delete(id: string, context: AuthorizationContext): Promise<boolean>;
}

export abstract class BaseRepositoryImpl<T> implements BaseRepository<T> {
  protected abstract checkReadPermission(item: T, context: AuthorizationContext): boolean;
  protected abstract checkWritePermission(item: T | null, context: AuthorizationContext): boolean;
  protected abstract checkDeletePermission(item: T, context: AuthorizationContext): boolean;
  
  protected filterByAuthorization(items: T[], context: AuthorizationContext): T[] {
    return items.filter(item => this.checkReadPermission(item, context));
  }

  protected validateWriteAccess(item: T | null, context: AuthorizationContext): void {
    if (!this.checkWritePermission(item, context)) {
      throw new Error('Insufficient permissions for write operation');
    }
  }

  protected validateDeleteAccess(item: T, context: AuthorizationContext): void {
    if (!this.checkDeletePermission(item, context)) {
      throw new Error('Insufficient permissions for delete operation');
    }
  }

  abstract findById(id: string, context: AuthorizationContext): Promise<T | null>;
  abstract findMany(filters: any, context: AuthorizationContext): Promise<T[]>;
  abstract create(data: Partial<T>, context: AuthorizationContext): Promise<T>;
  abstract update(id: string, data: Partial<T>, context: AuthorizationContext): Promise<T>;
  abstract delete(id: string, context: AuthorizationContext): Promise<boolean>;
}