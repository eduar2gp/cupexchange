import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { ProductsService } from '../../../core/services/products.service';
import { Product } from '../../../model/product.model';
import { Provider } from '../../../model/provider.model';
import { Role } from '../../../model/roles.enum';
import { User } from '../../../model/user.model';
import { ProductListComponent } from './products-list.component';

describe('ProductListComponent', () => {
  let fixture: ComponentFixture<ProductListComponent>;
  const product: Product = { id: 1, providerId: 7, name: 'Coffee', description: 'Beans', stockQuantity: 3 };
  const otherProduct: Product = { ...product, id: 2, providerId: 8, name: 'Tea' };
  let user: ReturnType<typeof signal<User | null>>;
  let productsService: { getProductsByProvider: ReturnType<typeof vi.fn>; deleteProduct: ReturnType<typeof vi.fn> };
  let provider$: BehaviorSubject<Provider | null>;
  let dataService: { currentProvider: BehaviorSubject<Provider | null>; updateProduct: ReturnType<typeof vi.fn> };
  let router: { navigate: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    user = signal({ roles: [Role.Provider], providerId: '7' } as User);
    productsService = {
      getProductsByProvider: vi.fn(() => of({ content: [product, otherProduct], page: { size: 12, number: 0, totalElements: 2, totalPages: 1 } })),
      deleteProduct: vi.fn(() => of(void 0))
    };
    provider$ = new BehaviorSubject<Provider | null>({ id: 7 } as Provider);
    dataService = { currentProvider: provider$, updateProduct: vi.fn() };
    router = { navigate: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [ProductListComponent],
      providers: [
        { provide: ProductsService, useValue: productsService },
        { provide: AuthService, useValue: { currentUser$: user } },
        { provide: DataService, useValue: dataService },
        { provide: Router, useValue: router }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(ProductListComponent);
    fixture.detectChanges();
  });

  it('switches between grid and list views', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.product-grid')?.classList.contains('list-mode')).toBe(false);
    (element.querySelector('[aria-label="List view"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element.querySelector('.product-grid')?.classList.contains('list-mode')).toBe(true);
    expect(element.querySelector('[aria-label="List view"]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('navigates to add and edit products', () => {
    const element = fixture.nativeElement as HTMLElement;
    const addButton = Array.from(element.querySelectorAll('button')).find(button => button.textContent?.includes('Add New Product'));
    addButton?.click();
    expect(router.navigate).toHaveBeenCalledWith(['/add-product']);
    (element.querySelector('[aria-label="Edit Coffee"]') as HTMLButtonElement).click();
    expect(dataService.updateProduct).toHaveBeenCalledWith(product);
    expect(router.navigate).toHaveBeenCalledWith(['/edit-product']);
  });

  it('deletes a product and reloads the list', () => {
    (fixture.nativeElement.querySelector('[aria-label="Delete Coffee"]') as HTMLButtonElement).click();
    expect(productsService.deleteProduct).toHaveBeenCalledWith(1);
    expect(productsService.getProductsByProvider).toHaveBeenCalledTimes(2);
    expect(productsService.getProductsByProvider).toHaveBeenLastCalledWith(7, 0, 12);
  });

  it('restricts product actions to the provider’s products and allows administrators', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('[aria-label="Edit Coffee"]')).toBeTruthy();
    expect(element.querySelector('[aria-label="Edit Tea"]')).toBeNull();
    user.set({ roles: [Role.Admin] } as User);
    fixture.detectChanges();
    expect(element.querySelector('[aria-label="Edit Tea"]')).toBeTruthy();
  });

  it('shows deletion failures without removing the products', () => {
    productsService.deleteProduct.mockReturnValue(throwError(() => new Error('Failed')));
    (fixture.nativeElement.querySelector('[aria-label="Delete Coffee"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Unable to delete Coffee');
    expect(fixture.componentInstance.products()).toHaveLength(2);
  });

  it('loads the selected provider and changes pages', () => {
    expect(productsService.getProductsByProvider).toHaveBeenCalledWith(7, 0, 12);
    fixture.componentInstance.onPageChange({ pageIndex: 1, pageSize: 24, length: 30 });
    expect(productsService.getProductsByProvider).toHaveBeenLastCalledWith(7, 1, 24);
    provider$.next({ id: 24 } as Provider);
    expect(productsService.getProductsByProvider).toHaveBeenLastCalledWith(24, 0, 24);
  });

  it('waits for a provider and clears products when the provider is removed', () => {
    provider$.next(null);
    fixture.detectChanges();
    expect(fixture.componentInstance.products()).toEqual([]);
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('No provider selected');
    provider$.next({ id: 24 } as Provider);
    expect(productsService.getProductsByProvider).toHaveBeenLastCalledWith(24, 0, 12);
  });

  it('shows an error and allows retry when loading fails', () => {
    productsService.getProductsByProvider.mockReturnValueOnce(throwError(() => new Error('Failed')));
    fixture.componentInstance.fetchProducts();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('Unable to load products');
    (fixture.nativeElement.querySelector('[role="alert"] button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.products()).toHaveLength(2);
  });

  it('ignores stale requests after changing providers', () => {
    const pending = new Subject<any>();
    productsService.getProductsByProvider.mockReturnValueOnce(pending);
    provider$.next({ id: 8 } as Provider);
    provider$.next({ id: 24 } as Provider);
    pending.next({ content: [otherProduct], page: { totalElements: 1 } });
    expect(fixture.componentInstance.products()).toEqual([product, otherProduct]);
  });

  it('returns to the previous page after deleting its last product', () => {
    fixture.componentInstance.onPageChange({ pageIndex: 1, pageSize: 12, length: 13 });
    fixture.componentInstance.products.set([product]);
    fixture.componentInstance.deleteProduct(product);
    expect(productsService.getProductsByProvider).toHaveBeenLastCalledWith(7, 0, 12);
  });
});
