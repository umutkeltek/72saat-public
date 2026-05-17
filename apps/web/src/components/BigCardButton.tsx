import { Link } from 'react-router-dom';

interface BigCardButtonProps {
  to: string;
  title: string;
  description: string;
  accent?: 'brand' | 'warn' | 'info' | 'neutral';
  testId?: string;
}

const ACCENT: Record<NonNullable<BigCardButtonProps['accent']>, string> = {
  brand: 'bg-brand/80 hover:bg-brand text-white',
  warn: 'bg-amber-700/80 hover:bg-amber-700 text-white',
  info: 'bg-blue-700/80 hover:bg-blue-700 text-white',
  neutral: 'bg-slate-700/80 hover:bg-slate-700 text-white',
};

export default function BigCardButton({
  to,
  title,
  description,
  accent = 'neutral',
  testId,
}: BigCardButtonProps): JSX.Element {
  return (
    <Link
      to={to}
      data-testid={testId}
      className={
        'flex flex-col gap-2 rounded-lg p-6 min-h-[140px] shadow-lg transition-colors ' +
        ACCENT[accent]
      }
    >
      <span className="text-2xl font-bold">{title}</span>
      <span className="text-base opacity-90">{description}</span>
    </Link>
  );
}
