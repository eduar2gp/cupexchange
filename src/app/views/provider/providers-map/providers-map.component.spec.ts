import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { ProvidersMapComponent } from './providers-map.component';
import { ProvidersService } from '../../../core/services/providers.service';

describe('ProvidersMapComponent', () => {
  let component: ProvidersMapComponent;
  let fixture: ComponentFixture<ProvidersMapComponent>;

  beforeEach(async () => {
    const providersServiceMock: Partial<ProvidersService> = {
      getProvidersPaginated: () => of({
        content: [],
        pageable: { pageNumber: 0, pageSize: 10, offset: 0 },
        totalElements: 0,
        totalPages: 0,
        last: true,
        first: true,
        numberOfElements: 0,
        size: 10,
        number: 0,
        empty: true,
      })
    };

    await TestBed.configureTestingModule({
      imports: [ProvidersMapComponent],
      providers: [{ provide: ProvidersService, useValue: providersServiceMock }],
    })
    .compileComponents();

    fixture = TestBed.createComponent(ProvidersMapComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
