import { Component, inject, NgZone, OnInit, signal, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { DataService } from '../../../core/services/data.service';
import { Provider } from '../../../model/provider.model';
import { Product } from '../../../model/product.model'
import { CommonModule } from '@angular/common';
import { TranslateModule } from '@ngx-translate/core';
import { ProvidersService } from '../../../core/services/providers.service';
import { FormsModule } from '@angular/forms';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { ProductsService } from '../../../core/services/products.service';
import { Subject, switchMap, filter, Subscription, combineLatest, startWith, forkJoin } from 'rxjs';
import { Province } from '../../../model/province.model'
import { Municipality } from '../../../model/muncipality.model'
import { MatSelectModule } from '@angular/material/select';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatChipsModule } from '@angular/material/chips';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { UserService } from '../../../core/services/user.service';
import { User } from '../../../model/user.model';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { toSignal } from '@angular/core/rxjs-interop';
import { Role } from '../../../model/roles.enum';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { NgForm } from '@angular/forms';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';


@Component({
  standalone: true,
  selector: 'app-edit-provider.component',
  imports: [FormsModule, MatFormFieldModule, MatInputModule,
    MatIconModule, MatCardModule, TranslateModule,
    CommonModule, MatSelectModule,
    MatProgressSpinnerModule, MatChipsModule,
    MatProgressBarModule, MatTableModule, MatPaginatorModule,
    MatSnackBarModule],
  templateUrl: './edit-provider.component.html',
  styleUrl: './edit-provider.component.scss',
})
export class EditProviderComponent implements OnInit {

  @ViewChild('productForm') productForm!: NgForm;

  private reloadTrigger = new Subject<void>();
  private productsSubscription: Subscription | undefined;

  // providerData$!: Observable<Provider | null>;
  selectedFile: File | null = null;
  private providersService = inject(ProvidersService);
  private productsService = inject(ProductsService);
  private userService = inject(UserService)
  private dataService = inject(DataService)
  private router = inject(Router);
  private ngZone = inject(NgZone);
  private sanitizer = inject(DomSanitizer);
  productsList = signal<Product[]>([]);
  private locationWatchdog: ReturnType<typeof setTimeout> | undefined;
  public isRefreshingLocation = false;
  public locationError: string | null = null;
  public readonly displayLatitude = signal<number | null>(null);
  public readonly displayLongitude = signal<number | null>(null);
  public readonly mapSrc = signal<SafeResourceUrl>(this.sanitizer.bypassSecurityTrustResourceUrl('about:blank'));


  // Add this to your class properties
  // providerCoverage = signal<ProviderCoveragePayload | null>(null);
  providerCoverage = signal<any | undefined>(undefined);

  // Properties to add to your class
  public searchResults = signal<User[]>([]);
  isSearching = signal<boolean>(false);
  searchTotalElements = signal<number>(0);

  // For tracking pagination state
  currentPage = signal<number>(0);
  pageSize = signal<number>(10);

  lastSearchTerm = signal<string>('');

  provider = toSignal(this.dataService.currentProvider);
  // Ensure 'role' is in this array!
  displayedColumns: string[] = ['name', 'contact', 'role', 'actions'];

  public roles = [
    { value: 'ROLE_STORE_MANAGER', label: 'Administrador de Tienda' },
  ];

  public countries = [
    { name: 'Cuba', code: 'CU' },
    { name: 'USA', code: 'USA' }
  ];
  public allProvinces: Province[] = [];
  public allMunicipalities: Municipality[] = [];

  // Signals for cascading selection
  selectedCountryCode = signal<string>('');
  selectedProvinceId = signal<number | null>(null);
  selectedMunicipalityId = signal<number | null>(null);

  filteredProvinces = signal<Province[]>([]);
  filteredMunicipalities = signal<Municipality[]>([]);

  constructor(private snackBar: MatSnackBar) {
  }

