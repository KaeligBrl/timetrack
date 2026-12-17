// Arrivée d'une page : les blocs apparaissent l'un après l'autre, les lignes de tableau suivent, les barres se remplissent.
// Copie identique dans desktop-windows. Rien ne reste après l'animation : un « transform » décalerait les éléments « fixed ».

const EASE = 'cubic-bezier(.22, 1, .36, 1)'
const BLOCK = { duration: 1000, step: 120, rise: 36 }
const ROW = { duration: 850, step: 65, rise: 18, max: 14 }
const MAX_DELAY = 960 // une longue page ne fait pas attendre
const LATE = 4000 // données chargées après l'affichage : animées aussi pendant ce délai

const hasFrame = (s: CSSStyleDeclaration) => s.borderTopWidth !== '0px' || s.boxShadow !== 'none' || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor)

/** Cartes côte à côte (chiffres clés…) : chacune arrive à son tour. */
const isCardRow = (el: HTMLElement) => el.children.length > 1 && [...el.children].every((c) => c instanceof HTMLElement && c.offsetHeight >= 56 && c.offsetWidth >= 120 && hasFrame(getComputedStyle(c)))

/** Lance l'arrivée de la page contenue dans `root` ; renvoie de quoi tout arrêter. */
export function enterPage(root: HTMLElement | null): () => void {
  if (!root || typeof root.animate !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => undefined
  const running: Animation[] = []
  const seen = new WeakSet<Element>() // animé une seule fois, même si React le déplace
  const opened = new WeakSet<Element>([root])
  let n = 0, startedAt = performance.now()

  const play = (el: Element, from: Keyframe, duration: number, delay: number) =>
    running.push(el.animate([from, {}], { duration, delay, easing: EASE, fill: 'backwards' }))

  function block(el: HTMLElement) {
    const delay = Math.min(n++ * BLOCK.step, MAX_DELAY)
    play(el, { opacity: 0, transform: `translateY(${BLOCK.rise}px) scale(.985)` }, BLOCK.duration, delay)
    inside(el, delay + 90)
  }
  function inside(el: Element, delay: number) {
    el.querySelectorAll('tbody').forEach((b) => [...b.children].forEach((r, i) => row(r, delay + i * ROW.step, i)))
    el.querySelectorAll<HTMLElement>('[style*="%"]').forEach((bar) => {
      if (seen.has(bar)) return
      const wide = bar.style.width.endsWith('%') && bar.offsetHeight <= 16, tall = bar.style.height.endsWith('%')
      if (!wide && !tall) return
      seen.add(bar)
      bar.style.transformOrigin = wide ? 'left' : 'bottom'
      play(bar, { transform: wide ? 'scaleX(0)' : 'scaleY(0)' }, 1400, delay + 250)
    })
  }
  function row(r: Element, delay: number, i: number) {
    if (seen.has(r)) return
    seen.add(r)
    if (i < ROW.max) play(r, { opacity: 0, transform: `translateY(${ROW.rise}px)` }, ROW.duration, delay)
  }
  /** Descend dans les conteneurs invisibles ; un cadre, une carte ou une ligne d'outils forme un bloc. */
  function visit(el: Element, depth: number) {
    if (!(el instanceof HTMLElement) || seen.has(el) || 'still' in el.dataset) return // « data-still » : décor qui reste en place
    const s = getComputedStyle(el)
    if (s.display === 'none' || s.position === 'fixed') return
    seen.add(el)
    const stack = s.display === 'block' || s.display === 'grid' || s.display === 'contents' || (s.display === 'flex' && s.flexDirection === 'column')
    const big = depth === 0 || el.offsetHeight > 120
    if (depth < 5 && el.children.length > 0 && el.children.length <= 24 && ((stack && big) || isCardRow(el)) && /^(DIV|SECTION|MAIN|UL|OL)$/.test(el.tagName) && !hasFrame(s)) {
      opened.add(el)
      for (const c of el.children) visit(c, depth + 1)
    } else block(el)
  }

  for (const c of root.children) visit(c, 0)

  const late = new MutationObserver((changes) => {
    if (performance.now() - startedAt > LATE) { late.disconnect(); return }
    n = 0
    let rows = 0
    for (const c of changes) for (const el of c.addedNodes) {
      if (!(el instanceof HTMLElement) || !el.isConnected) continue
      if (el.tagName === 'TR' && el.parentElement?.tagName === 'TBODY') { row(el, rows * ROW.step, rows); rows++ }
      else if (opened.has(el.parentElement!)) visit(el, 1)
    }
  })
  late.observe(root, { childList: true, subtree: true })
  const stop = setTimeout(() => late.disconnect(), LATE)
  startedAt = performance.now()
  return () => { late.disconnect(); clearTimeout(stop); running.forEach((a) => a.cancel()) }
}
