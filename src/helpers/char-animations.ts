// Animations used by CharacterGameIcon.svelte
import { gsap } from 'gsap';
import { waitSeconds } from './action-utils/action-utils';
import { playSoundEffect } from './sfx-audio';

export type CharacterMoveAnims = "teleport" | "walk" | "jump"

export function animateTeleportToTile(el: SVGElement, toX: number, toY: number) {
    gsap.killTweensOf(el);
    gsap.set(el, { left: toX, bottom: toY });
}

export function animateWalkToTile(el: SVGElement, fromX: number, fromY: number, toX: number, toY: number, animTime: number = 0.1) {
    const midY = Math.max(fromY, toY) + 40  // +jump height

    // Horizontal
    gsap.to(el, {left: toX, duration: animTime, ease: 'none'})

    // Vertical
    gsap.timeline()
        .to(el, {bottom: midY, duration: animTime / 2, ease: 'power1.out'})
        .to(el, {bottom: toY, duration: animTime / 2, ease: 'power1.in'})
}

export function animateBigJumpToTile(el: SVGElement, fromX: number, fromY: number, toX: number, toY: number, animTime: number = 0.4) {
    const distance = Math.abs(toX - fromX)
    const jumpHeight = gsap.utils.clamp(60, 200, distance * 0.5) // Modify min and max height here
    const midY = Math.max(fromY, toY) + jumpHeight

    // Horizontal
    gsap.to(el, { left: toX, duration: animTime, ease: 'none' })

    // Vertical
    gsap.timeline()
        .to(el, { bottom: midY, duration: animTime / 2, ease: 'power1.out' })
        .to(el, { bottom: toY, duration: animTime / 2, ease: 'power1.in' })

    // Rotation
    const spinDirection = toX >= fromX ? '+=360' : '-=360'
    gsap.to(el, { rotation: spinDirection, duration: animTime, ease: 'none' })
}

export function animateDeath(el: SVGElement, animTime: number = 0.5) {
    gsap.to(el, {
        filter: 'drop-shadow(2px 4px 6px rgba(0,0,0,0.3)) sepia(1) saturate(5) hue-rotate(-50deg) brightness(0.8)', // Red Tint
        rotation: -90,
        transformOrigin: 'center',
        duration: animTime,
        ease: 'none',
    })
}

export function revertAnimateDeath(el: SVGElement) {
    gsap.to(el, {
        filter: 'drop-shadow(2px 4px 6px rgba(0,0,0,0.3))',
        rotation: 0,
        duration: 0,
    })
}

// For final cutscene
export async function animateEndSceneWalkOffScreen(
    el: SVGElement,
    startX: number,
    startY: number,
    getReturnPos: () => { x: number; y: number },
    steps: number = 14,
    stepDuration: number = 0.25
) {
    const stepDistance = 120

    for (let i = 0; i < steps; i++) {
        const stepFromX = startX + i * stepDistance;
        const stepToX = startX + (i + 1) * stepDistance;

        animateWalkToTile(el, stepFromX, startY, stepToX, startY, stepDuration);
        await waitSeconds(stepDuration);

        // Decrements smoothly from 1.0 down to 0.1 across 10 steps
        const vol = Number(((steps - i) / steps).toFixed(2));
        playSoundEffect("walk", vol);
    }

    // Sit off-screen for 10 seconds before snapping back
    await waitSeconds(10);

    const { x: returnX, y: returnY } = getReturnPos();
    animateTeleportToTile(el, returnX, returnY);
}
