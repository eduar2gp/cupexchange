export interface ProviderBalance {
  gatewayCode: string;
  withdrawalPercentageFee: number | null;
  method: string;
  userId: number;
  accountName: string;
  providerName: string;
  paymentGatewayId: number;
  currencyCode: string;
  calculatedBalance: number;
  id: number;
}