  // 2. Variable to hold the selected role name
  selectedRoleName = Role.StoreManager; // Default value

  // 3. A Map to store the selected role for each user ID
  userRolesMap = new Map<string, string>();

  onRoleChange(roleName: string, userId: number) {
    const id = String(userId);
    this.userRolesMap.set(id, roleName);
    console.log(`Map updated: User ${id} -> ${roleName}`);
  }

  // 4. Update your link function to use the Map
  onLinkUser(user: User) {
    const currentProvider = this.provider();
    // Get the specific role for THIS user, or default to Store Manager
    const roleName = this.userRolesMap.get(String(user.id)) || 'ROLE_STORE_MANAGER';

    if (!user?.id || !currentProvider?.id) return;

    this.userService.linkUserToProvider(user.id, currentProvider.id, roleName).subscribe({
      next: () => {
        this.snackBar.open(`User linked successfully`, 'Close', { duration: 3000 });
        this.searchResults.update(users => users.filter(u => u.id !== user.id));
      },
      error: (err: Error) => {
        this.snackBar.open(err.message, 'Error', { duration: 3000 })
      }
    });
  }

  ngOnInit(): void {
    this.loadLocationData();
    // 1. Add startWith() to the reloadTrigger stream
    const providerAndReload$ = combineLatest([
      this.dataService.currentProvider.pipe(
        filter((provider): provider is Provider => provider !== null)
      ),
      // Use startWith() to emit an initial value on subscription, 
      // replacing the need for this.reloadTrigger.next() at the end.
      this.reloadTrigger.pipe(startWith(undefined))
    ]);

    this.productsSubscription = providerAndReload$.pipe(
      switchMap(([provider]) => {
        // Use forkJoin to fetch Products AND Coverage at the same time
        return forkJoin({
          products: this.productsService.getProductsByProvider(provider.id!).pipe(catchError(() => of({ content: [], page: { size: 10, number: 0, totalElements: 0, totalPages: 0 } }))),
          coverage: this.providersService.getProvidersCoverage(provider.id!).pipe(catchError(() => of({ activeMunicipalities: [] })))
        });
      })
    ).subscribe({
      next: (result) => {
        this.productsList.set(result.products.content ?? []);
        // You'll need a signal or property to store this (see step 2)
        this.providerCoverage.set(result.coverage);
        this.setDisplayedLocation(this.provider());
      },
      error: (err) => {
        console.error('Error fetching provider details:', err);
        this.productsList.set([]);
      }
    });
  }

  onSearchUsers(term: string) {
    if (!term) return;

    this.lastSearchTerm.set(term);
    this.isSearching.set(true);

    // We pass the signals for page and size
    this.userService.getUsersWithoutProvider(
      this.currentPage(),
      this.pageSize(),
      term
    ).subscribe({
      next: (response) => {
        this.searchResults.set(response.content);
        this.searchTotalElements.set(response.totalElements);
        this.isSearching.set(false);
      },
      error: () => this.isSearching.set(false)
    });
  }

  handlePageEvent(e: PageEvent) {
    this.currentPage.set(e.pageIndex);
    this.pageSize.set(e.pageSize);

    // Re-run the search with the new page/size using the stored term
    this.onSearchUsers(this.lastSearchTerm());
  }

  private loadLocationData(): void {
    const provJson = localStorage.getItem('PROVINCES');
    const muniJson = localStorage.getItem('MUNICIPALITIES');

    this.allProvinces = provJson ? JSON.parse(provJson) : [];
    this.allMunicipalities = muniJson ? JSON.parse(muniJson) : [];
  }

onCountryChange(countryCode: string): void {
  // Update the signal so the UI knows which country is active
  this.selectedCountryCode.set(countryCode); 

  // Filter provinces as you were doing before
  const filtered = this.allProvinces.filter(p => p.countryCode === countryCode);
  this.filteredProvinces.set(filtered);

  // Reset dependent selections
  this.selectedProvinceId.set(null);
  this.selectedMunicipalityId.set(null);
}

