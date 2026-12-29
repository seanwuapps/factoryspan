<script>
let library;
function loadMermaid() {
  return (library ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "/mermaid.min.js";
    script.onload = () => {
      window.mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "neutral",
      });
      resolve(window.mermaid);
    };
    script.onerror = reject;
    document.head.append(script);
  }));
}
</script>

<script setup>
import { ref, onMounted, watch, useId } from "vue";

const props = defineProps({ source: String });
const id = "diagram-" + useId();
const svg = ref("");
const failed = ref(false);
const expanded = ref(false);
onMounted(() =>
  watch(
    () => props.source,
    async (source) => {
      try {
        failed.value = false;
        const mermaid = await loadMermaid();
        svg.value = (await mermaid.render(id, source)).svg;
      } catch {
        failed.value = true;
      }
    },
    { immediate: true },
  ),
);
</script>

<template>
  <figure class="diagram">
    <template v-if="svg && !failed">
      <button :aria-pressed="expanded" @click="expanded = !expanded">
        {{ expanded ? "Fit diagram" : "Enlarge diagram" }}
      </button>
      <div :class="{ expanded }" v-html="svg" />
    </template>
    <p v-else>{{ failed ? "Diagram unavailable" : "Loading diagram…" }}</p>
    <details :open="failed">
      <summary>Diagram source</summary>
      <pre>{{ source }}</pre>
    </details>
  </figure>
</template>
