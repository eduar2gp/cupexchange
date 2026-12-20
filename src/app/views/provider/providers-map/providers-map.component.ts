import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AfterViewInit, Component, ElementRef, OnDestroy, OnInit, PLATFORM_ID, ViewChild, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { ProvidersService } from '../../../core/services/providers.service';
import { Provider } from '../../../model/provider.model';
import { TranslateModule } from '@ngx-translate/core';
import { Router } from '@angular/router';

@Component({
  standalone: true,
  selector: 'app-providers-map',
  imports: [CommonModule, TranslateModule],
  templateUrl: './providers-map.component.html',
  styleUrl: './providers-map.component.scss',
})
export class ProvidersMapComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('mapContainer') mapContainer?: ElementRef<HTMLDivElement>;
  private readonly defaultCenter: [number, number] = [21.8422, -78.76034];
  private readonly defaultZoom = 6.25;

  private readonly providersService = inject(ProvidersService);
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private providersSub?: Subscription;
  private leaflet?: typeof import('leaflet');
  private map?: import('leaflet').Map;
  private markersLayer?: import('leaflet').LayerGroup;

  readonly isLoading = signal<boolean>(true);
  readonly providersWithCoordinates = signal<Provider[]>([]);
  readonly loadError = signal<string | null>(null);
  private readonly providerPopupClickHandler = (event: MouseEvent): void => {
    const target = event.target;
    if (!(target instanceof Element)) {
      return;
    }

    const link = target.closest<HTMLAnchorElement>('.provider-popup-name');
    const providerId = link?.dataset['providerId'];
    if (link && providerId) {
      event.preventDefault();
      void this.router.navigate(['/', providerId]);
    }
  };

  ngOnInit(): void {
    this.loadProviders();
  }

  ngAfterViewInit(): void {
    this.initializeMap();
    this.mapContainer?.nativeElement.addEventListener('click', this.providerPopupClickHandler);
  }

  ngOnDestroy(): void {
    this.providersSub?.unsubscribe();
    this.mapContainer?.nativeElement.removeEventListener('click', this.providerPopupClickHandler);
    this.map?.remove();
  }

  private loadProviders(): void {
    this.isLoading.set(true);
    this.loadError.set(null);

    this.providersSub = this.providersService.getProvidersPaginated(0, 500, 'name,asc').subscribe({
      next: (response) => {
        const validProviders = (response.content ?? []).filter((provider) => this.hasValidCoordinates(provider));
        this.providersWithCoordinates.set(validProviders);
        this.isLoading.set(false);
        this.renderMarkers();
      },
      error: () => {
        this.isLoading.set(false);
        this.providersWithCoordinates.set([]);
        this.loadError.set('Unable to load providers map right now.');
      }
    });
  }

  private async initializeMap(): Promise<void> {
    if (!isPlatformBrowser(this.platformId) || !this.mapContainer) {
      return;
    }

    this.leaflet = await import('leaflet');
    const L = this.getLeafletApi();
    if (!L) {
      this.loadError.set('Unable to initialize map library.');
      return;
    }

    this.map = L.map(this.mapContainer.nativeElement).setView(this.defaultCenter, this.defaultZoom);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors'
    }).addTo(this.map);

    this.markersLayer = L.layerGroup().addTo(this.map);
    this.renderMarkers();
  }

  private renderMarkers(): void {
    const L = this.getLeafletApi();
    if (!this.map || !this.markersLayer || !L) {
      return;
    }

    const providers = this.providersWithCoordinates();

    this.markersLayer.clearLayers();

    if (!providers.length) {
      this.map.setView(this.defaultCenter, this.defaultZoom);
      return;
    }

    for (const provider of providers) {
      const latitude = Number(provider.latitude);
      const longitude = Number(provider.longitude);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        continue;
      }

      const marker = L.marker([latitude, longitude], { icon: this.createPinIcon() });
      marker.bindPopup(this.buildPopupHtml(provider));
      marker.addTo(this.markersLayer);
    }

    this.map.setView(this.defaultCenter, this.defaultZoom);
  }

  private createPinIcon(): import('leaflet').DivIcon {
    return this.getLeafletApi()!.divIcon({
      className: 'provider-pin-wrapper',
      html: '<span class="provider-pin"></span>',
      iconSize: [20, 20],
      iconAnchor: [10, 20],
      popupAnchor: [0, -18]
    });
  }

  private getLeafletApi(): typeof import('leaflet') | null {
    if (!this.leaflet) {
      return null;
    }

    const moduleRef = this.leaflet as unknown as { default?: typeof import('leaflet') } & typeof import('leaflet');
    return moduleRef.default ?? moduleRef;
  }

  private hasValidCoordinates(provider: Provider): boolean {
    return Number.isFinite(Number(provider.latitude)) && Number.isFinite(Number(provider.longitude));
  }

  private buildPopupHtml(provider: Provider): string {
    const safeImageUrl = this.getSafeImageUrl(provider.profileImageUrl);
    const imageHtml = safeImageUrl
      ? `<img class="provider-popup-image" src="${this.escapeHtml(safeImageUrl)}" alt="${this.escapeHtml(provider.name)}">`
      : `<div class="provider-popup-image provider-popup-image-fallback">${this.getInitial(provider.name)}</div>`;
    const safePhone = this.escapeHtml((provider.phone ?? '').trim() || 'N/A');
    const safeAddress = this.escapeHtml((provider.address ?? '').trim() || 'N/A');
    const safeProviderName = this.escapeHtml(provider.name);
    const providerNameHtml = provider.id != null
      ? `<a class="provider-popup-name" data-provider-id="${this.escapeHtml(String(provider.id))}" href="/${this.escapeHtml(String(provider.id))}">${safeProviderName}</a>`
      : `<strong>${safeProviderName}</strong>`;

    return `
      <div class="provider-popup">
        ${imageHtml}
        <div class="provider-popup-body">
          ${providerNameHtml}
          <div class="provider-popup-row provider-popup-address">
            <span class="material-icons provider-popup-icon" aria-hidden="true">location_on</span>
            <small>${safeAddress}</small>
          </div>
          <div class="provider-popup-row provider-popup-phone">
            <span class="material-icons provider-popup-icon" aria-hidden="true">phone</span>
            <small>${safePhone}</small>
          </div>
        </div>
      </div>
    `;
  }

  private getSafeImageUrl(value: string | undefined): string | null {
    if (!value) {
      return null;
    }

    const trimmed = value.trim();
    if (!trimmed) {
      return null;
    }

    const isHttp = /^https?:\/\//i.test(trimmed);
    const isRelative = trimmed.startsWith('/') || trimmed.startsWith('assets/');

    return (isHttp || isRelative) ? trimmed : null;
  }

  private getInitial(name: string | undefined): string {
    const normalized = (name ?? '').trim();
    return normalized ? this.escapeHtml(normalized.charAt(0).toUpperCase()) : 'P';
  }

  private escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }


}
