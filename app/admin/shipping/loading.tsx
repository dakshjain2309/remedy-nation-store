export default function ShippingLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6" aria-busy="true">
      <div className="h-4 w-36 animate-pulse rounded bg-gray-200" />
      <div className="mt-5 h-8 w-64 animate-pulse rounded bg-gray-200" />
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-24 animate-pulse rounded-xl bg-gray-100" />
        ))}
      </div>
      <div className="mt-6 h-72 animate-pulse rounded-xl bg-gray-100" />
    </main>
  );
}
