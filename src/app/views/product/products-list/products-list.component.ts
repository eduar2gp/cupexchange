import { Component, DestroyRef, OnInit, signal, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, catchError, combineLatest, distinctUntilChanged, map, of, startWith, switchMap, tap } from 'rxjs';

import { ProductsService } from '../../../core/services/products.service';
import { Product } from '../../../model/product.model'
import { Router } from '@angular/router';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { Role } from '../../../model/roles.enum';
import { CurrencyPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-products-list',
  standalone: true,
  imports: [CurrencyPipe, MatButtonModule, MatCardModule, MatIconModule, MatPaginatorModule, MatProgressSpinnerModule, MatTooltipModule],
  templateUrl: './products-list.component.html',
  styleUrl: './products-list.component.scss'
})
export class ProductListComponent implements OnInit {

  private productsService = inject(ProductsService);
  private authService = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private reloadProducts = new Subject<void>();

  // Note: Product interface is now imported from the service file
  products = signal<Product[]>([]);
  loading = signal(false);
  error = signal<string | null>(null);
  deleteError = signal<string | null>(null);
  currentPage = signal(0);
  pageSize = signal(12);
  totalProducts = signal(0);
  viewMode: 'grid' | 'list' = 'grid';

  constructor(private dataService: DataService, private router: Router) {}

  ngOnInit(): void {
    const providerId$ = this.dataService.currentProvider.pipe(
      map(provider => provider?.id ?? null),
      distinctUntilChanged(),
      tap(() => this.currentPage.set(0))
    );

    combineLatest([providerId$, this.reloadProducts.pipe(startWith(undefined))]).pipe(
      switchMap(([providerId]) => {
        this.error.set(null);
        this.products.set([]);
        this.totalProducts.set(0);

        if (providerId === null) {
          this.loading.set(false);
          this.error.set('No provider selected. Open the provider dashboard and try again.');
          return of(null);
        }

        this.loading.set(true);
        return this.productsService.getProductsByProvider(providerId, this.currentPage(), this.pageSize()).pipe(
          catchError(err => {
            console.error('Error fetching provider products:', err);
            this.error.set('Unable to load products. Please try again.');
            return of({ content: [], page: { size: this.pageSize(), number: this.currentPage(), totalElements: 0, totalPages: 0 } });
          })
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(result => {
      if (result) {
        this.products.set(result.content ?? []);
        this.totalProducts.set(result.page?.totalElements ?? 0);
      }
      this.loading.set(false);
    });
  }

  fetchProducts(): void {
    this.reloadProducts.next();
  }

  onPageChange(event: PageEvent): void {
    this.currentPage.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
    this.fetchProducts();
  }

  canAddProduct(): boolean {
    const roles = this.authService.currentUser$()?.roles ?? [];
    return roles.includes(Role.Admin) || roles.includes(Role.Provider);
  }

  canManageProduct(product: Product): boolean {
    const user = this.authService.currentUser$();
    return !!user && (user.roles?.includes(Role.Admin) ||
      (user.roles?.includes(Role.Provider) && user.providerId != null &&
        product.providerId != null && String(user.providerId) === String(product.providerId)));
  }

  addProduct(): void {
    this.router.navigate(['/add-product']);
  }

  editProduct(product: Product) {
    console.log(product.name)
    this.dataService.updateProduct(product)
    this.router.navigate(['/edit-product']);
  }

  deleteProduct(product: Product) {
    console.log(`[deleteProduct]  ${product.name} (ID: ${product.id})`);
    this.deleteError.set(null);
    // 1. CHECK FOR UNDEFINED: Ensure the ID is present before calling the service
    if (product.id !== undefined) {
      // TypeScript now knows that product.id is a 'number' inside this block.
      this.productsService.deleteProduct(product.id).subscribe({
        next: () => {
          // Handle success (e.g., refresh the list, show message)
          console.log(`Product with ID ${product.id} deleted successfully.`);
          if (this.products().length === 1 && this.currentPage() > 0) {
            this.currentPage.update(page => page - 1);
          }
          this.fetchProducts(); // Example function to refresh the list
        },
        error: (err) => {
          // Handle error
          console.error('Deletion failed:', err);
          this.deleteError.set(`Unable to delete ${product.name}. Please try again.`);
        }
      });
    } else {
      // 2. HANDLE MISSING ID: Log an error or notify the user if the ID is unexpectedly missing
      console.error('Cannot delete product: ID is missing.');
      // Optionally: show a toast notification to the user
    }
  }

}
