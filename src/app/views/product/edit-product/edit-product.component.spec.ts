import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';

import { DataService } from '../../../core/services/data.service';
import { CategoryService } from '../../../core/services/category.service';
import { ProductsService } from '../../../core/services/products.service';
import { Product } from '../../../model/product.model';
import { DialogMessageComponent } from '../../shared/dialog-message/dialog-message.component';
import { EditProductComponent } from './edit-product.component';

describe('EditProductComponent', () => {
  let component: EditProductComponent;
  let fixture: ComponentFixture<EditProductComponent>;
  let product: Product;
  let updateResponse: Subject<Product>;
  let uploadResponse: Subject<Product>;
  let productsService: { updateProduct: ReturnType<typeof vi.fn>; saveProductWithImage: ReturnType<typeof vi.fn> };
  let dialog: { open: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    product = { id: 1, providerId: 2, name: 'Coffee', description: 'Coffee', stockQuantity: 3, prices: [{ currencyCode: 'USD', price: 5 }] };
    updateResponse = new Subject<Product>();
    uploadResponse = new Subject<Product>();
    productsService = {
      updateProduct: vi.fn(() => updateResponse.asObservable()),
      saveProductWithImage: vi.fn(() => uploadResponse.asObservable())
    };
    dialog = { open: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [EditProductComponent],
      providers: [
        provideTranslateService(),
        { provide: DataService, useValue: { currentProduct: new BehaviorSubject(product), currentProvider: new BehaviorSubject(null) } },
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: ProductsService, useValue: productsService },
        { provide: MatDialog, useValue: dialog }
      ]
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', { PRODUCT: {
      SAVE_PRODUCT: 'Save Product', SAVING: 'Saving...', SAVE_SUCCESS_TITLE: 'Saved',
      SAVE_SUCCESS_MESSAGE: 'Product saved', SAVE_ERROR_TITLE: 'Error',
      SAVE_ERROR_MESSAGE: 'Save failed', IMAGE_UPLOAD_ERROR_MESSAGE: 'Image upload failed'
    } });
    translate.use('en');
    fixture = TestBed.createComponent(EditProductComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('disables the save button and shows confirmation after the update', () => {
    component.saveProduct(product);
    component.saveProduct(product);
    fixture.detectChanges();

    const saveButton: HTMLButtonElement = fixture.nativeElement.querySelector('button[type="submit"]');
    expect(productsService.updateProduct).toHaveBeenCalledTimes(1);
    expect(saveButton.disabled).toBe(true);
    expect(saveButton.textContent).toContain('Saving...');
    expect(dialog.open).not.toHaveBeenCalled();

    updateResponse.next(product);
    updateResponse.complete();
    fixture.detectChanges();
    expect(saveButton.disabled).toBe(false);
    expect(dialog.open).toHaveBeenCalledWith(DialogMessageComponent, {
      data: { title: 'Saved', message: 'Product saved' }
    });
  });

  it('waits for selected images to upload before confirming and clears the selection', () => {
    component.selectedFiles = [new File(['image'], 'photo.png', { type: 'image/png' })];
    component.saveProduct(product);
    updateResponse.next(product);
    updateResponse.complete();

    expect(component.isSaving()).toBe(true);
    expect(productsService.saveProductWithImage).toHaveBeenCalledTimes(1);
    expect(dialog.open).not.toHaveBeenCalled();

    uploadResponse.next(product);
    uploadResponse.complete();
    expect(component.isSaving()).toBe(false);
    expect(component.selectedFiles).toEqual([]);
    expect(dialog.open).toHaveBeenCalledWith(DialogMessageComponent, {
      data: { title: 'Saved', message: 'Product saved' }
    });
  });

  it('reenables saving and reports a failed update', () => {
    productsService.updateProduct.mockReturnValue(throwError(() => new Error('update failed')));
    component.saveProduct(product);

    expect(component.isSaving()).toBe(false);
    expect(dialog.open).toHaveBeenCalledWith(DialogMessageComponent, {
      data: { title: 'Error', message: 'Save failed' }
    });
  });

  it('keeps selected files and reports a partial save when image upload fails', () => {
    component.selectedFiles = [new File(['image'], 'photo.png', { type: 'image/png' })];
    component.saveProduct(product);
    updateResponse.next(product);
    uploadResponse.error(new Error('upload failed'));

    expect(component.isSaving()).toBe(false);
    expect(component.selectedFiles).toHaveLength(1);
    expect(dialog.open).toHaveBeenCalledWith(DialogMessageComponent, {
      data: { title: 'Error', message: 'Image upload failed' }
    });
  });
});
