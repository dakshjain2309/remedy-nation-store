import HeaderMinimal from '@/components/storefront/HeaderMinimal';

export default function StorefrontLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#faf8f4] text-[#1d211d]">
      <HeaderMinimal />
      {children}
    </div>
  );
}
