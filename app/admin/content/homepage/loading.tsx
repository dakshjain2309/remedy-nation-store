export default function HomepageEditorLoading() {
  return (
    <main className="mx-auto max-w-6xl animate-pulse px-4 py-8 sm:px-6" aria-busy="true">
      <div className="h-4 w-36 rounded bg-gray-200" />
      <div className="mt-6 h-8 w-64 rounded bg-gray-200" />
      <div className="mt-3 h-4 max-w-2xl rounded bg-gray-200" />
      <div className="mt-8 space-y-4">
        <div className="h-24 rounded-xl bg-gray-200" />
        <div className="h-56 rounded-xl bg-gray-200" />
        <div className="h-56 rounded-xl bg-gray-200" />
      </div>
      <span className="sr-only">Loading homepage editor…</span>
    </main>
  );
}
