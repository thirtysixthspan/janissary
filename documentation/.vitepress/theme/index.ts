import { h } from "vue";
import { useData, type Theme } from "vitepress";
// custom.css must load after the default theme's styles so equal-specificity overrides win.
import DefaultTheme from "vitepress/theme";
import DocVideo from "./DocVideo.vue";
import "./custom.css";

function Layout() {
  const video: string | undefined = useData().frontmatter.value.hero?.video;
  const slots = video ? { "home-hero-image": () => h(DocVideo, { key: video, name: video, autoplay: true }) } : {};
  return h(DefaultTheme.Layout, null, slots);
}

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component("DocVideo", DocVideo);
  },
} satisfies Theme;
