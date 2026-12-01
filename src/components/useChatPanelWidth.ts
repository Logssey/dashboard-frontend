import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

const STORAGE_KEY = 'logssey.help.panelWidth'
const DEFAULT_WIDTH = 560
const MIN_WIDTH = 360
const MAX_WIDTH = 960
const MOBILE_BREAKPOINT = 720

function loadWidth() {
  try {
    const saved = Number(window.localStorage.getItem(STORAGE_KEY))
    if (Number.isFinite(saved) && saved >= MIN_WIDTH && saved <= MAX_WIDTH) return saved
  } catch {
    // Storage can be disabled; resizing should still work for this visit.
  }
  return DEFAULT_WIDTH
}

export function useChatPanelWidth(open: boolean) {
  const [preferredWidth, setPreferredWidth] = useState(loadWidth)
  const [viewportWidth, setViewportWidth] = useState(() => typeof window === 'undefined' ? MAX_WIDTH + 48 : window.innerWidth)
  const [resizing, setResizing] = useState(false)
  const drag = useRef<{ pointerId: number; startX: number; startWidth: number } | null>(null)
  const mobile = viewportWidth <= MOBILE_BREAKPOINT
  const maxWidth = Math.min(MAX_WIDTH, viewportWidth - 48)
  const clamp = (value: number) => Math.round(Math.max(MIN_WIDTH, Math.min(value, maxWidth)))
  const width = mobile ? viewportWidth : clamp(preferredWidth)

  useEffect(() => {
    const updateViewport = () => setViewportWidth(window.innerWidth)
    window.addEventListener('resize', updateViewport)
    return () => window.removeEventListener('resize', updateViewport)
  }, [])

  useEffect(() => {
    if (!open || mobile) {
      drag.current = null
      setResizing(false)
    }
  }, [open, mobile])

  useEffect(() => {
    if (resizing) return
    try {
      window.localStorage.setItem(STORAGE_KEY, String(preferredWidth))
    } catch {
      // A storage failure must not interrupt the conversation.
    }
  }, [preferredWidth, resizing])

  const endResize = () => {
    drag.current = null
    setResizing(false)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (mobile || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width }
    setResizing(true)
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current
    if (!current || current.pointerId !== event.pointerId) return
    setPreferredWidth(clamp(current.startWidth + current.startX - event.clientX))
  }

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointerId !== event.pointerId) return
    endResize()
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let next: number
    switch (event.key) {
      case 'ArrowLeft': next = width + 32; break
      case 'ArrowRight': next = width - 32; break
      case 'Home': next = MIN_WIDTH; break
      case 'End': next = maxWidth; break
      default: return
    }
    event.preventDefault()
    setPreferredWidth(clamp(next))
  }

  return {
    width,
    resizing,
    separatorProps: {
      tabIndex: mobile ? -1 : 0,
      'aria-valuemin': MIN_WIDTH,
      'aria-valuemax': Math.max(MIN_WIDTH, maxWidth),
      'aria-valuenow': width,
      'aria-valuetext': `${width}px`,
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel: endResize,
      onLostPointerCapture: endResize,
      onKeyDown,
      onDoubleClick: () => setPreferredWidth(DEFAULT_WIDTH),
    },
  }
}
