import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="grid min-h-svh place-items-center p-6">
      <div className="ds-card ds-empty max-w-md">
        <p className="ds-t-16 ds-w-500">This page does not exist</p>
        <p className="ds-t-14 ds-c-2">The link may be old or have a typo.</p>
        <Link href="/admin" className="ds-btn ds-btn-primary ds-btn-sm">
          Go to the admin
        </Link>
      </div>
    </main>
  );
}
