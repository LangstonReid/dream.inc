import { Link } from 'react-router-dom';
import { Page, Wordmark } from '@/components/dream';

export default function NotFound() {
  return (
    <div className="dot-grid flex min-h-[100dvh] flex-col bg-paper">
      <header className="wrap flex h-[68px] items-center">
        <Wordmark />
      </header>
      <main className="flex flex-1 items-center justify-center px-6 pb-24">
        <Page className="max-w-[560px] text-center">
          <p className="eyebrow">404</p>
          <h1 className="h1 mt-5">
            Nobody is sitting <em>here.</em>
          </h1>
          <p className="mx-auto mt-5 max-w-[40ch] text-[17px] text-ink-muted">The page you were looking for does not exist, or the link was mistyped.</p>
          <div className="mt-9 flex justify-center">
            <Link to="/" className="btn btn-ink" data-testid="button-home">Back to the front door</Link>
          </div>
        </Page>
      </main>
    </div>
  );
}
