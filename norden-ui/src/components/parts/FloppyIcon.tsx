import type { SVGAttributes } from 'react'

/** The floppy disk of saving and loading (DateBar's, a Button's `icon`…); decorative, so name the control it is on */
export default function FloppyIcon(props: SVGAttributes<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M4.5 3.5h12l3 3v13a1 1 0 0 1-1 1h-14a1 1 0 0 1-1-1v-15a1 1 0 0 1 1-1Z" />
      <path d="M7.5 3.5v5h8v-5" />
      <path d="M13 5v2" />
      <rect x="7" y="12.5" width="10" height="8" rx="0.5" />
    </svg>
  )
}
