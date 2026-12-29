import DefaultTheme from "vitepress/theme";
import Layout from "./Layout.vue";
import WikiDiagram from "./WikiDiagram.vue";
import "./style.css";

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    app.component("WikiDiagram", WikiDiagram);
  },
};
