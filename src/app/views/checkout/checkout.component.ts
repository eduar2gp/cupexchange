import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { CartService } from '../../core/services/cart.service';
import { MerchantOrdersService } from '../../core/services/merchant-order.service';
import { CartItem } from '../../model/cart-item.model';
import { CreateOrderRequest } from '../../model/create-merchant-order-request.model';
import { TranslateModule } from '@ngx-translate/core';
import { OrderPayload } from '../../model/merchant-order-payload.model'
import { AuthService } from '../../core/services/auth.service';
import { Router } from '@angular/router';
import { MERCHANT_PERCENTAGE_FEE } from '../../configs/merchant.constants';

@Component({
  selector: 'app-checkout',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatSnackBarModule,
    TranslateModule,
    MatCardModule
  ],
  templateUrl: './checkout.component.html',
  styleUrls: ['./checkout.component.scss']
})
export class CheckoutComponent {

  private cartService = inject(CartService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private snackBar = inject(MatSnackBar);

  cartItems$ = this.cartService.cartItems$;
  readonly merchantPercentageFee = MERCHANT_PERCENTAGE_FEE;
  readonly merchantFeePercentLabel = this.merchantPercentageFee * 100;
  isSubmitting = false;
  errorMessage = '';

  groupedOrders: {
    providerId: number;
    items: CartItem[];
    total: number;
    totalFee: number;
    totalWithFee: number;
  }[] = [];

  constructor(
    private orderService: MerchantOrdersService
  ) { }

  ngOnInit() {
    this.buildOrders();
  }

  private buildOrders() {
    const items = this.cartService.getSnapshot();

    const map = new Map<number, CartItem[]>();

    items.forEach(item => {
      if (!map.has(item.providerId)) {
        map.set(item.providerId, []);
      }
      map.get(item.providerId)!.push(item);
    });

    this.groupedOrders = Array.from(map.entries()).map(([providerId, items]) => {
      const total = items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
      const totalFee = this.calculateFee(total);

      return {
        providerId,
        items,
        total,
        totalFee,
        totalWithFee: total + totalFee
      };
    });
  }

  sendOrder(orderGroup: any) {

    const currentUser = this.authService.getCurrentUser();

    if (!currentUser || !currentUser.id) {
      console.error('No logged-in user, cannot send order');
      return;
    }

    const payload: CreateOrderRequest = {
      providerId: orderGroup.providerId,
      customerId: currentUser.id,
      currencyCode: (orderGroup.items[0]?.currencyCode || localStorage.getItem('MERCHANT_PRICE_CURRENCY') || 'USD').toUpperCase(),
      status: 'pending',
      paid: false,
      totalPrice: orderGroup.total,
      orderProducts: orderGroup.items.map((i: CartItem) => ({
        productId: i.productId,
        quantity: i.quantity,
        priceAtPurchase: i.unitPrice
      }))
    };

    this.orderService.createOrder(payload).subscribe({
      next: () => {
        // remove only these items from cart
        this.cartService.removeByProvider(orderGroup.providerId);
        // rebuild view
        this.buildOrders();
        this.router.navigate(['/orders'], {
            queryParams: { tab: 2 }
          });
      },
      error: err => {
        console.error('Order failed', err);
        this.snackBar.open(
          err.error?.message || 'Unable to create the order. Please try again.',
          'Close',
          { duration: 5000 }
        );
      }
    });
  }

  private calculateFee(amount: number): number {
    return amount * this.merchantPercentageFee;
  }
}
