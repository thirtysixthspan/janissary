<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { withBase } from "vitepress";
import { data as captions } from "../captions.data.ts";
import { startVideo } from "../video-player.ts";
import { findVideo } from "../videos.ts";

const props = defineProps<{ name: string; autoplay?: boolean }>();
// Thrown on the server too, so an unknown name fails the docs build.
const video = findVideo(props.name);

const mounted = ref(false);
const caption = ref("");
const player = ref<HTMLElement>();
const still = ref<HTMLElement>();
let stop = () => {};

function start(muted: boolean) {
  stop();
  caption.value = "";
  stop = startVideo({
    element: player.value!,
    youtubeId: video.youtubeId,
    title: video.title,
    cues: captions[props.name],
    muted,
    focus: !muted,
    onCaption: (text) => {
      caption.value = text;
    },
    onOver: (hadFocus) => {
      caption.value = "";
      if (hadFocus) still.value?.focus();
    },
  });
}

function play() {
  // Before mounting this is a plain link to YouTube.
  if (mounted.value) start(false);
}

onMounted(async () => {
  const hadFocus = document.activeElement === still.value;
  mounted.value = true;
  if (hadFocus) {
    // The button replaces the focused link, so focus moves to it, which rules out autoplay as well.
    await nextTick();
    still.value?.focus({ preventScroll: true });
    return;
  }
  if (props.autoplay && !matchMedia("(prefers-reduced-motion: reduce)").matches) start(true);
});
onBeforeUnmount(() => stop());
</script>

<template>
  <div class="doc-video">
    <div class="stage">
      <div ref="player" class="player"></div>
      <!-- Focusing the button cancels a waiting autoplay, which would hide the button and drop focus. -->
      <component
        :is="mounted ? 'button' : 'a'"
        ref="still"
        class="still"
        :type="mounted ? 'button' : undefined"
        :href="mounted ? undefined : `https://www.youtube.com/watch?v=${video.youtubeId}`"
        :aria-label="`Play video: ${video.title}`"
        @click="play"
        @focus="stop()"
      >
        <img :src="withBase(video.still)" alt="" />
        <span class="play">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg>
        </span>
      </component>
    </div>
    <p class="caption">{{ caption }}</p>
  </div>
</template>

<style scoped>
.doc-video {
  width: 100%;
}

/* YouTube's minimum player height is 200px. */
.stage {
  position: relative;
  width: 100%;
  min-height: 200px;
  aspect-ratio: 16 / 10;
}

.player,
.player :deep(iframe),
.still,
.still img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  border: 0;
}

/* Nothing may cover YouTube's player, so the still image goes as soon as the frame exists. */
.player:not(:empty) + .still {
  display: none;
}

.still {
  display: block;
  padding: 0;
  cursor: pointer;
}

.still img {
  object-fit: cover;
}

.play {
  position: absolute;
  top: 50%;
  left: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background-color: var(--vp-button-brand-bg);
  transform: translate(-50%, -50%);
  transition: background-color 0.25s;
}

.still:hover .play {
  background-color: var(--vp-button-brand-hover-bg);
}

.play svg {
  width: 40px;
  height: 40px;
  fill: white;
}

/* Two lines are reserved, or four on narrow screens, so the page doesn't move between captions. */
.caption {
  min-height: 3.5em;
  margin: 12px 0 0;
  color: var(--vp-c-text-2);
  font-size: 1rem;
  line-height: 1.75;
  text-align: center;
}

@media (max-width: 639px) {
  .caption {
    min-height: 7em;
  }
}
</style>
