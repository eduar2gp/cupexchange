import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule } from '@ngx-translate/core';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { DataService } from '../../../core/services/data.service';
import { ProductsService } from '../../../core/services/products.service';
import { Product } from '../../../model/product.model';
import { Provider } from '../../../model/provider.model';
import { AddProductComponent } from './add-product.component';

describe('AddProductFormComponent', () => {
  let component: AddProductComponent;
  let fixture: ComponentFixture<AddProductComponent>;
  let provider$: BehaviorSubject<Provider | null>;
  let service: { createProduct: ReturnType<typeof vi.fn>; saveProductWithImage: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => 'USD') });
    provider$ = new BehaviorSubject<Provider | null>({ id: 24, name: 'Provider', email: 'test@example.com', phone: '123' });
    service = { createProduct: vi.fn(), saveProductWithImage: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [AddProductComponent, TranslateModule.forRoot()],
      providers: [
        { provide: DataService, useValue: { currentProvider: provider$ } },
        { provide: ProductsService, useValue: service }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(AddProductComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders the provider and Material form controls', () => {
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.provider-banner')?.textContent).toContain('Provider');
    expect(element.querySelectorAll('mat-form-field')).toHaveLength(5);
    expect(element.querySelector('mat-card')).toBeTruthy();
    expect(element.querySelector('input[type="file"]')?.hasAttribute('multiple')).toBe(true);
  });

  it('submits provider, currency and uploaded images once', () => {
    const response$ = new Subject<Product>();
    service.createProduct.mockReturnValue(response$);
    service.saveProductWithImage.mockReturnValue(of({}));
    component.newProduct.name = 'Coffee';
    component.newProduct.description = 'Beans';
    component.selectedCurrency = 'EUR';
    component.productPrice = 4.5;
    const file = new File(['image'], 'coffee.png', { type: 'image/png' });
    component.selectedFiles = [file];

    component.saveProduct(true);
    component.saveProduct(true);
    expect(service.createProduct).toHaveBeenCalledTimes(1);
    expect(service.createProduct).toHaveBeenCalledWith(expect.objectContaining({ providerId: 24, name: 'Coffee', prices: [{ currencyCode: 'EUR', price: 4.5 }] }));
    response$.next({ id: 10, providerId: 24, name: 'Coffee', description: 'Beans', stockQuantity: 1 });
    expect(service.saveProductWithImage).toHaveBeenCalledWith(10, expect.any(FormData));
    expect((service.saveProductWithImage.mock.calls[0][1] as FormData).getAll('files')).toHaveLength(1);
    expect(component.saving()).toBe(false);
    expect(component.selectedFiles).toEqual([]);
    provider$.next({ id: 25, name: 'Other', email: '', phone: '' });
    expect(service.createProduct).toHaveBeenCalledTimes(1);
  });

  it('does not stay saving when no provider is selected', () => {
    provider$.next(null);
    component.saveProduct(true);
    expect(component.saving()).toBe(false);
    expect(component.statusMessage()).toContain('No provider selected');
    expect(service.createProduct).not.toHaveBeenCalled();
  });
});
