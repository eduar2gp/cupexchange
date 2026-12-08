import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { CartService } from '../../../core/services/cart.service';
import { CartItem } from '../../../model/cart-item.model';
import { map } from 'rxjs/operators';
import { TranslateModule } from '@ngx-translate/core';
import { MatIconModule } from '@angular/material/icon';
import { RouterModule } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatDividerModule } from '@angular/material/divider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MERCHANT_PERCENTAGE_FEE } from '../../../configs/merchant.constants';


@Component({
  selector: 'app-shopping-cart',
  standalone: true,
  imports: [
    TranslateModule,
    MatIconModule,
    CommonModule,
    RouterModule,
    MatCardModule,
    MatButtonModule,
    MatDividerModule,
    MatTooltipModule,
    MatFormFieldModule,
    MatInputModule
  ],
  templateUrl: './shopping-cart.component.html',
  styleUrls: ['./shopping-cart.component.scss']
})
export class ShoppingCartComponent {

  private cartService = inject(CartService)
  cartItems$ = this.cartService.cartItems$;
  readonly merchantPercentageFee = MERCHANT_PERCENTAGE_FEE;
  readonly merchantFeePercentLabel = this.merchantPercentageFee * 100;

  total$ = this.cartItems$.pipe(
    map(items =>
      items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
    )
  );

  totalFee$ = this.total$.pipe(
    map(total => this.calculateFee(total))
  );

  constructor() { }

  removeItem(productId: number): void {
    this.cartService.removeFromCart(productId);
  }

  updateQuantity(productId: number, quantity: number | string): void {
    this.cartService.updateQuantity(productId, Number(quantity));
  }

  clearCart(): void {
    this.cartService.clearCart();
  }

  calculateFee(amount: number): number {
    return amount * this.merchantPercentageFee;
  }
}