  // Updated: Triggered when Province changes
  onProvinceChange(provinceId: number): void {
    this.selectedProvinceId.set(provinceId);

    const filtered = this.allMunicipalities.filter(m => m.provinceId === provinceId);
    this.filteredMunicipalities.set(filtered);

    // Reset municipality selection
    this.selectedMunicipalityId.set(null);
  }

  onLinkMunicipality(): void {
    const muniId = this.selectedMunicipalityId();
    if (!muniId) return;

    // 1. Grab the user profile from localStorage
    const savedProfileJson = localStorage.getItem('USER_PROFILE_DATA');

    if (savedProfileJson) {
      try {
        // 2. Parse the JSON string into an object
        const currentUser = JSON.parse(savedProfileJson);

        // 3. Extract the providerId from the profile
        const providerId = currentUser.providerId;

        if (!providerId) {
          console.error('User profile found, but no providerId is associated with this account.');
          return;
        }

        // 4. Perform the POST request using the ID from the profile
        this.providersService.linkProviderMunicipality(providerId, muniId).subscribe({
          next: (response) => {
            console.log(`Provider ${providerId} linked to Municipality ${muniId}`);
            // Reset the selection after success
            this.selectedMunicipalityId.set(null);
            this.showToast(response, 'Success')
          },
          error: (err) => {
            this.showToast(err.error, 'Error')
            console.error('Error linking municipality:', err)
          }
        });

      } catch (e) {
        console.error('Error parsing USER_PROFILE_DATA from localStorage', e);
      }
    } else {
      console.warn('No USER_PROFILE_DATA found in storage.');
    }
  }

  editProduct(product: Product) {
    this.dataService.updateProduct(product)
    this.router.navigate(['/edit-product']);
  }

  // 4. Improved deleteProduct method
  deleteProduct(productId: number): void {
    this.productsService.deleteProduct(productId).subscribe({
      next: () => {
        // Success: Notify the user and trigger the reload stream
        console.log(`Product ${productId} deleted successfully.`);
        // 5. CRITICAL STEP: Emit a value to the Subject to trigger the ngOnInit stream
        this.reloadTrigger.next();
      },
      error: (err) => {
        console.error('Error deleting product:', err);
        // Handle error feedback to the user
      }
    });
  }

  ngOnDestroy(): void {
    this.productsSubscription?.unsubscribe();
    if (this.locationWatchdog) {
      clearTimeout(this.locationWatchdog);
      this.locationWatchdog = undefined;
    }
    this.reloadTrigger.complete(); // Clean up the subject
  }

  onFileSelected(event: any) {
    const file: File = event.target.files[0];
    if (file) {
      this.selectedFile = file;
      console.log('file selected')
    }
  }

