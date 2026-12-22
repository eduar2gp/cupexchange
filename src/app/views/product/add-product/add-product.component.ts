import { Component, PLATFORM_ID, signal, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ProductsService } from '../../../core/services/products.service';
import { Product } from '../../../model/product.model'
import { DataService } from '../../../core/services/data.service';
import { Observable, take } from 'rxjs';
import { Provider } from '../../../model/provider.model';
import { TranslateModule } from '@ngx-translate/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatDividerModule } from '@angular/material/divider';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

// 💡 Removed API_URL constant since the service now handles it

@Component({
  selector: 'app-add-product-form-component',
  standalone: true,
  imports: [CommonModule, FormsModule, TranslateModule, MatButtonModule, MatCardModule,
    MatDividerModule, MatFormFieldModule, MatIconModule, MatInputModule, MatSelectModule],
  templateUrl: './add-product.component.html',
  styleUrl: './add-product.component.css'
})
export class AddProductComponent {
  // 💡 Injected the dedicated service instead of HttpClient
  private productsService = inject(ProductsService);

  private platformId = inject(PLATFORM_ID);

  providerData$!: Observable<Provider | null>;

  selectedFiles: File[] = [];
  selectedCurrency = (isPlatformBrowser(this.platformId) ? localStorage.getItem('MERCHANT_PRICE_CURRENCY') || 'USD' : 'USD').toUpperCase();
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
    if (this.saving()) return;
    if (!isValid) {
      this.statusMessage.set('Please fill out all required fields.');
      this.isSuccess = false;
      return;
    }

    this.saving.set(true);
    this.statusMessage.set(null);
    this.providerData$.pipe(take(1)).subscribe(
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
          this.statusMessage.set('No provider selected. Open the provider dashboard and try again.');
          this.isSuccess = false;
          this.saving.set(false);
        }
      },
      (error) => {
        console.error('Error fetching provider data:', error);
        this.statusMessage.set('Unable to load provider data. Please try again.');
        this.isSuccess = false;
        this.saving.set(false);
      }
    );
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.selectedFiles = Array.from(input.files ?? []);
    input.value = '';
    if (this.selectedFiles.length > 0) {
      console.log('files selected:', this.selectedFiles.length);
    }
  }
}
