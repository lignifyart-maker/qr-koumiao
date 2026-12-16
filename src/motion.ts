import { HITS, Speaker } from './sounds'

const duration = 320
type Pose = [number, string]

export function illustrate(art: HTMLElement, speaker: Speaker) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const active = new Set<Animation>()
  let faceTimer = 0
  function rest() {
    clearTimeout(faceTimer)
    art.classList.remove('delighted')
    for (const animation of active) animation.cancel()
    active.clear()
    speaker.stop()
  }
  function play(selector: string, frames: Keyframe[], ms = duration) {
    const target = art.querySelector(selector)
    if (!target?.animate) return
    const animation = target.animate(frames, { duration: ms, fill: 'none' })
    active.add(animation)
    animation.onfinish = () => active.delete(animation)
  }
  function pose(selector: string, states: Pose[], ms = duration) {
    play(selector, states.map(([time, transform]) => ({
      offset:time/ms, transform, easing:'cubic-bezier(.25,.64,.35,1)'
    })), ms)
  }
  function opacity(selector:string, values:number[][], ms = duration) {
    play(selector, values.map(([at, value]) => ({offset:at/ms, opacity:value})), ms)
  }
  function delight(ms:number) {
    art.classList.add('delighted')
    clearTimeout(faceTimer)
    faceTimer = window.setTimeout(() => art.classList.remove('delighted'),ms)
  }

  const [, second, third, last] = HITS
  // Flex only the ear tips. The top of the head and the grip on the ticket stay fixed.
  const outline = art.querySelector('#head-shape')!.getAttribute('d')!
  const flat = outline.replace('98 21 111 13C124 5 153 23','87 42 100 31C113 19 153 27')
    .replace('288 23 317 5 329 13C343 21 344 69','288 27 327 19 340 31C353 42 344 69')
  const perk = outline.replace('98 21 111 13C124 5','105 16 116 9C128 1')
    .replace('317 5 329 13C343 21','312 1 324 9C335 16')
  function ears() {
    if (!CSS.supports('d','path("M0 0L1 1")')) return
    const ms = 431
    play('#head-shape', [[0,outline],[last,outline],[last+42,flat],[last+96,perk],[ms,outline]]
      .map(([at,d])=>({offset:Number(at)/ms,d:'path("'+d+'")',easing:'ease-out'})), ms)
    for (const selector of ['.ear-inset','.ear-light']) {
      pose(selector,[[0,'none'],[last,'none'],[last+42,'translateY(32px) scaleY(.57)'],
        [last+96,'translateY(-8px) scaleY(1.1)'],[ms,'none']],ms)
    }
  }
  const press = 'translate(4px, 14px) scale(1.13, .77) rotate(-4deg)'
  const rebound = 'translate(0px, -10px) scale(.95, 1.07) rotate(6deg)'
  const finish = 'translate(2px, 12px) scale(1.17, .72) rotate(-6deg)'
  const settle: Pose[] = [[last, finish], [last+30, finish], [291,'translateY(-5px) scale(.97,1.04)'], [duration,'none']]

  function stamp() {
    rest()
    if (reduced.matches || typeof art.animate !== 'function') { speaker.play('touch'); return }
    // Keep the QR bitmap still. The final full-opacity frame needs no style override.
    opacity('#code', [[0,.32],[second-11,.32],[second,.60],[third-11,.60],[third,.82],[last-9,.82],[last,1]],last)
    pose('.paw-a', [[0,press],[22,press],[69,rebound],[129,'rotate(9deg) translateY(-5px)'],
      [150,rebound],[third,press],[third+9,press],[207,'translateY(-4px)'],...settle])
    pose('.paw-b', [[0,'none'],[50,'none'],[85,rebound],[second,press],[second+14,press],
      [165,rebound],[204,'rotate(8deg) translateY(-8px)'],...settle])
    for (const [side, begin] of [['a',0],['b',63]] as const) {
      const beans = [[begin,1],[268,1],[292,0]]
      if (begin) beans.unshift([0,0],[begin-1,0])
      opacity('.paw-'+side+' .beans',beans)
      opacity('.paw-'+side+' .toes',beans.map(([t,a]) => [t,1-a]))
    }
    opacity('.paw-a .rays', [[0,1],[55,0],[third-1,0],[third,1],[213,0],[last-1,0],[last,1],[290,0]])
    opacity('.paw-b .rays', [[0,0],[second-1,0],[second,1],[155,0],[last-1,0],[last,1],[290,0]])
    pose('.cat-head', [[0,'scale(1.025,.95) rotate(-3deg)'],[72,'rotate(1deg)'],
      [second,'scale(1.01,.975) rotate(3deg)'],[third,'rotate(-3deg)'],[last,'scale(1.05,.915)'],
      [last+26,'scale(1.05,.915)'],[291,'scale(.985,1.035)'],[320,'none']])
    pose('.tail',[[0,'none'],[100,'rotate(6deg)'],[220,'rotate(-6deg)'],[328,'rotate(8deg)'],[444,'none']],444)
    pose('.sparkles',[[0,'none'],[second,'scale(1.03)'],[last-15,'scale(.98)'],[last+20,'scale(1.1)'],[320,'none']])
    pose('.paper',[[0,'none'],[second,'translateY(1px)'],[third,'none'],[last,'translateY(2px)'],[last+30,'translateY(2px)'],[duration,'none']])
    ears()
    delight(383)
    speaker.play('stamp')
  }

  function cheer(pet: boolean) {
    if (reduced.matches) return
    delight(pet ? 570 : 320)
    pose('.cat-head', [[0,'none'],[74,'scale(1.03,.95)'],[169,'rotate(-4deg) translateY(-4px)'],[320,'none']])
    if (pet) {
      opacity('.floating-heart', [[0,0],[68,1],[395,1],[548,0]],550)
      pose('.floating-heart', [[0,'translate(337px,80px) scale(.4)'],[166,'translate(365px,35px) scale(1.42) rotate(16deg)'],
        [550,'translate(379px,9px) scale(1) rotate(-5deg)']],550)
    } else {
      pose('.paw-b',[[0,'none'],[74,press],[110,press],[210,rebound],[300,'none']])
    }
  }

  reduced.addEventListener('change', rest)
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest() })
  return {stamp, rest, cheer}
}
