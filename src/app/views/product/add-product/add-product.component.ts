import { Component, OnInit, signal, inject, ChangeDetectionStrategy, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms'; // Needed for forms and ngModel
import { ProductsService } from '../../../core/services/products.service';
import { Product } from '../../../model/product.model'
import { DataService } from '../../../core/services/data.service';
import { Observable, Subscription } from 'rxjs';
import { Provider } from '../../../model/provider.model';
import { environment } from '../../../../environments/environment'
import { TranslateModule } from '@ngx-translate/core';

// 💡 Removed API_URL constant since the service now handles it

@Component({
  selector: 'app-add-product-form-component',
  standalone: true,
  // 💡 Removed HttpClientModule since the service is root-provided and handles HTTP
  imports: [CommonModule, FormsModule, TranslateModule],
  templateUrl: './add-product.component.html',
  styleUrl: './add-product.component.css'
})
export class AddProductComponent {
  // 💡 Injected the dedicated service instead of HttpClient
  private productsService = inject(ProductsService);

  private providerSubscription: Subscription | undefined;

  providerData$!: Observable<Provider | null>;

  selectedFiles: File[] = [];
  selectedCurrency = (localStorage.getItem('MERCHANT_PRICE_CURRENCY') || 'USD').toUpperCase();
  productPrice = 0.01;

  // Initial form model state
  newProduct: Product = {
    name: '',
    description: '',
    stockQuantity: 1,
    providerId: 0,
    prices: [{ currencyCode: this.selectedCurrency, price: this.productPrice }]
  };

  saving = signal(false);
  statusMessage = signal<string | null>(null);
  isSuccess = false;

  //@Output() productAdded = new EventEmitter<void>();

  constructor(private dataService: DataService) {
    this.providerData$ = this.dataService.currentProvider;
  }

  private buildProductPayload(): Product {
    return {
      ...this.newProduct,
      prices: [
        {
          currencyCode: this.selectedCurrency.toUpperCase(),
          price: Number(this.productPrice || 0)
        }
      ]
    };
  }

  /**
   * Resets the form after successful submission.
   */
  private resetForm(): void {
    this.newProduct = {
      name: '',
      description: '',
      stockQuantity: 1,
      providerId: 0,
      prices: [{ currencyCode: this.selectedCurrency.toUpperCase(), price: 0.01 }]
    };
    this.productPrice = 0.01;
    this.selectedFiles = [];
    // Clear status message after a short delay
    setTimeout(() => this.statusMessage.set(null), 3000);
  }

  /**
   * Sends a POST request to the Spring Boot API to save a new product using the ProductsService.
   */
  saveProduct(isValid: boolean): void {
    if (!isValid) {
      this.statusMessage.set('Please fill out all required fields.');
      this.isSuccess = false;
      return;
    }

    this.saving.set(true);
    this.statusMessage.set(null);
    this.providerSubscription = this.providerData$.subscribe(
      (provider: Provider | null) => {
        if (provider && provider?.id !== undefined) {
          const payload = this.buildProductPayload();
          payload.providerId = provider.id;

          this.productsService.createProduct(payload).subscribe({
            next: (response) => {
              this.statusMessage.set(`Success! Product '${response.name}' created (ID: ${response.id}).`);

              if (this.selectedFiles.length > 0) {
                const formData = new FormData();
                this.selectedFiles.forEach((file) => {
                  formData.append('files', file, file.name);
                });
                this.productsService.saveProductWithImage(response.id!, formData).subscribe({
                  next: (updatedProduct: any) => {
                    console.log('Provider image saved successfully!', updatedProduct);
                    this.isSuccess = true;
                    this.saving.set(false);
                    this.resetForm();
                  },
                  error: (err: any) => {
                    console.error('Error saving product:', err);
                    this.statusMessage.set('Product saved, but uploading one or more images failed.');
                    this.isSuccess = false;
                    this.saving.set(false);
                  }
                });
              } else {
                this.isSuccess = true;
                this.saving.set(false);
                this.resetForm();
              }
            },
            error: (err) => {
              console.error('Error saving product:', err);
              this.statusMessage.set(`Error saving product. Check console. Status: ${err.status}`);
              this.isSuccess = false;
              this.saving.set(false);
            }
          });
        } else {
          console.warn('Provider data is null or loading.');
        }
      },
      (error) => {
        console.error('Error fetching provider data:', error);
      }
    );
  }

  ngOnDestroy(): void {
    this.providerSubscription?.unsubscribe();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFiles = Array.from(input.files ?? []);
    if (this.selectedFiles.length > 0) {
      console.log('files selected:', this.selectedFiles.length);
    }
  }
}