  requestFreshLocation(provider: Provider): void {
    if (this.isRefreshingLocation) {
      return;
    }

    if (!('geolocation' in navigator)) {
      this.locationError = 'Geolocation is not supported by your browser.';
      this.showToast(this.locationError, 'Error');
      return;
    }

    this.isRefreshingLocation = true;
    this.locationError = null;

    if (this.locationWatchdog) {
      clearTimeout(this.locationWatchdog);
    }

    this.locationWatchdog = setTimeout(() => {
      this.ngZone.run(() => {
        if (this.isRefreshingLocation) {
          this.isRefreshingLocation = false;
          this.locationWatchdog = undefined;
          this.locationError = 'The location request did not respond. Tap again or enable location in browser settings.';
          this.showToast(this.locationError, 'Error');
        }
      });
    }, 17000);

    navigator.geolocation.getCurrentPosition(
      (position: GeolocationPosition) => {
        setTimeout(() => {
          this.ngZone.run(() => {
            if (this.locationWatchdog) {
              clearTimeout(this.locationWatchdog);
              this.locationWatchdog = undefined;
            }

            provider.latitude = position.coords.latitude;
            provider.longitude = position.coords.longitude;
            this.setDisplayedLocation(provider);

            this.isRefreshingLocation = false;
            this.showToast('Location updated successfully!', 'Success');
          });
        }, 0);
      },
      (error: GeolocationPositionError) => {
        this.ngZone.run(() => {
          this.isRefreshingLocation = false;
          this.locationError = error.code === error.PERMISSION_DENIED
            ? 'Location permission denied. Please enable it in your browser settings.'
            : error.code === error.TIMEOUT
              ? 'The location request timed out.'
              : 'Location information is unavailable.';
          this.showToast(this.locationError, 'Error');
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  saveChanges(provider: Provider): void {
    if (!provider?.name?.trim() || !provider?.email?.trim()) {
      this.showToast('Name and email are required.', 'Error');
      return;
    }

    console.log('Submitting provider:', provider);
    if (!('geolocation' in navigator)) {
      this.submitProviderUpdate(provider);
      return;
    }

    if (this.locationWatchdog) {
      clearTimeout(this.locationWatchdog);
      this.locationWatchdog = undefined;
    }

    this.locationWatchdog = setTimeout(() => {
      this.ngZone.run(() => {
        this.locationWatchdog = undefined;
        this.submitProviderUpdate(provider);
      });
    }, 17000);

    navigator.geolocation.getCurrentPosition(
      (position: GeolocationPosition) => {
        setTimeout(() => {
          this.ngZone.run(() => {
            if (this.locationWatchdog) {
              clearTimeout(this.locationWatchdog);
              this.locationWatchdog = undefined;
            }

            const latitude = position.coords.latitude;
            const longitude = position.coords.longitude;
            provider.latitude = latitude;
            provider.longitude = longitude;
            this.setDisplayedLocation(provider);

            this.submitProviderUpdate(provider);
          });
        }, 0);
      },
      () => {
        this.ngZone.run(() => {
          if (this.locationWatchdog) {
            clearTimeout(this.locationWatchdog);
            this.locationWatchdog = undefined;
          }
          this.submitProviderUpdate(provider);
        });
      },
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  private submitProviderUpdate(provider: Provider): void {
    this.providersService.updateProvider(provider.id!, provider)
      .subscribe({
        next: (updatedProduct: Provider) => {
          console.log('Product updated successfully:', updatedProduct);
          if (this.selectedFile) {
            const formData = new FormData();
            formData.append('file', this.selectedFile, this.selectedFile.name);
            this.providersService.updateProviderImage(provider.id!, formData).subscribe({
              next: (savedProviderImage: any) => {
                console.log('Product image saved successfully!', savedProviderImage);
              },
              error: (err: any) => {
                console.error('Error saving product:', err);
              }
            });
          }

        },
        error: (error: any) => {
          console.error('Error updating product:', error);
          alert('Failed to save product. Check the console for details.');
        },
        complete: () => {
          console.log('Product update stream finished.');
        }
      });
  }

  private setDisplayedLocation(provider: Provider | null | undefined): void {
    const latitude = Number(provider?.latitude);
    const longitude = Number(provider?.longitude);

    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      this.displayLatitude.set(null);
      this.displayLongitude.set(null);
      this.mapSrc.set(this.sanitizer.bypassSecurityTrustResourceUrl('about:blank'));
      return;
    }

    this.displayLatitude.set(latitude);
    this.displayLongitude.set(longitude);
    const url = `https://maps.google.com/maps?output=embed&q=${latitude},${longitude}&z=15`;
    this.mapSrc.set(this.sanitizer.bypassSecurityTrustResourceUrl(url));
  }

  addProduct() {
    this.router.navigate(['/add-product']);
  }

  private showToast(message: string, type: 'Success' | 'Error'): void {
    this.snackBar.open(message, 'Close', { duration: 5000, panelClass: type === 'Success' ? ['snackbar-success'] : ['snackbar-error'] });
  }
}