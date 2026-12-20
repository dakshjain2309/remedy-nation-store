import OrderConfirmation from './OrderConfirmation';

type PageProps = {
  searchParams: Promise<{ orderId?: string | string[] }>;
};

export default async function CheckoutSuccessPage({ searchParams }: PageProps) {
  const params = await searchParams;
  const orderId = typeof params.orderId === 'string' ? params.orderId : null;
  return <OrderConfirmation orderId={orderId} />;
}
