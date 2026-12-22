import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { DataService } from '../../../core/services/data.service';
import { ProvidersService } from '../../../core/services/providers.service';
import { UserService } from '../../../core/services/user.service';
import { Provider } from '../../../model/provider.model';
import { EditProviderComponent } from './edit-provider.component';

describe('EditProviderComponent', () => {
  let component: EditProviderComponent;
  let fixture: ComponentFixture<EditProviderComponent>;
  let provider$: BehaviorSubject<Provider | null>;
  let providersService: { getProvidersCoverage: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    vi.stubGlobal('localStorage', { getItem: vi.fn(() => null) });
    provider$ = new BehaviorSubject<Provider | null>({ id: 7, name: 'Business', email: 'test@example.com', phone: '123' });
    providersService = { getProvidersCoverage: vi.fn(() => of({ activeMunicipalities: [] })) };
    await TestBed.configureTestingModule({
      imports: [EditProviderComponent],
      providers: [
        { provide: DataService, useValue: { currentProvider: provider$ } },
        { provide: ProvidersService, useValue: providersService },
        { provide: UserService, useValue: {} }
      ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(EditProviderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => vi.unstubAllGlobals());

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads service coverage without rendering a product grid', () => {
    expect(providersService.getProvidersCoverage).toHaveBeenCalledWith(7);
    expect(component.providerCoverage()).toEqual({ activeMunicipalities: [] });
    expect(fixture.nativeElement.querySelector('.product-grid')).toBeNull();
    expect(fixture.nativeElement.querySelector('.location-card')).toBeTruthy();
  });

  it('reloads coverage when the provider changes and handles failures', () => {
    providersService.getProvidersCoverage.mockReturnValueOnce(throwError(() => new Error('Failed')));
    provider$.next({ id: 8, name: 'Other', email: 'other@example.com', phone: '123' });
    expect(providersService.getProvidersCoverage).toHaveBeenLastCalledWith(8);
    expect(component.providerCoverage()).toEqual({ activeMunicipalities: [] });
  });

});
