import type { MouseEvent, PointerEvent } from 'react'

// Backdrop props for overlays where the backdrop element wraps the sheet.
// Closes only when the press both starts and ends on the backdrop itself, so
// taps inside the sheet (including nested sheets) and drags/text selections
// that end outside it don't dismiss.
export function backdropDismiss(onClose: () => void) {
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      e.currentTarget.dataset.pressed = e.target === e.currentTarget ? '1' : ''
    },
    onClick: (e: MouseEvent<HTMLElement>) => {
      const pressed = e.currentTarget.dataset.pressed === '1'
      e.currentTarget.dataset.pressed = ''
      if (pressed && e.target === e.currentTarget) onClose()
    },
  }
}
