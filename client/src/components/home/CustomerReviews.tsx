import { useEffect, useRef, useState, type Ref } from 'react'
import { Pause, Play, Star } from 'lucide-react'
import { customerReviews, type CustomerReview } from '../../content/reviews'
import { SectionHeading } from '../ui/Elements'
import { cn } from '../../lib/utils'

/** Auto-scroll speed in pixels per second. */
const SPEED = 40
/** How long to wait after a swipe before auto-scrolling again. */
const RESUME_AFTER_TOUCH_MS = 2500

/**
 * "What Our Customers Say": an endlessly scrolling row of real Google reviews.
 * The list is rendered twice and the scroll position wraps by exactly one copy's width,
 * so the loop never jumps or shows a gap. It moves the native scroll position (not a transform),
 * so touch users can swipe it freely; it pauses on hover, focus, touch and the pause button,
 * and stays still for visitors who prefer reduced motion.
 */
export function CustomerReviews({ reviews = customerReviews }: { reviews?: CustomerReview[] }) {
  const scroller = useRef<HTMLDivElement>(null)
  const firstCopy = useRef<HTMLUListElement>(null)
  const hold = useRef({ hover: false, focus: false, touch: false, visible: false })
  const touchTimer = useRef<number>(undefined)
  const [paused, setPaused] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Only animate while the section is on screen.
  useEffect(() => {
    const el = scroller.current
    if (!el) return
    const io = new IntersectionObserver(([entry]) => (hold.current.visible = entry.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  const animate = !paused && !reducedMotion

  useEffect(() => {
    const el = scroller.current
    if (!el || !animate) return
    let pos = el.scrollLeft
    let last = performance.now()
    let raf = 0
    const tick = (now: number) => {
      const dt = Math.min(now - last, 100) / 1000
      last = now
      const h = hold.current
      const loop = firstCopy.current?.offsetWidth ?? 0
      if (h.visible && !h.hover && !h.focus && !h.touch && loop > 0) {
        pos += SPEED * dt
        if (pos >= loop) pos -= loop
        el.scrollLeft = pos
      } else {
        pos = el.scrollLeft
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [animate])

  // Keep manual swiping endless in both directions as well.
  const onScroll = () => {
    const el = scroller.current
    const loop = firstCopy.current?.offsetWidth ?? 0
    if (!el || !loop || !hold.current.touch) return
    if (el.scrollLeft >= loop) el.scrollLeft -= loop
    else if (el.scrollLeft <= 0) el.scrollLeft += loop
  }

  const startTouch = () => {
    window.clearTimeout(touchTimer.current)
    hold.current.touch = true
  }
  const endTouch = () => {
    window.clearTimeout(touchTimer.current)
    touchTimer.current = window.setTimeout(() => (hold.current.touch = false), RESUME_AFTER_TOUCH_MS)
  }
  useEffect(() => () => window.clearTimeout(touchTimer.current), [])

  if (!reviews.length) return null

  return (
    <section className="section-space bg-cream-light" aria-labelledby="customer-reviews-heading">
      <div className="container-page">
        <div id="customer-reviews-heading">
          <SectionHeading eyebrow="Customer Love" title="What Our Customers Say" subtitle="Real experiences, genuine happiness. Discover why customers love DARA." />
        </div>

        <div className="relative">
          <div
            ref={scroller}
            role="region"
            aria-label="Customer reviews, scroll sideways to read more"
            tabIndex={0}
            onScroll={onScroll}
            onMouseEnter={() => (hold.current.hover = true)}
            onMouseLeave={() => (hold.current.hover = false)}
            onFocus={() => (hold.current.focus = true)}
            onBlur={() => (hold.current.focus = false)}
            onTouchStart={startTouch}
            onTouchEnd={endTouch}
            onTouchCancel={endTouch}
            className="@container scrollbar-none -my-4 flex overflow-x-auto py-4 [mask-image:linear-gradient(to_right,transparent,#000_2rem,#000_calc(100%-2rem),transparent)] focus-visible:outline-2 focus-visible:outline-offset-4"
          >
            <ReviewList ref={firstCopy} reviews={reviews} />
            {/* Second copy only so the loop is seamless: hidden from screen readers and keyboard. */}
            {!reducedMotion && <ReviewList reviews={reviews} hidden />}
          </div>

          {!reducedMotion && (
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                aria-pressed={paused}
                className="inline-flex items-center gap-2 rounded-full border border-line bg-surface-light px-4 py-2 text-xs font-medium tracking-wider text-muted uppercase transition-colors hover:border-brand hover:text-brand"
              >
                {paused ? <Play className="size-3.5" aria-hidden /> : <Pause className="size-3.5" aria-hidden />}
                {paused ? 'Play reviews' : 'Pause reviews'}
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

function ReviewList({ reviews, hidden, ref }: { reviews: CustomerReview[]; hidden?: boolean; ref?: Ref<HTMLUListElement> }) {
  return (
    // pr-6 equals the gap, so both copies are exactly the same width and the loop lines up.
    <ul ref={ref} aria-hidden={hidden || undefined} inert={hidden} className="flex shrink-0 gap-6 pr-6">
      {reviews.map((r) => (
        <li
          key={r.name}
          className="w-[85cqw] shrink-0 sm:w-[calc((100cqw-1.5rem)/2)] lg:w-[calc((100cqw-3rem)/3)]"
        >
          <ReviewCard review={r} />
        </li>
      ))}
    </ul>
  )
}

function ReviewCard({ review }: { review: CustomerReview }) {
  const date = review.date ? new Date(review.date).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }) : null
  return (
    <figure className="flex h-full min-h-64 flex-col rounded-card border border-line bg-surface-light p-6 shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-lift">
      <div className="flex items-center justify-between gap-3">
        <div className="flex gap-0.5" role="img" aria-label={`Rated ${review.rating} out of 5`}>
          {Array.from({ length: 5 }, (_, i) => (
            <Star key={i} className={cn('size-4', i < review.rating ? 'fill-brand text-brand' : 'text-line')} aria-hidden />
          ))}
        </div>
        {review.source === 'google' && <GoogleMark />}
      </div>

      <blockquote className="mt-4 flex-1 text-sm leading-relaxed text-ink/85">
        <p>“{review.text}”</p>
      </blockquote>

      <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-soft font-serif text-lg font-semibold text-brand">
          {review.name.trim().charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-serif text-lg leading-tight font-semibold text-ink">{review.name}</span>
          <span className="block text-xs text-subtle">
            {review.source === 'google' ? 'Google review' : 'Customer review'}
            {date && <> · <time dateTime={review.date}>{date}</time></>}
          </span>
        </span>
      </figcaption>
    </figure>
  )
}

/** Small "G" mark showing the review comes from Google. */
function GoogleMark() {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-subtle" title="Posted on Google">
      <svg viewBox="0 0 48 48" className="size-4" aria-hidden>
        <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.9 6.2C12.4 13.7 17.7 9.5 24 9.5z" />
        <path fill="#4285F4" d="M46.1 24.6c0-1.6-.1-3.1-.4-4.6H24v9h12.4c-.5 2.9-2.2 5.3-4.6 7l7.2 5.6c4.2-3.9 7.1-9.6 7.1-17z" />
        <path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.2z" />
        <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.2-5.6c-2 1.4-4.7 2.3-8.7 2.3-6.3 0-11.6-4.2-13.5-10l-7.9 6.2C6.6 42.6 14.6 48 24 48z" />
      </svg>
      <span className="sr-only sm:not-sr-only">Google</span>
    </span>
  )
}
