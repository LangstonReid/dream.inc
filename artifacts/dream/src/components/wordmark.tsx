import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';

export function Wordmark({ to = '/', className, light }: { to?: string; className?: string; light?: boolean }) {
  return (
    <Link
      to={to}
      data-testid="link-wordmark"
      aria-label="Dream home"
      className={cn('inline-flex min-h-11 w-[124px] shrink-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-accent', light && 'rounded-lg bg-paper px-2', className)}
    >
      <img
        src={`${import.meta.env.BASE_URL}dream-logo-transparent.png`}
        alt="dream"
        width={248}
        height={72}
        className="block h-auto w-full"
      />
    </Link>
  );
}
