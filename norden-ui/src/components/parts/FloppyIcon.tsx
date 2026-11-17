import type { ImgHTMLAttributes } from 'react'
import iconFloppy from '../../assets/ui/icons/icon-floppy.webp'

/** The floppy disk of saving and loading (DateBar's, a Button's `icon`…); decorative, so name the control it is on */
export default function FloppyIcon(props: ImgHTMLAttributes<HTMLImageElement>) {
  return <img src={iconFloppy} alt="" aria-hidden="true" {...props} />
}
