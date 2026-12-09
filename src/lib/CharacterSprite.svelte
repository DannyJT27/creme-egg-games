<script lang="ts">
    import type { GameCharDisplay } from '../types/types'

    export let charInfo: GameCharDisplay
    export let flipped: boolean = false
    export let onClickRect: () => void = () => {}
    export let size: number = 90
    export let id: string

    $: imgUrl = '/src/assets/chars/' + charInfo.refName + '.png'
    $: scale = size / 90
    $: clipId = `face-clip-${id}`
</script>

<g transform="scale({scale})">
    <defs>
        <clipPath id={clipId}>
            <rect x="20" y="20" width="50" height="50" rx="4" />
        </clipPath>
    </defs>

    <!-- Left arm -->
    <path d="M 15 30 a 50 20 0 0 0 0 20" fill={charInfo.iconColour} stroke="none" />
    <!-- Right arm -->
    <path d="M 75 30 a 50 20 0 0 1 0 20" fill={charInfo.iconColour} stroke="none" />
    <!-- Left leg -->
    <path d="M 20 75 a 20 50 0 0 0 20 0" fill={charInfo.iconColour} stroke="none" />
    <!-- Right leg -->
    <path d="M 50 75 a 20 50 0 0 0 20 0" fill={charInfo.iconColour} stroke="none" />
    <!-- Body -->
    <rect x="15" y="15" width="60" height="60" rx="4" fill={charInfo.iconColour} pointer-events="all" style="outline: none;"
        role="button" tabindex="-1"
        on:click={onClickRect}
        on:keydown={() => {}}
    />
    {#if charInfo.refName}
        <image
            href={imgUrl}
            x="20"
            y="20"
            width="50"
            height="50"
            clip-path="url(#{clipId})"
            preserveAspectRatio="xMidYMid slice"
            visibility={flipped ? 'hidden' : 'visible'}
        />
    {/if}
</g>