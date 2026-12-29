import { Check, X } from 'lucide-react';
import { postStatus } from '@/lib/creatorTasks';

const STEPS = ['Joined', 'Sent', 'Approved', 'Paid'];
const REACHED: Record<string, number> = { enrolled: 1, submitted: 2, rejected: 2, approved: 3, paid: 4 };

/** How far a post is on its way to being paid. */
export default function PostSteps({ status }: { status: string }) {
  const reached = REACHED[status] ?? 1;
  const refused = status === 'rejected';
  return (
    <div>
      <ol className="flex" aria-label={`Status: ${postStatus(status).label}`}>
        {STEPS.map((step, i) => {
          const done = i < reached;
          const stopped = refused && i === 2;
          return (
            <li key={step} className="relative flex-1 text-center">
              {i > 0 && <span className={`absolute right-1/2 top-[11px] h-0.5 w-full ${done ? 'bg-accent-primary' : 'bg-glass-border'}`} />}
              <span className={`relative mx-auto grid h-6 w-6 place-items-center rounded-full text-[11px] font-bold ${stopped ? 'bg-red-500 text-white' : done ? 'bg-accent-primary text-white' : 'border border-glass-border bg-bg-secondary text-text-secondary'}`}>
                {stopped ? <X size={13} /> : done ? <Check size={13} /> : i + 1}
              </span>
              <span className={`mt-1 block text-[11px] ${done || stopped ? 'font-semibold text-text-primary' : 'text-text-secondary'}`}>{stopped ? 'Not approved' : step}</span>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-center text-xs text-text-secondary">{postStatus(status).next}</p>
    </div>
  );
}
