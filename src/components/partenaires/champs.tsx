import type { InputHTMLAttributes, ReactNode } from 'react'

export const CHAMP = 'h-[54px] w-full rounded-bouton border border-ink-mute bg-white px-4 text-[17px]'

/** Champ avec son libellé et une aide facultative. */
export function Champ({ id, label, aide, ...champ }: { id: string; label: string; aide?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[15px] font-semibold">
        {label}
      </label>
      <input id={id} name={id} className={CHAMP} aria-describedby={aide ? `${id}-aide` : undefined} {...champ} />
      {aide && (
        <p id={`${id}-aide`} className="mt-1.5 text-[14.5px] text-ink-mute">
          {aide}
        </p>
      )}
    </div>
  )
}

export function Case({ id, children, aide }: { id: string; children: ReactNode; aide?: string }) {
  return (
    <div>
      <label htmlFor={id} className="flex min-h-[44px] cursor-pointer items-center gap-3">
        <input id={id} name={id} type="checkbox" required aria-describedby={aide ? `${id}-aide` : undefined} className="h-6 w-6 shrink-0 accent-ink" />
        <span>{children}</span>
      </label>
      {aide && (
        <p id={`${id}-aide`} className="pl-9 text-[14.5px] text-ink-mute">
          {aide}
        </p>
      )}
    </div>
  )
}
